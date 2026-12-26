// The leaderboard: a round-robin of the built-in bots. Every pair meets on every seed, in both
// seat orders, and the standings show the wins, the draws, the losses, the league points (3 for
// a win, 1 for a draw) and the average score.
import { el, button, select, clear } from '../dom.js';
import { ALL_VERSIONS, BOT_FAMILIES } from '../bots.js';
import { runLeaderboard, LEADERBOARD_SEEDS } from '../tournament.js';

/**
 * The leaderboard screen.
 * @param {HTMLElement} root the element to fill
 * @returns {{destroy: () => void}} the screen's handle
 */
export function createLeaderboard(root) {
  let seeds = [...LEADERBOARD_SEEDS];
  let result = null;

  /**
   * Runs the round-robin again.
   * @returns {void}
   */
  function run() {
    result = runLeaderboard({ seeds });
    paint();
  }

  /** @returns {void} */
  function paint() {
    clear(root);
    const seedChoices = [1, 2, 3, 4, 5, 6, 7, 8];
    const picker = el('div', { class: 'panel' },
      el('h2', { text: 'the round-robin' }),
      el('div', { class: 'row' },
        el('label', { class: 'field' }, 'seeds',
          select(seedChoices.map((n) => ({ value: String(n), label: `seed ${n}` })), String(seeds[0]), (value) => {
            seeds = [Number(value)];
            run();
          }, 'leaderboard-seeds')),
        el('label', { class: 'field' }, 'more seeds',
          select([1, 2, 3, 4].map((n) => ({ value: String(n), label: `+${n}` })), String(seeds.length > 1 ? seeds.length - 1 : 0), (value) => {
            const count = Number(value);
            seeds = seedChoices.slice(0, count);
            run();
          }, 'leaderboard-seed-count')),
        button('Run the round-robin', run, 'primary'),
      ),
      el('p', { class: 'note' },
        `every pair of the ${ALL_VERSIONS.length} bot versions meets on each of the ${seeds.length} seed${seeds.length === 1 ? '' : 's'}, in both seat orders: ${result.duels} duels, all played by the duel engine.`),
    );

    const table = el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { text: '#' }),
        el('th', { text: 'bot version' }),
        el('th', { text: 'family' }),
        el('th', { text: 'won' }),
        el('th', { text: 'drawn' }),
        el('th', { text: 'lost' }),
        el('th', { text: 'league points' }),
        el('th', { text: 'average score' }),
        el('th', { text: 'average margin' }),
      )),
      el('tbody', {}, ...result.rows.map((row, index) => el('tr', { class: index === 0 ? 'lead' : '' },
        el('td', { text: String(index + 1) }),
        el('td', { class: 'name', text: row.name }),
        el('td', { text: row.family }),
        el('td', { text: String(row.wins) }),
        el('td', { text: String(row.draws) }),
        el('td', { text: String(row.losses) }),
        el('td', { text: String(row.points) }),
        el('td', { text: row.averageScore.toFixed(1) }),
        el('td', { class: row.averageMargin >= 0 ? 'pos' : 'neg', text: (row.averageMargin >= 0 ? '+' : '') + row.averageMargin.toFixed(1) }),
      ))),
    );

    const families = el('div', { class: 'panel' },
      el('h2', { text: 'the built-in bots' }),
      el('table', {},
        el('thead', {}, el('tr', {},
          el('th', { text: 'family' }),
          el('th', { text: 'what it does' }),
          el('th', { text: 'versions' }),
        )),
        el('tbody', {}, ...BOT_FAMILIES.map((family) => el('tr', {},
          el('td', { class: 'name', text: family.name }),
          el('td', { class: 'name', text: family.blurb }),
          el('td', { class: 'name' }, ...family.versions.map((v) => el('div', { class: 'note' }, `${v.label}: ${v.note}`))),
        ))),
      ),
    );

    root.append(
      picker,
      el('div', { class: 'row', style: 'margin-top:16px' },
        el('div', { class: 'panel grow' }, el('h2', { text: 'the standings' }), table),
        families,
      ),
    );
  }

  run();
  return { destroy() {} };
}
