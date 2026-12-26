// The pieces every screen shares: how a duel is walked, how the two bots are shown, and how the
// order book is drawn.
//
// The points and the capacity belong to the bot, not to the seat it happens to sit in: the seats
// are swapped between the two playings, the bots are not. So a bot keeps its points over the two
// playings, and the capacity it has left is the capacity of the playing the duel stands in.
import { el, clear } from '../dom.js';
import { CAPACITY_START, COST_PER_UNIT, ORDER_COUNT, PLAYINGS, TIE_PRIORITY_SEAT } from '../rules.js';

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
 * The bot that won an order, as 'A' or 'B', or null when nobody won it.
 *
 * An imported log may come from an older export that does not name the winning bot, so the seat
 * that won is read back through the seat A of the playing.
 * @param {import('../engine.js').Move} move the move
 * @returns {'A'|'B'|null} the bot that won
 */
export function winnerSideOf(move) {
  if (move.winnerSide !== undefined && move.winnerSide !== null) return move.winnerSide;
  if (move.winnerSeat === null || move.winnerSeat === undefined) return null;
  return move.winnerSeat === move.seatA ? 'A' : 'B';
}

/**
 * The two bots' own state after the moves played before `index`.
 *
 * The points and the orders won are the bot's, over both playings. The capacity is the bot's for
 * the playing the duel stands in: each playing starts both bots fresh at the full 24 units, so
 * the capacity left falls back to the full amount when the second playing begins.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index how many moves have been played
 * @returns {{A: {score: number, ordersWon: number, capacityLeft: number, spent: number}, B: {score: number, ordersWon: number, capacityLeft: number, spent: number}}} the two bots' state
 */
export function botStates(log, index) {
  const moves = flatMoves(log);
  const played = moves.slice(0, Math.max(0, index));
  // The playing the duel stands in: the second one once the 30 orders of the first are played.
  const currentPlaying = index >= ORDER_COUNT ? 1 : 0;
  const states = {
    A: { score: 0, ordersWon: 0, capacityLeft: CAPACITY_START, spent: 0 },
    B: { score: 0, ordersWon: 0, capacityLeft: CAPACITY_START, spent: 0 },
  };
  for (const move of played) {
    const side = winnerSideOf(move);
    if (side === null) continue;
    const state = states[side];
    state.score += move.points;
    state.ordersWon += 1;
    if (move.playing === currentPlaying) state.spent += move.order.size;
  }
  for (const side of ['A', 'B']) {
    states[side].capacityLeft = CAPACITY_START - states[side].spent;
  }
  return states;
}

/**
 * The cards of the two bots: the bot, the points it has earned, the capacity it has left in the
 * playing the duel stands in and the orders it has won.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index how many moves have been played
 * @returns {Array<HTMLElement>} the two cards, bot A first
 */
export function seatCards(log, index) {
  const moves = flatMoves(log);
  const states = botStates(log, index);
  const move = index < moves.length ? moves[index] : moves[moves.length - 1];
  const seatA = move ? move.seatA : 0;
  const names = { A: log.versionA, B: log.versionB };
  return [0, 1].map((seat) => {
    const side = seat === seatA ? 'A' : 'B';
    const st = states[side];
    const spent = st.spent;
    const meter = el('div', { class: 'meter' });
    for (let i = 0; i < CAPACITY_START; i++) {
      meter.appendChild(el('span', { class: i < spent ? 'on' : '', title: i < spent ? 'capacity spent' : 'capacity left' }));
    }
    return el(
      'div',
      { class: `panel seat ${side.toLowerCase()}` },
      el('div', { class: 'who' }, `${side} · `, el('span', { class: side === 'A' ? 'win-a' : 'win-b' }, names[side])),
      el('div', { class: 'big' }, String(st.score)),
      el('div', { class: 'stat' }, 'points the bot has earned, over both playings'),
      el('div', { class: 'stat' }, `sitting in seat ${seat} · capacity ${st.capacityLeft}/${CAPACITY_START} left in this playing (${spent} spent) · ${st.ordersWon} orders won`),
      meter,
    );
  });
}

/**
 * The order book as two strips, one per playing, each showing the 30 orders.
 * @param {import('../engine.js').DuelLog} log the duel's log
 * @param {number} index how many moves have been played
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
    wrap.appendChild(el('div', {}, el('div', { class: 'note' }, `playing ${playing + 1} · ${playing === 0 ? 'the bot A sits in seat 0' : 'the seats are swapped: the bot A sits in seat 1'}`), strip));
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
      el('th', { text: 'seat it bid from' }),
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
    const side = winnerSideOf(move);
    const names = { A: log.versionA, B: log.versionB };
    body.appendChild(
      el('tr', {},
        el('td', { class: 'name' }, side === null ? 'nobody won' : `${side} won`),
        el('td', { text: move.winnerSeat === null ? '—' : String(move.winnerSeat) }),
        el('td', { text: move.points === 0 ? '0' : `+${move.points}` }),
        el('td', { text: '' }),
        el('td', { class: 'why', text: side === null
          ? `${move.reason}`
          : `${names[side]} takes it: ${move.reason}. Its points for the duel go up by ${move.points}.` }),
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
  const side = winnerSideOf(move);
  const winner = side === null ? 'nobody won' : `${side} won`;
  return el('div', { class: `row-line${isNow ? ' now' : ''}` },
    el('div', { class: 'head' },
      `p${move.playing + 1} #${move.orderIndex + 1} `,
      el('span', { class: 'win-a' }, `A ${label(bidA)}`),
      ' vs ',
      el('span', { class: 'win-b' }, `B ${label(bidB)}`),
      ' → ',
      el('span', { class: side === null ? 'why' : 'win' }, `${winner}${move.points ? ` +${move.points}` : ''}`),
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
    `30 orders · 1 to 5 capacity units each, paying at most 8 to 28 points · each bot starts each playing with ${CAPACITY_START} capacity units, and keeps the points it has earned across the two playings · a bid must beat the cost of ${COST_PER_UNIT} points a unit, stay under the ceiling and fit the capacity the bot has left · the lowest valid bid wins the order, equal bids go to the fixed seat priority of seat ${TIE_PRIORITY_SEAT} · every sequence is played twice with the seats swapped.`,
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
