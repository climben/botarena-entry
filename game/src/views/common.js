// The pieces every screen shares: how a duel is walked, how the seats and the bids are shown, and
// how the order book is drawn.
import { el, clear } from '../dom.js';
import { CAPACITY_START, COST_PER_UNIT, PLAYINGS, TIE_PRIORITY_SEAT } from '../rules.js';

/**
 * The moves of a duel as one flat list, in the order they were played: the 30 orders of the first
 * playing, then the 30 of the second, the seats swapped.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @returns {Array<import('../engine.js').Move>} the moves, flat
 */
export function flatMoves(log) {
  return log.playings.flatMap((p) => p.moves);
}

/**
 * The seats' state before the move at `index`: the start of the duel for the first move, and the
 * state the previous move left behind for the rest.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index the move's index in the flat list
 * @returns {Array<{capacityLeft: number, score: number, ordersWon: number}>} the two seats' state
 */
export function stateBefore(log, index) {
  if (index <= 0) {
    return [
      { capacityLeft: CAPACITY_START, score: 0, ordersWon: 0 },
      { capacityLeft: CAPACITY_START, score: 0, ordersWon: 0 },
    ];
  }
  const moves = flatMoves(log);
  const previous = moves[index - 1];
  const won = [0, 0];
  for (let i = 0; i < index; i++) {
    if (moves[i].winnerSeat !== null) won[moves[i].winnerSeat] += 1;
  }
  return [
    { capacityLeft: previous.after[0].capacityLeft, score: previous.after[0].score, ordersWon: won[0] },
    { capacityLeft: previous.after[1].capacityLeft, score: previous.after[1].score, ordersWon: won[1] },
  ];
}

/**
 * The seat cards of a duel: the bot, its score, its capacity left and the orders it has won.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index the move index the cards are shown at
 * @returns {Array<HTMLElement>} the two cards, A first
 */
export function seatCards(log, index) {
  const moves = flatMoves(log);
  const state = stateBefore(log, index);
  const move = index < moves.length ? moves[index] : moves[moves.length - 1];
  const seatA = move ? move.seatA : 0;
  const names = { A: log.versionA, B: log.versionB };
  return [0, 1].map((seat) => {
    const side = seat === seatA ? 'A' : 'B';
    const st = state[seat];
    const spent = CAPACITY_START - st.capacityLeft;
    const meter = el('div', { class: 'meter' });
    for (let i = 0; i < CAPACITY_START; i++) {
      meter.appendChild(el('span', { class: i < spent ? 'on' : '', title: i < spent ? 'capacity spent' : 'capacity left' }));
    }
    return el(
      'div',
      { class: `panel seat ${side.toLowerCase()}` },
      el('div', { class: 'who' }, `${side} · `, el('span', { class: side === 'A' ? 'win-a' : 'win-b' }, names[side])),
      el('div', { class: 'big' }, String(st.score)),
      el('div', { class: 'stat' }, 'points so far'),
      el('div', { class: 'stat' }, `seat ${seat} · capacity ${st.capacityLeft}/${CAPACITY_START} left (${spent} spent) · ${st.ordersWon} orders won`),
      meter,
    );
  });
}

/**
 * The order book as two strips, one per playing, each showing the 30 orders.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index the move index
 * @returns {HTMLElement} the strips
 */
export function orderStrips(log, index) {
  const wrap = el('div', { class: 'orders' });
  const moves = flatMoves(log);
  for (let playing = 0; playing < PLAYINGS; playing++) {
    const strip = el('div', { class: 'orders' });
    for (const order of log.orders) {
      // The order the duel stands on is the last one decided; the next one is still to come.
      const at = index - 1;
      let mark = 'pending';
      if (at >= 0) {
        const move = moves.find((m) => m.playing === playing && m.orderIndex === order.index);
        if (move && moves.indexOf(move) < at) mark = 'done';
        else if (move && moves.indexOf(move) === at) mark = 'now';
      }
      strip.appendChild(
        el('span', { class: mark, title: `order ${order.index + 1}: ${order.size} units, ceiling ${order.ceiling}` },
          `${order.index + 1}:${order.size}u/${order.ceiling}`),
      );
    }
    wrap.appendChild(el('div', {}, el('div', { class: 'note' }, `playing ${playing + 1} · ${playing === 0 ? 'A in seat 0' : 'A in seat 1'}`), strip));
  }
  return wrap;
}

