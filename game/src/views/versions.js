// The version comparison: two versions of one bot, run against the same three opponents on the
// same seeds, side by side, with the orders where the result changed listed underneath.
import { el, button, select, clear } from '../dom.js';
import { ALL_VERSIONS, BOT_FAMILIES, versionById } from '../bots.js';
import { compareVersions } from '../tournament.js';

/**
 * The version comparison screen.
 * @param {HTMLElement} root the element to fill
 * @param {{familyId: string, versionXId: string, versionYId: string}} initial what to compare
 * @returns {{destroy: () => void}} the screen's handle
 */
export function createVersions(root, initial) {
  let familyId = initial.familyId;
  let versionXId = initial.versionXId;
  let versionYId = initial.versionYId;
  let comparison = null;

  /**
   * The three opponents of the family under test: the other three families' first versions.
   * @returns {Array<object>} the opponents
   */
  function opponents() {
    const others = BOT_FAMILIES.filter((f) => f.id !== familyId).slice(0, 3);
    return others.map((f) => {
      const version = f.versions[0];
      const full = versionById(version.id);
      return { id: full.id, label: full.label, strategy: full.strategy };
    });
  }

  /**
   * Runs the comparison again.
   * @returns {void}
   */
  function run() {
    comparison = compareVersions({
      familyId,
      versionXId,
      versionYId,
      opponents: opponents(),
      seeds: [1, 2, 3],
    });
    paint();
  }

  /** @returns {void} */
  function paint() {
    clear(root);
    const family = BOT_FAMILIES.find((f) => f.id === familyId);
    const versions = family.versions;

    const picker = el('div', { class: 'panel' },
      el('h2', { text: 'compare two versions of one bot' }),
      el('div', { class: 'row' },
        el('label', { class: 'field' }, 'family',
          select(BOT_FAMILIES.map((f) => ({ value: f.id, label: f.name })), familyId, (value) => {
            familyId = value;
            const next = BOT_FAMILIES.find((f) => f.id === value).versions;
            versionXId = next[0].id;
            versionYId = next[1].id;
            run();
          }, 'versions-family')),
        el('label', { class: 'field' }, 'version X',
          select(versions.map((v) => ({ value: v.id, label: `${family.name} ${v.label}` })), versionXId, (value) => {
            versionXId = value;
            run();
          }, 'versions-x')),
        el('label', { class: 'field' }, 'version Y',
          select(versions.map((v) => ({ value: v.id, label: `${family.name} ${v.label}` })), versionYId, (value) => {
            versionYId = value;
            run();
          }, 'versions-y')),
        button('Compare again', run, 'primary'),
      ),
      el('p', { class: 'note' },
        'both versions meet the same three opponents on the same three seeds, always in seat A, so the only thing that differs between the two runs is the version under test.'),
    );

    const x = versionById(versionXId);
    const y = versionById(versionYId);
    const summary = el('div', { class: 'panel' },
      el('h2', { text: 'the difference' }),
      el('div', { class: 'row' },
        el('div', {},
          el('div', { class: 'note', text: `version X · ${x.label}` }),
          el('div', { class: 'hash small' }, `${comparison.deltaX} points`),
          el('div', { class: 'note' }, x.note),
        ),
        el('div', {},
          el('div', { class: 'note', text: `version Y · ${y.label}` }),
          el('div', { class: 'hash small' }, `${comparison.deltaY} points`),
          el('div', { class: 'note' }, y.note),
        ),
        el('div', {},
          el('div', { class: 'note', text: 'difference (Y minus X)' }),
          el('div', { class: `hash small ${comparison.delta >= 0 ? 'pos' : 'neg'}` }, `${comparison.delta >= 0 ? '+' : ''}${comparison.delta}`),
          el('div', { class: 'note' }, `${comparison.duels} duels played`),
        ),
      ),
    );

    const table = el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { text: 'opponent' }),
        el('th', { text: 'X won' }),
        el('th', { text: 'X drawn' }),
        el('th', { text: 'X lost' }),
        el('th', { text: 'X points' }),
        el('th', { text: 'Y won' }),
        el('th', { text: 'Y drawn' }),
        el('th', { text: 'Y lost' }),
        el('th', { text: 'Y points' }),
        el('th', { text: 'difference' }),
      )),
      el('tbody', {}, ...comparison.opponents.map((row) => el('tr', {},
        el('td', { class: 'name', text: row.opponentName }),
        el('td', { text: String(row.x.wins) }),
        el('td', { text: String(row.x.draws) }),
        el('td', { text: String(row.x.losses) }),
        el('td', { text: String(row.x.score) }),
        el('td', { text: String(row.y.wins) }),
        el('td', { text: String(row.y.draws) }),
        el('td', { text: String(row.y.losses) }),
        el('td', { text: String(row.y.score) }),
        el('td', { class: row.delta >= 0 ? 'pos' : 'neg', text: (row.delta >= 0 ? '+' : '') + row.delta }),
      ))),
    );

    const changed = el('div', { class: 'panel grow' },
      el('h2', { text: 'the orders where the result changed' }),
      comparison.changedOrders.length === 0
        ? el('p', { class: 'note' }, 'the two versions bid the same and won the same on every order.')
        : el('div', { class: 'scroll log' }, ...comparison.changedOrders.slice(0, 200).map((change) => el('div', { class: 'row-line' },
          el('div', { class: 'head' },
            `seed ${change.seed} vs ${change.opponent} · order ${change.orderIndex + 1} · ${change.order.size}u ceiling ${change.order.ceiling}`),
          el('div', { class: 'why' },
            el('span', { class: 'win-a' }, `X bid ${change.bidX === null ? 'pass' : change.bidX}`),
            ` (${change.wonX ? 'won' : 'lost'}), `,
            el('span', { class: 'win-b' }, `Y bid ${change.bidY === null ? 'pass' : change.bidY}`),
            ` (${change.wonY ? 'won' : 'lost'})`),
        ))),
      comparison.changedOrders.length > 200
        ? el('p', { class: 'note' }, `showing the first 200 of ${comparison.changedOrders.length} changed orders.`)
        : el('p', { class: 'note' }, `${comparison.changedOrders.length} changed orders.`),
    );

    const all = el('div', { class: 'panel grow' },
      el('h2', { text: 'every version' }),
      el('table', {},
        el('thead', {}, el('tr', {},
          el('th', { text: 'version' }),
          el('th', { text: 'family' }),
          el('th', { text: 'what it does' }),
        )),
        el('tbody', {}, ...ALL_VERSIONS.map((v) => el('tr', {},
          el('td', { class: 'name', text: v.label }),
          el('td', { text: v.familyName }),
          el('td', { class: 'name', text: v.note }),
        ))),
      ),
    );

    root.append(
      picker,
      el('div', { class: 'row', style: 'margin-top:16px' }, summary),
      el('div', { class: 'row', style: 'margin-top:16px' },
        el('div', { class: 'panel grow' }, el('h2', { text: 'the duels, side by side' }), table),
        changed,
      ),
      el('div', { class: 'row', style: 'margin-top:16px' }, all),
    );
  }

  run();
  return { destroy() {} };
}
