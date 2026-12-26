// The duel's rules, in one place. Every number the brief fixes lives here, and every bid is
// checked against these numbers, so the screen can always show why a bid was legal or not.
//
// The rules, word for word from the brief:
//   - a duel has exactly 30 delivery orders, each of 1 to 5 capacity units, paying at most 8 to 28 points;
//   - each bot starts each playing with 24 capacity units;
//   - a bid is valid only when it is above the bot's cost (3 points a unit), not above the price
//     ceiling, and the bot has enough capacity left;
//   - the lowest valid bid wins the order; on equal bids a fixed seat priority decides;
//   - the winner spends the capacity and earns its own bid minus its cost;
//   - an order on which no valid bid is made goes to nobody;
//   - the same orders are played twice with the seats swapped, and the higher total score wins.

/** How many delivery orders a duel has. */
export const ORDER_COUNT = 30;
/** How many capacity units a bot starts each playing with. */
export const CAPACITY_START = 24;
/** What one capacity unit costs, in points. */
export const COST_PER_UNIT = 3;
/** The smallest order, in capacity units. */
export const SIZE_MIN = 1;
/** The largest order, in capacity units. */
export const SIZE_MAX = 5;
/** The lowest price ceiling an order may have. */
export const CEILING_MIN = 8;
/** The highest price ceiling an order may have. */
export const CEILING_MAX = 28;
/** How many times the same order sequence is played, the seats swapped each time. */
export const PLAYINGS = 2;
/** The seat that wins when two bots bid the same price. Fixed, and shown in the UI. */
export const TIE_PRIORITY_SEAT = 0;

/**
 * What an order of `size` capacity units costs a bot.
 * @param {number} size the order's size in capacity units
 * @returns {number} the cost in points
 */
export function costOf(size) {
  return size * COST_PER_UNIT;
}

/**
 * The cheapest price at which a bot can win an order: one point above the cost.
 * @param {number} cost the order's cost
 * @returns {number} the cheapest legal bid
 */
export function cheapestBid(cost) {
  return cost + 1;
}

/**
 * Whether a bid is legal, and why not when it is not. The reason is shown in the move log, so a
 * developer can see exactly which rule a bid broke.
 * @param {number|null} bid the bid, or null when the bot passed
 * @param {{size: number, ceiling: number, cost: number}} order the order on offer
 * @param {number} capacityLeft the bot's remaining capacity
 * @param {string|null} error a message when the bot itself failed, null otherwise
 * @returns {{valid: boolean, reason: string}} the verdict and the reason for it
 */
export function checkBid(bid, order, capacityLeft, error = null) {
  if (error !== null) {
    return { valid: false, reason: `the bot failed (${error}), so it passes` };
  }
  if (bid === null || bid === undefined) {
    return { valid: false, reason: 'the bot passed' };
  }
  if (!Number.isInteger(bid)) {
    return { valid: false, reason: `a bid must be a whole number, not ${bid}` };
  }
  if (capacityLeft < order.size) {
    return {
      valid: false,
      reason: `only ${capacityLeft} capacity left, and the order needs ${order.size}`,
    };
  }
  if (bid <= order.cost) {
    return { valid: false, reason: `the bid ${bid} is not above the cost ${order.cost}` };
  }
  if (bid > order.ceiling) {
    return { valid: false, reason: `the bid ${bid} is above the ceiling ${order.ceiling}` };
  }
  return {
    valid: true,
    reason: `the bid ${bid} is above the cost ${order.cost}, at most the ceiling ${order.ceiling}, and ${capacityLeft} capacity covers ${order.size}`,
  };
}

/**
 * Who wins an order from the two bids, and why. The lowest valid bid wins; on equal bids the
 * fixed seat priority decides; an order with no valid bid goes to nobody.
 * @param {Array<{seat: number, bid: number|null, valid: boolean}>} bids the two seats' bids
 * @returns {{winnerSeat: number|null, reason: string}} the winning seat (null when nobody won) and the reason
 */
export function resolveOrder(bids) {
  const valid = bids.filter((b) => b.valid);
  if (valid.length === 0) {
    return { winnerSeat: null, reason: 'no valid bid, so the order goes to nobody' };
  }
  const best = Math.min(...valid.map((b) => b.bid));
  const tied = valid.filter((b) => b.bid === best);
  if (tied.length > 1) {
    // Equal bids go to the fixed seat priority: the seat it names wins, whichever bot sits
    // there. The rule never depends on which bot bid first or on the order the bids came in.
    const winner = tied.find((b) => b.seat === TIE_PRIORITY_SEAT) ?? tied.reduce((a, b) => (b.seat < a.seat ? b : a));
    return {
      winnerSeat: winner.seat,
      reason: `both bids are ${best}, so the seat priority decides: seat ${winner.seat} wins`,
    };
  }
  // The lowest valid bid wins, so the winner is the seat that made it.
  const winner = valid.find((b) => b.bid === best);
  return {
    winnerSeat: winner.seat,
    reason: `the lowest valid bid, ${best}, wins`,
  };
}
