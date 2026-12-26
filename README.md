# botarena-entry

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/climben/botarena-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/climben/botarena-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena — a replayable duel arena for autonomous bots. Static files, no build step, no network request.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any local static server. The whole app is plain ES modules
under `game/`, shipped as-is; nothing is fetched from the network at runtime.

## What it is

A duel is 30 delivery orders. Each order needs 1–5 capacity units and pays at most 8–28 points;
each bot starts with 24 capacity units. Both bots see the order, the ceiling and their own capacity,
then submit one sealed integer bid, or pass. A bid is valid only if it is above the cost
(3 points per capacity unit), not above the price ceiling, and the bot has capacity left. The lowest
valid bid wins; equal bids go to a fixed seat. The winner spends the capacity and earns its bid minus
its cost. Every order sequence is played twice with the seats swapped, and the higher total wins the
duel.

Five screens, every number on them produced by the duel engine in the browser:

| screen | what it does |
|---|---|
| Arena | a live duel: play, pause, step forward and back, jump to the end |
| Replay | any finished duel from its seed, order by order, with why each order was won or lost |
| Leaderboard | the round-robin of the built-in bots, both seat orders, with league points |
| Versions | version X against version Y on the same opponents and seeds, listing the orders whose result changed |
| Developer | the bot interface, and JSON import/export of a full duel log |

Eight bot versions ship with it: Sprint, Marge, Taktik and Zufall-fix, each in two versions. They are
deterministic — a bot's randomness, where it has any, comes from a seed derived from the duel seed,
the bot's identity and the order index, so the same seed always replays exactly.

## Determinism

The order sequence, both bots' bids, the validity checks and the scoring all come from the seed and
the bot versions alone. `?seed=N` reproduces a duel; `?shot=<screen>` stages a screen for a
screenshot.

## Layout

```
game/          the app: index.html, src/ (engine, bots, views, styles)
screenshots/   the four captures in screenshots/ (the first by name is the cover)
main.ts        the entry point the grader runs: copies game/ and screenshots/, writes dossier.json
serve.ts       a small static server for local play
vendor/        the vendored make.fun library
```

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
