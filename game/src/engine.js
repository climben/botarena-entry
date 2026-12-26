// The duel engine. It plays a duel order by order and writes down everything that happened: both
// sealed bids, the validity check and its reason for each, who won and why, the capacity spent
// and the running scores. The log it produces is the replay: the same seed and the same two bots
// always produce exactly the same log, byte for byte.
//
// Two ways in, both the same code:
//   createDuel(...)  a duel you step through yourself, order by order (the live arena)
//   playDuel(...)    a duel played to the end, with its full log (the replay, the leaderboard)
import { mulberry32, deriveSeed, shortHash } from './rng.js';
import { generateOrders } from './orders.js';
import {
  CAPACITY_START,
  PLAYINGS,
  checkBid,
  resolveOrder,
} from './rules.js';

/**
 * One bot's own state while a duel is played: the capacity it has left and the points it has
 * earned. It is tracked per bot, not per seat: the seats are swapped between the two playings,
 * the bot is not.
 * @typedef {Object} BotState
 * @property {number} capacityLeft the capacity units the bot has left
 * @property {number} score the points the bot has earned, over both playings
 * @property {number} ordersWon the orders the bot has won
 */

/**
 * One order's entry in the move log: everything that was decided on it.
 * @typedef {Object} Move
 * @property {number} playing which playing of the order sequence (0 or 1)
 * @property {number} seatA which seat held bot A in this playing
 * @property {number} orderIndex the order's number within the playing (0-based)
 * @property {{index: number, size: number, ceiling: number, cost: number}} order the order
 * @property {Array<{seat: number, side: 'A'|'B', versionId: string, bid: number|null, valid: boolean, reason: string, capacityBefore: number}>} bids the two sealed bids and their checks
 * @property {number|null} winnerSeat the seat that won the order, null when nobody did
 * @property {'A'|'B'|null} winnerSide the bot that won the order, null when nobody did
 * @property {string} reason why the order went the way it did
 * @property {number} points the points the winner earned, 0 when nobody won
 * @property {Array<{seat: number, capacityLeft: number, score: number, ordersWon: number}>} after the state of each seat after the order
 */

/**
 * A whole duel: both playings, the result and the log's fingerprint.
 * @typedef {Object} DuelLog
 * @property {number} seed the duel's seed
 * @property {string} versionA bot A's version id
 * @property {string} versionB bot B's version id
 * @property {Array<{index: number, size: number, ceiling: number, cost: number}>} orders the 30 orders
 * @property {Array<Playing>} playings the two playings, seats swapped
 * @property {number} scoreA bot A's total over both playings
 * @property {number} scoreB bot B's total over both playings
 * @property {'A'|'B'|'draw'} winner who won the duel
 * @property {number} margin the winner's lead in points, 0 on a draw
 * @property {string} logHash a short fingerprint of the whole log
 */

/**
 * What a bot is told about the order on offer. It sees the order, its own capacity left and its
 * own score, and never the other bot's bid.
 * @param {object} order the order on offer
 * @param {number} orderIndex the order's number
 * @param {number} orderCount how many orders the duel has
 * @param {BotState} state the bot's own state
 * @returns {import('./bots.js').BotView} the visible state
 */
function viewOf(order, orderIndex, orderCount, state) {
  return {
    orderIndex,
    orderCount,
    ordersLeft: orderCount - orderIndex - 1,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    capacityLeft: state.capacityLeft,
    score: state.score,
  };
}

/**
 * One bot's bid on one order. A bot that throws is caught: it loses the order, and the log says
 * why, rather than the duel falling over.
 * @param {import('./bots.js').BotStrategy} strategy the bot's strategy
 * @param {import('./bots.js').BotView} view the visible state
 * @param {() => number} random the bot's seeded noise stream
 * @returns {{bid: number|null, valid: boolean, reason: string}} the bid and its verdict
 */
function askBot(strategy, view, random) {
  let bid = null;
  let error = null;
  try {
    bid = strategy(view, { random });
  } catch (err) {
    error = (err && err.message) || String(err);
  }
  const check = checkBid(bid, view, view.capacityLeft, error);
  return { bid: bid === undefined ? null : bid, valid: check.valid, reason: check.reason };
}

/**
 * The points each bot earned over a set of moves.
 *
 * The points go to the bot that won the order, not to the seat it happened to sit in: the seats
 * are swapped between the two playings, the bots are not.
 * @param {Move[]} moves the moves
 * @returns {{scoreA: number, scoreB: number}} the two totals
 */
