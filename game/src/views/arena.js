// The arena: the live duel. Choose bot A, bot B and a seed, then play the duel order by order,
// with both bids, the winner, the capacity left and the running score visible, and with play,
// pause, step forward and step back.
import { el, button, select, numberField, clear } from '../dom.js';
import { ALL_VERSIONS } from '../bots.js';
import { createDuel, duelView } from '../engine.js';
import { ORDER_COUNT, PLAYINGS } from '../rules.js';
import { seatCards, orderStrips, bidTable, logLine, rulesNote } from './common.js';

/**
 * The arena screen.
 * @param {HTMLElement} root the element to fill
 * @param {{seed: number, versionAId: string, versionBId: string}} initial the duel to start on
 * @returns {{destroy: () => void}} the screen's handle
 */
export function createArena(root, initial) {
  let seed = initial.seed;
  let versionAId = initial.versionAId;
  let versionBId = initial.versionBId;
  let duel = null;
  let cursor = 0;
  let playing = false;
  let timer = null;

  const versionOf = (id) => ALL_VERSIONS.find((v) => v.id === id);

  /**
   * Starts a fresh duel with the current choices.
   * @returns {void}
   */
  function reset() {
    duel = createDuel({ seed, versionA: versionOf(versionAId), versionB: versionOf(versionBId) });
    cursor = 0;
    if (initial.at > 0) move(initial.at);
    else paint();
  }

  /**
   * Steps the duel forward one order. Stepping back rebuilds the duel from the start, which is
   * safe because the duel is a pure function of the seed and the two bots.
   * @param {number} delta how many orders to move
   * @returns {void}
   */
  function move(delta) {
    const total = ORDER_COUNT * PLAYINGS;
    const target = Math.max(0, Math.min(total, cursor + delta));
    if (target === cursor) return;
    if (target < cursor) {
      duel = createDuel({ seed, versionA: versionOf(versionAId), versionB: versionOf(versionBId) });
      for (let i = 0; i < target; i++) duel.step();
    } else {
      while (cursor < target && duel.step() !== null) cursor += 1;
      cursor = target;
    }
    paint();
  }

  /**
   * Starts or stops the automatic play.
   * @returns {void}
   */
  function togglePlay() {
    playing = !playing;
    if (playing) {
      timer = window.setInterval(() => {
        if (cursor >= ORDER_COUNT * PLAYINGS) {
          pause();
          return;
        }
        move(1);
      }, 550);
    } else {
      pause();
    }
    paint();
  }

  /**
   * Stops the automatic play.
   * @returns {void}
   */
  function pause() {
    playing = false;
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  }

  /** @returns {void} */
  function paint() {
    clear(root);
    const total = ORDER_COUNT * PLAYINGS;
    const moves = duel.moves.slice();
    const move = cursor > 0 ? moves[cursor - 1] : null;

    const controls = el('div', { class: 'controls' },
      button(playing ? 'Pause' : 'Play', togglePlay, 'primary'),
      button('Step forward', () => move(1)),
      button('Step back', () => move(-1)),
      button('Restart', () => { pause(); reset(); }),
      button('Jump to end', () => { pause(); move(total); }),
      el('span', { class: 'badge' }, `order ${Math.min(cursor + 1, total)} of ${total}`),
      el('span', { class: 'badge' }, `seed ${seed}`),
    );

    const picker = el('div', { class: 'panel' },
      el('h2', { text: 'the duel' }),
      el('div', { class: 'row' },
        el('label', { class: 'field' }, 'bot A',
          select(ALL_VERSIONS.map((v) => ({ value: v.id, label: `${v.label} — ${v.note}` })), versionAId, (value) => {
            versionAId = value;
            pause();
            reset();
          }, 'arena-bot-a')),
        el('label', { class: 'field' }, 'bot B',
          select(ALL_VERSIONS.map((v) => ({ value: v.id, label: `${v.label} — ${v.note}` })), versionBId, (value) => {
            versionBId = value;
            pause();
            reset();
          }, 'arena-bot-b')),
        el('label', { class: 'field' }, 'seed',
          numberField(seed, (value) => {
            seed = value;
            pause();
            reset();
          }, 'arena-seed')),
      ),
      controls,
    );

    const seats = el('div', { class: 'seats' });
    const view = duelView(duel);
    seats.append(...seatCards(view, cursor));

    const orderPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the order book' }),
      orderStrips(view, cursor),
      rulesNote(),
    );

    const bidsPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the sealed bids on the last order decided' }),
      bidTable(move, view),
    );

    const logPanel = el('div', { class: 'panel grow' },
      el('h2', { text: 'the move log, oldest first' }),
      el('div', { class: 'scroll log' }, ...moves.map((m) => logLine(m, moves.indexOf(m) === cursor, view))),
    );

    const identity = el('div', { class: 'panel' },
      el('h2', { text: 'this duel' }),
      el('div', { class: 'row' },
        el('div', {},
          el('div', { class: 'note', text: 'seed' }),
          el('div', { class: 'hash' }, String(seed)),
        ),
        el('div', {},
          el("div", { class: "note", text: "duel-log hash (so far)" }),
          el('div', { class: 'hash' }, view.logHash),
        ),
      ),
    );

    root.append(
      picker,
      el('div', { class: 'row', style: 'margin-top:16px' }, seats, identity),
      el('div', { class: 'row', style: 'margin-top:16px' }, bidsPanel, orderPanel),
      el('div', { class: 'row', style: 'margin-top:16px' }, logPanel),
    );
  }

  reset();
  return {
    destroy() {
      pause();
    },
  };
}
