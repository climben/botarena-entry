// The replay: a finished duel opened from its seed and stepped through order by order, with the
// reason every order was won or lost shown next to it, and the seed and the duel-log hash on
// screen so the log can be compared with another run.
import { el, button, select, numberField, clear } from '../dom.js';
import { ALL_VERSIONS, versionById } from '../bots.js';
import { playDuel, logToJson } from '../engine.js';
import { ORDER_COUNT, PLAYINGS } from '../rules.js';
import { seatCards, orderStrips, bidTable, logLine, rulesNote, flatMoves } from './common.js';

/**
 * The replay screen.
 * @param {HTMLElement} root the element to fill
 * @param {{seed: number, versionAId: string, versionBId: string, at: number}} initial the duel to open and the order to stand on
 * @returns {{destroy: () => void}} the screen's handle
 */
export function createReplay(root, initial) {
  let seed = initial.seed;
  let versionAId = initial.versionAId;
  let versionBId = initial.versionBId;
  let log = null;
  let cursor = 0;

  /**
   * Opens the duel: the same seed and the same two bots always give the same log.
   * @returns {void}
   */
  function open() {
    const a = versionById(versionAId);
    const b = versionById(versionBId);
    log = playDuel({ seed, versionA: a, versionB: b });
    cursor = Math.max(0, Math.min(flatMoves(log).length, initial.at));
    paint();
  }

  /**
   * Moves the replay's cursor.
   * @param {number} delta how many orders to move
   * @returns {void}
   */
  function move(delta) {
    const total = flatMoves(log).length;
    cursor = Math.max(0, Math.min(total, cursor + delta));
    paint();
  }

  /** @returns {void} */
  function paint() {
    clear(root);
    const moves = flatMoves(log);
    const move = cursor > 0 ? moves[cursor - 1] : null;
    const total = moves.length;

    const picker = el('div', { class: 'panel' },
      el('h2', { text: 'open a duel' }),
      el('div', { class: 'row' },
        el('label', { class: 'field' }, 'bot A',
          select(ALL_VERSIONS.map((v) => ({ value: v.id, label: v.label })), versionAId, (value) => {
            versionAId = value;
            initial.at = 0;
            open();
          }, 'replay-bot-a')),
        el('label', { class: 'field' }, 'bot B',
          select(ALL_VERSIONS.map((v) => ({ value: v.id, label: v.label })), versionBId, (value) => {
            versionBId = value;
            initial.at = 0;
            open();
          }, 'replay-bot-b')),
        el('label', { class: 'field' }, 'seed',
          numberField(seed, (value) => {
            seed = value;
            initial.at = 0;
            open();
          }, 'replay-seed')),
      ),
      el('div', { class: 'controls' },
        button('Step forward', () => move(1), 'primary'),
        button('Step back', () => move(-1)),
        button('First order', () => { cursor = 0; paint(); }),
        button('Last order', () => { cursor = total; paint(); }),
        button('Copy the log as JSON', async () => {
          const text = logToJson(log);
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            // A browser that will not hand over the clipboard still gets the log on screen.
          }
          const box = document.getElementById('replay-json');
          if (box) box.value = text;
        }),
      ),
    );

    const identity = el('div', { class: 'panel' },
      el('h2', { text: 'this duel' }),
      el('div', { class: 'row' },
        el('div', {},
          el('div', { class: 'note', text: 'seed' }),
          el('div', { class: 'hash' }, String(seed)),
        ),
        el('div', {},
          el('div', { class: 'note', text: 'duel-log hash' }),
          el('div', { class: 'hash' }, log.logHash),
        ),
        el('div', {},
          el('div', { class: 'note', text: 'result' }),
          el('div', { class: 'hash' }, log.winner === 'draw' ? 'draw' : `${log.winner} wins`),
          el('div', { class: 'note' }, `${log.versionA} ${log.scoreA} : ${log.scoreB} ${log.versionB}`),
        ),
      ),
      el('p', { class: 'note' }, 'the same seed and the same two bots always produce exactly this log, so a hash that matches proves the duel was replayed exactly.'),
    );

    const seats = el('div', { class: 'seats' });
    seats.append(...seatCards(log, cursor));

    const orderPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the order book' }),
      orderStrips(log, cursor),
      el('div', { class: 'controls' }, el('span', { class: 'badge' }, `order ${Math.min(cursor + 1, total)} of ${total} (${ORDER_COUNT} per playing, ${PLAYINGS} playings)`)),
      rulesNote(),
    );

    const bidsPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'why this order went the way it did' }),
      bidTable(move, log),
      el('h3', { class: 'note', text: 'the move log' }),
      el('div', { class: 'scroll log' }, ...moves.map((m) => logLine(m, moves.indexOf(m) === cursor, log))),
    );

    const jsonPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the duel log as JSON' }),
      el('textarea', { id: 'replay-json', readonly: true, value: logToJson(log) }),
      el('p', { class: 'note' }, 'the developer page can import this text back and walk it again, order by order.'),
    );

    root.append(
      picker,
      el('div', { class: 'row', style: 'margin-top:16px' }, identity, seats),
      el('div', { class: 'row', style: 'margin-top:16px' }, orderPanel, bidsPanel),
      el('div', { class: 'row', style: 'margin-top:16px' }, jsonPanel),
    );
  }

  open();
  return { destroy() {} };
}