function totalsOf(moves) {
  let scoreA = 0;
  let scoreB = 0;
  for (const move of moves) {
    if (move.winnerSide === 'A') scoreA += move.points;
    else if (move.winnerSide === 'B') scoreB += move.points;
  }
  return { scoreA, scoreB };
}

/**
 * A duel in progress. It holds the order book, both bots' state, the moves played so far, and
 * a cursor that says which order comes next.
 * @param {{seed: number, versionA: object, versionB: object}} setup the duel to play
 * @returns {{seed: number, versionA: object, versionB: object, orders: Array<object>, state: BotState[], playing: number, cursor: number, moves: Move[], done: boolean, step: () => Move|null, result: () => object}} the duel
 */
export function createDuel({ seed, versionA, versionB }) {
  const orders = generateOrders(seed);
  const orderCount = orders.length;
  const sides = [
    { side: 'A', version: versionA },
    { side: 'B', version: versionB },
  ];
  // The state is the bots' own: side A is index 0, side B is index 1, whatever seat they hold.
  const state = [
    { capacityLeft: CAPACITY_START, score: 0, ordersWon: 0 },
    { capacityLeft: CAPACITY_START, score: 0, ordersWon: 0 },
  ];
  const moves = [];
  let playing = 0;
  let cursor = 0;

  /** Which seat each side holds in the current playing: the seats are swapped between playings. */
  const seatOfSide = () => (playing % 2 === 0 ? { A: 0, B: 1 } : { A: 1, B: 0 });

  /**
   * Plays the next order: both bots bid, the rules decide, the move is written down.
   * @returns {Move|null} the move, or null when the duel is over
   */
  function step() {
    if (playing >= PLAYINGS) return null;
    const seats = seatOfSide();
    if (cursor >= orderCount) {
      playing += 1;
      cursor = 0;
      // Each playing starts both bots fresh at the full 24 capacity units. Their points and
      // their order counts carry over: the duel is scored over the two playings together.
      state[0].capacityLeft = CAPACITY_START;
      state[1].capacityLeft = CAPACITY_START;
      if (playing >= PLAYINGS) return null;
      return step();
    }
    const order = orders[cursor];
    const bids = [];
    for (const { side, version } of sides) {
      const seat = seats[side];
      const sideIndex = side === 'A' ? 0 : 1;
      const botState = state[sideIndex];
      // The noise belongs to the bot, not to the seat: it is drawn from the duel's seed, the
      // bot's own identity and the order's number, so the same bot draws the same numbers
      // however the seats are swapped and however often the duel is replayed.
      const random = mulberry32(deriveSeed(seed, `bot:${side}:${version.id}:${cursor}`));
      const view = viewOf(order, cursor, orderCount, botState);
      const result = askBot(version.strategy, view, random);
      bids.push({
        seat,
        side,
        versionId: version.id,
        bid: result.bid,
        valid: result.valid,
        reason: result.reason,
        capacityBefore: botState.capacityLeft,
      });
    }
    const decision = resolveOrder(bids);
    let points = 0;
    let winnerSide = null;
    if (decision.winnerSeat !== null) {
      const winner = bids.find((b) => b.seat === decision.winnerSeat);
      const winnerIndex = winner.side === 'A' ? 0 : 1;
      const winnerState = state[winnerIndex];
      winnerState.capacityLeft -= order.size;
      winnerState.ordersWon += 1;
      points = winner.bid - order.cost;
      winnerState.score += points;
      winnerSide = winner.side;
    }
    const move = {
      playing,
      seatA: seats.A,
      orderIndex: cursor,
      order: { index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost },
      bids,
      winnerSeat: decision.winnerSeat,
      winnerSide,
      reason: decision.reason,
      points,
      // The state of each seat, which is the state of the bot sitting in it.
      after: [0, 1].map((seat) => {
        const botState = state[seat === seats.A ? 0 : 1];
        return {
          seat,
          capacityLeft: botState.capacityLeft,
          score: botState.score,
          ordersWon: botState.ordersWon,
        };
      }),
    };
    moves.push(move);
    cursor += 1;
    return move;
  }

  /**
   * The duel so far: the scores over the playings played, the winner and the fingerprint.
   * @returns {{scoreA: number, scoreB: number, winner: 'A'|'B'|'draw', margin: number, moves: Move[]}} the result
   */
  function result() {
    const { scoreA, scoreB } = totalsOf(moves);
    const winner = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'draw';
    return { scoreA, scoreB, winner, margin: Math.abs(scoreA - scoreB), moves };
  }

  return {
    seed,
    versionA,
    versionB,
    orders,
    state,
    moves,
    get playing() {
      return playing;
    },
    get cursor() {
      return cursor;
    },
    get done() {
      return playing >= PLAYINGS;
    },
    step,
    result,
  };
}