/**
 * The table of bids on one order: what each bot bid, whether it was legal, and why.
 * @param {import('../engine.js').Move|null} move the move to show, null before the first order
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @returns {HTMLElement} the table
 */
export function bidTable(move, log) {
  const table = el('table', { class: 'log' });
  table.appendChild(
    el('thead', {}, el('tr', {},
      el('th', { text: 'bot' }),
      el('th', { text: 'seat' }),
      el('th', { text: 'bid' }),
      el('th', { text: 'valid' }),
      el('th', { text: 'why' }),
    )),
  );
  const body = el('tbody');
  if (move === null) {
    body.appendChild(el('tr', {}, el('td', { colspan: '5', class: 'why', text: 'no order played yet' })));
  } else {
    for (const bid of move.bids) {
      const name = bid.side === 'A' ? log.versionA : log.versionB;
      const label = bid.bid === null ? 'pass' : String(bid.bid);
      const cls = bid.valid ? (move.winnerSeat === bid.seat ? 'win' : 'lose') : 'pass';
      body.appendChild(
        el('tr', {},
          el('td', { class: 'name' }, `${bid.side} · `, el('span', { class: bid.side === 'A' ? 'win-a' : 'win-b' }, name)),
          el('td', { text: String(bid.seat) }),
          el('td', { class: cls, text: label }),
          el('td', { class: cls, text: bid.valid ? 'yes' : 'no' }),
          el('td', { class: 'why', text: bid.reason }),
        ),
      );
    }
    body.appendChild(
      el('tr', {},
        el('td', { class: 'name', text: 'outcome' }),
        el('td', { text: move.winnerSeat === null ? '—' : String(move.winnerSeat) }),
        el('td', { text: move.points === 0 ? '0' : `+${move.points}` }),
        el('td', { text: '' }),
        el('td', { class: 'why', text: move.reason }),
      ),
    );
  }
  table.appendChild(body);
  return table;
}

/**
 * The line of the move log for one order.
 * @param {import('../engine.js').Move} move the move
 * @param {boolean} isNow whether this is the order being shown
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @returns {HTMLElement} the line
 */
export function logLine(move, isNow, log) {
  const bidA = move.bids.find((b) => b.side === 'A');
  const bidB = move.bids.find((b) => b.side === 'B');
  const label = (bid) => (bid.bid === null ? 'pass' : String(bid.bid));
  const winner = move.winnerSeat === null ? 'nobody' : `seat ${move.winnerSeat}`;
  return el('div', { class: `row-line${isNow ? ' now' : ''}` },
    el('div', { class: 'head' },
      `p${move.playing + 1} #${move.orderIndex + 1} `,
      el('span', { class: 'win-a' }, `A ${label(bidA)}`),
      ' vs ',
      el('span', { class: 'win-b' }, `B ${label(bidB)}`),
      ' → ',
      el('span', { class: move.winnerSeat === null ? 'why' : 'win' }, `${winner}${move.points ? ` +${move.points}` : ''}`),
    ),
    el('div', { class: 'why' }, `${move.order.size}u ceiling ${move.order.ceiling} · ${move.reason}`),
  );
}

/**
 * A short line about the rules, for the foot of every screen.
 * @returns {HTMLElement} the line
 */
export function rulesNote() {
  return el('p', { class: 'note' },
    `30 orders · 1 to 5 capacity units each, paying at most 8 to 28 points · each bot starts with ${CAPACITY_START} capacity units · a bid must beat the cost of ${COST_PER_UNIT} points a unit, stay under the ceiling and fit the capacity left · the lowest valid bid wins, ties go to seat ${TIE_PRIORITY_SEAT} · every sequence is played twice with the seats swapped.`,
  );
}

/**
 * Replaces the children of an element.
 * @param {HTMLElement} node the element
 * @param {...any} children the new children
 * @returns {HTMLElement} the element
 */
export function fill(node, ...children) {
  clear(node);
  for (const child of children) if (child) node.appendChild(child);
  return node;
}
