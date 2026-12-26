// The app: the tabs, the routing between the five screens, and the shot staging for the
// screenshots. The seed comes from the ?seed= query parameter, so a link to a duel replays it.
//
// The query parameters:
//   ?seed=N        the seed every screen starts on
//   ?tab=arena|replay|leaderboard|versions|developer  the screen to open
//   ?shot=arena|replay|leaderboard|versions   stage that screen for a screenshot and stop
//   ?order=N       the order the replay stands on (0-based)
import { el, clear } from './dom.js';
import { ALL_VERSIONS, BOT_FAMILIES } from './bots.js';
import { createArena } from './views/arena.js';
import { createReplay } from './views/replay.js';
import { createLeaderboard } from './views/leaderboard.js';
import { createVersions } from './views/versions.js';
import { createDeveloper } from './views/developer.js';

const TABS = [
  { id: 'arena', label: 'Arena', title: 'the live duel' },
  { id: 'replay', label: 'Replay', title: 'a duel, order by order' },
  { id: 'leaderboard', label: 'Leaderboard', title: 'the round-robin' },
  { id: 'versions', label: 'Versions', title: 'two versions of one bot' },
  { id: 'developer', label: 'Developer', title: 'the bot interface and the log' },
];

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '1', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;
const orderParam = Number.parseInt(params.get('order') ?? '0', 10);
const order = Number.isInteger(orderParam) ? orderParam : 0;
const shot = params.get('shot');
const wantedTab = params.get('tab');

const defaultA = ALL_VERSIONS.find((v) => v.id === 'taktik@v2') ?? ALL_VERSIONS[0];
const defaultB = ALL_VERSIONS.find((v) => v.id === 'sprint@v1') ?? ALL_VERSIONS[1];

const main = document.getElementById('view');
const tabBar = document.getElementById('tabs');
let current = null;

/**
 * Opens a screen.
 * @param {string} id the screen's id
 * @returns {void}
 */
function open(id) {
  const tab = TABS.find((t) => t.id === id) ?? TABS[0];
  if (current && typeof current.destroy === 'function') current.destroy();
  clear(main);
  for (const node of tabBar.children) {
    node.setAttribute('aria-selected', String(node.dataset.tab === tab.id));
  }
  document.getElementById('view-title').textContent = tab.title;
  if (tab.id === 'arena') {
    // A shot of the arena stands in the middle of the duel, so the bids and the running scores
    // are on screen.
    current = createArena(main, { seed, versionAId: defaultA.id, versionBId: defaultB.id, at: shot ? 17 : 0 });
  } else if (tab.id === 'replay') {
    current = createReplay(main, { seed, versionAId: defaultA.id, versionBId: defaultB.id, at: shot ? 17 : order });
  } else if (tab.id === 'leaderboard') {
    current = createLeaderboard(main);
  } else if (tab.id === 'versions') {
    const family = BOT_FAMILIES.find((f) => f.id === 'taktik') ?? BOT_FAMILIES[0];
    current = createVersions(main, {
      familyId: family.id,
      versionXId: family.versions[0].id,
      versionYId: family.versions[1].id,
    });
  } else {
    current = createDeveloper(main);
  }
}

/**
 * Builds the tabs and opens the first screen.
 * @returns {void}
 */
function boot() {
  for (const tab of TABS) {
    const node = el('button', {
      type: 'button',
      text: tab.label,
      attrs: { role: 'tab', 'data-tab': tab.id },
      on: { click: () => open(tab.id) },
    });
    tabBar.appendChild(node);
  }
  const wanted = shot && TABS.some((t) => t.id === shot) ? shot : (wantedTab && TABS.some((t) => t.id === wantedTab) ? wantedTab : 'arena');
  open(wanted);
}

boot();

// The screenshot harness: when a shot is asked for, the page says so once it is fully painted.
if (shot) {
  const setReady = () => {
    window.__shotReady = true;
  };
  if (document.readyState === 'complete') setReady();
  else window.addEventListener('load', () => window.setTimeout(setReady, 60));
}