/**
 * Plays the whole duel: 30 orders, twice, the seats swapped.
 *
 * Nothing here depends on the time, on Math.random or on anything but the seed, the two bots and
 * the order book, so the log is a pure function of its inputs.
 * @param {{seed: number, versionA: object, versionB: object}} setup the duel to play
 * @returns {DuelLog} the duel and its full move log
 */
export function playDuel({ seed, versionA, versionB }) {
  const duel = createDuel({ seed, versionA, versionB });
  while (duel.step() !== null) {
    // The duel plays itself out; every move is written down as it happens.
  }
  const { scoreA, scoreB } = totalsOf(duel.moves);
  const winner = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'draw';
  const playings = [0, 1].map((index) => {
    const own = duel.moves.filter((m) => m.playing === index);
    const seatA = index === 0 ? 0 : 1;
    const totals = totalsOf(own);
    return {
      index,
      seatA,
      moves: own,
      scoreA: totals.scoreA,
      scoreB: totals.scoreB,
      capacityLeftA: CAPACITY_START - own.filter((m) => m.winnerSide === 'A').reduce((n, m) => n + m.order.size, 0),
      capacityLeftB: CAPACITY_START - own.filter((m) => m.winnerSide === 'B').reduce((n, m) => n + m.order.size, 0),
    };
  });
  const log = {
    seed,
    versionA: versionA.id,
    versionB: versionB.id,
    orders: duel.orders,
    playings,
    scoreA,
    scoreB,
    winner,
    margin: Math.abs(scoreA - scoreB),
  };
  log.logHash = hashLog(log);
  return log;
}

/**
 * The fingerprint of a duel log: a short hash of the whole log with the fingerprint itself left
 * out. Two duels with the same fingerprint played exactly the same moves.
 * @param {DuelLog} log the log to fingerprint
 * @returns {string} eight hex characters
 */
export function hashLog(log) {
  const body = {
    seed: log.seed,
    versionA: log.versionA,
    versionB: log.versionB,
    orders: log.orders,
    scoreA: log.scoreA,
    scoreB: log.scoreB,
    playings: log.playings.map((p) => ({
      index: p.index,
      seatA: p.seatA,
      scoreA: p.scoreA,
      scoreB: p.scoreB,
      moves: p.moves.map((m) => ({
        playing: m.playing,
        orderIndex: m.orderIndex,
        order: m.order,
        bids: m.bids.map((b) => ({ seat: b.seat, side: b.side, bid: b.bid, valid: b.valid })),
        winnerSeat: m.winnerSeat,
        winnerSide: m.winnerSide,
        points: m.points,
        after: m.after,
      })),
    })),
  };
  return shortHash(JSON.stringify(body));
}

/**
 * The log of a duel as plain JSON text, for the developer page's export button.
 * @param {DuelLog} log the log to export
 * @returns {string} the log as JSON
 */
export function logToJson(log) {
  return JSON.stringify(log, null, 2);
}

/**
 * A view of a duel in progress, shaped like a log: the two playings with the moves played so far.
 * The screens that show a duel in progress read this, so the live arena and the replay show the
 * same things in the same places.
 * @param {ReturnType<typeof createDuel>} duel the duel
 * @returns {{versionA: string, versionB: string, orders: Array<object>, playings: Array<object>}} the view
 */
export function duelView(duel) {
  const playings = [0, 1].map((index) => {
    const own = duel.moves.filter((m) => m.playing === index);
    const seatA = index % 2 === 0 ? 0 : 1;
    const totals = totalsOf(own);
    return {
      index,
      seatA,
      moves: own,
      scoreA: totals.scoreA,
      scoreB: totals.scoreB,
    };
  });
  const { scoreA, scoreB } = totalsOf(duel.moves);
  const view = {
    seed: duel.seed,
    versionA: duel.versionA.id,
    versionB: duel.versionB.id,
    orders: duel.orders,
    playings,
    scoreA,
    scoreB,
  };
  view.logHash = hashLog(view);
  return view;
}
