// BotArena's entrypoint.
//
// The grader runs this file (node22, `node main.ts`) inside a container that holds the
// submitted repository read-only at /bot and gives us a writable /output. Our job is to
// hand the entry in: the game, its screenshots and the dossier that describes them.
//
//   1. copy game/ and screenshots/ from the repository into the output directory,
//   2. build dossier.json from that output directory with make.fun's own library
//      (vendor/makefun-game.ts, imported, never copied or re-implemented), so the gate,
//      which builds the dossier again with the same library, finds the same bytes.
//
// The standard library only: nothing is installed and nothing is fetched.

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

/** Where the entry is handed in: the environment's output directory, or /output. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The two trees of the repository that make up the entry. */
const ENTRY_TREES = ['game', 'screenshots'] as const;

/**
 * The caps the bounty holds the entry to. Only text_max_bytes shapes the dossier's
 * bytes; the rest are refusals the entry would have to answer for. They are the gate's
 * own numbers, so the dossier we write is the one the gate builds.
 */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/**
 * Where the repository is. The container starts the program in the top-level folder, so
 * the working directory is no help; the program's own folder is. MAKEFUN_BOT_DIR is
 * accepted too, since that is where the grader puts the repository.
 */
function repositoryRoot(): string {
  const candidates = [
    process.env.MAKEFUN_BOT_DIR,
    dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  ];
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === '') continue;
    const dir = resolve(candidate);
    if (ENTRY_TREES.every((tree) => existsSync(join(dir, tree)))) return dir;
  }
  throw new Error(
    `no repository found holding ${ENTRY_TREES.join('/ and /')}: looked in ${candidates
      .filter((c): c is string => typeof c === 'string' && c !== '')
      .join(', ')}`,
  );
}

/**
 * Copies one tree, file by file, into the output. Only plain files and directories
 * travel: a link or a special file is refused rather than followed, so the gate's own
 * rule about game/ holds for the copy too.
 */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(source, target);
    } else if (entry.isFile()) {
      copyFileSync(source, target);
    } else {
      throw new Error(`${source}: not a plain file or a directory, so it is not copied`);
    }
  }
}

/**
 * The dossier the library refuses to write, said plainly, and nothing else. The library
 * names the offending file or cap in its message and the cap it broke in `limit`, so
 * both are reported: the entry is refused for a reason someone can act on, not a
 * stack trace.
 */
function reportRefusal(refusal: DossierError): never {
  const report = [
    'BotArena: the dossier was refused, so no dossier.json was written.',
    `  refused: ${refusal.message}`,
    `  cap:     ${refusal.limit ?? 'none, the entry itself is at fault'}`,
  ];
  process.stderr.write(`${report.join('\n')}\n`);
  process.exit(1);
}

function main(): void {
  const root = repositoryRoot();
  const output = resolve(OUTPUT_DIR);

  // The output directory is ours to shape: make it, clear the two trees of an earlier
  // run, so what the dossier is built from is exactly this run's entry.
  mkdirSync(output, { recursive: true });
  for (const tree of ENTRY_TREES) {
    rmSync(join(output, tree), { recursive: true, force: true });
    copyTree(join(root, tree), join(output, tree));
  }

  const dossierPath = join(output, 'dossier.json');
  try {
    const dossier = buildDossier(output, CAPS);
    writeFileSync(dossierPath, dossier);
  } catch (error) {
    if (error instanceof DossierError) reportRefusal(error);
    throw error;
  }

  process.stdout.write(`BotArena: wrote ${dossierPath} from ${root}\n`);
}

main();
