// The developer page: the bot interface written out, and a JSON export and import of a full
// duel log. The import is real: an imported log is walked order by order like a replay.
import { el, button, clear } from '../dom.js';
import { ALL_VERSIONS, versionById } from '../bots.js';
import { playDuel, logToJson } from '../engine.js';
import { ORDER_COUNT, PLAYINGS, CAPACITY_START, COST_PER_UNIT } from '../rules.js';
import { bidTable, logLine, seatCards } from './common.js';

const INTERFACE_TEXT = `// A bot is a plain function. It is handed the visible state of the order
// on offer and returns one whole-number bid, or null to pass. It never sees the
// other bot's bid: the bids are sealed.
//
//   (view, ctx) => number | null
//
// view: what the bot is allowed to see
//   orderIndex    the order's number, 0-based          (0 .. 29)
//   orderCount    how many orders the duel has         (30)
//   ordersLeft    how many orders come after this one  (0 .. 29)
//   size          capacity units the order needs       (1 .. 5)
//   ceiling       the most that may be paid            (8 .. 28)
//   cost          what the order costs                 (3 points a unit)
//   capacityLeft  the bot's own remaining capacity     (0 .. 24)
//   score         the bot's own running score
//
// ctx: what the arena lends the bot
//   random()      a seeded stream in [0, 1), the same on every replay of the seed
//
// A bid is legal only when it is above the cost, at most the ceiling, and the
// bot has the capacity left. Anything else makes the bot pass the order, and
// the move log says which rule the bid broke.
//
// Register a bot by adding it to BOT_FAMILIES in game/src/bots.js, or by
// writing your own module and adding it to ALL_VERSIONS there.

/** A bot that takes every order it can afford at the floor price. */
function sprint(view) {
  if (view.capacityLeft < view.size) return null;
  return view.cost + 1;
}

/** A bot that bids the ceiling whenever it can afford the order. */
function marge(view) {
  if (view.capacityLeft < view.size) return null;
  return view.ceiling;
}
`;

/**
 * The developer page.
 * @param {HTMLElement} root the element to fill
 * @returns {{destroy: () => void}} the screen's handle
 */
export function createDeveloper(root) {
  let log = null;
  let imported = null;

  /**
   * Exports the log of the chosen duel as JSON, into the text box below.
   * @returns {void}
   */
  function exportLog() {
    const a = versionById(document.getElementById('dev-bot-a').value);
    const b = versionById(document.getElementById('dev-bot-b').value);
    const seed = Number.parseInt(document.getElementById('dev-seed').value, 10) || 0;
    log = playDuel({ seed, versionA: a, versionB: b });
    imported = null;
    document.getElementById('dev-json').value = logToJson(log);
    paintLog();
  }

  /**
   * Imports a duel log from the text box and walks it again.
   * @returns {void}
   */
  function importLog() {
    const text = document.getElementById('dev-json').value;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.playings) || !Array.isArray(parsed.orders)) {
        throw new Error('the text is not a duel log');
      }
      imported = parsed;
      log = null;
    } catch (err) {
      imported = null;
      const box = document.getElementById('dev-status');
      if (box) box.textContent = `could not import: ${err.message}`;
      paintLog();
      return;
    }
    paintLog();
  }

  /** @returns {void} */
  function paintLog() {
    const host = document.getElementById('dev-log');
    if (!host) return;
    clear(host);
    const source = imported ?? log;
    if (!source) {
      host.appendChild(el('p', { class: 'note' }, 'export a duel, or import a log, to see it here.'));
      return;
    }
    const moves = source.playings.flatMap((p) => p.moves);
    const status = document.getElementById('dev-status');
    if (status) {
      status.textContent = imported
        ? `imported log: seed ${source.seed}, ${source.versionA} against ${source.versionB}, ${moves.length} orders, hash ${source.logHash ?? '(none)'}`
        : `exported log: seed ${source.seed}, ${source.versionA} against ${source.versionB}, ${moves.length} orders, hash ${source.logHash}`;
    }
    host.append(
      el('div', { class: 'row' }, ...seatCards(source, 0)),
      el('div', { class: 'scroll log', style: 'margin-top:12px' }, ...moves.map((m) => logLine(m, false, source))),
    );
  }

  /** @returns {void} */
  function paint() {
    clear(root);
    const picker = el('div', { class: 'panel' },
      el('h2', { text: 'export a duel log' }),
      el('div', { class: 'row' },
        el('label', { class: 'field' }, 'bot A',
          el('select', { id: 'dev-bot-a' }, ...ALL_VERSIONS.map((v) => el('option', { value: v.id, text: v.label })))),
        el('label', { class: 'field' }, 'bot B',
          el('select', { id: 'dev-bot-b' }, ...ALL_VERSIONS.map((v) => el('option', { value: v.id, text: v.label })))),
        el('label', { class: 'field' }, 'seed',
          el('input', { id: 'dev-seed', type: 'number', value: '1', min: '0', step: '1' })),
        button('Export the log as JSON', exportLog, 'primary'),
        button('Import a log from the box below', importLog),
      ),
      el('p', { class: 'note', id: 'dev-status' }, 'no log yet'),
    );

    const interfacePanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the bot interface' }),
      el('pre', { class: 'code', text: INTERFACE_TEXT }),
      el('p', { class: 'note' },
        `a bid must be above the cost of ${COST_PER_UNIT} points a capacity unit, at most the order's ceiling, and fit the capacity the bot has left; the lowest valid bid wins the order, and an order nobody bids on legally goes to nobody. Every duel is ${ORDER_COUNT} orders played ${PLAYINGS} times with the seats swapped, each bot starting with ${CAPACITY_START} capacity units.`),
    );

    const jsonPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the duel log, as JSON' }),
      el('textarea', { id: 'dev-json', placeholder: 'export a duel, or paste a log here and import it' }),
      el('div', { id: 'dev-log', class: 'panel', style: 'margin-top:12px' }),
    );

    root.append(
      picker,
      el('div', { class: 'row', style: 'margin-top:16px' }, interfacePanel, jsonPanel),
    );
  }

  paint();
  return { destroy() {} };
}
