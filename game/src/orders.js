// The order book. A duel is one sequence of 30 delivery orders, generated from the seed alone, so
// the same seed always hands out the same orders to every bot, in the same order.
import { mulberry32, deriveSeed } from './rng.js';
import { CEILING_MAX, CEILING_MIN, ORDER_COUNT, SIZE_MAX, SIZE_MIN, costOf } from './rules.js';

/**
 * The 30 delivery orders of a duel, generated from its seed.
 *
 * Each order needs 1 to 5 capacity units and pays at most 8 to 28 points. The price ceiling is
 * drawn so that it is always at least a few points above the order's cost: a ceiling at or below
 * the cost would make the order unwinnable, and only a handful of such orders are wanted (an
 * order with no valid bid goes to nobody, which is a rule the arena has to show).
 * @param {number} seed the duel's seed
 * @returns {Array<{index: number, size: number, ceiling: number, cost: number}>} the orders
 */
export function generateOrders(seed) {
  const random = mulberry32(deriveSeed(seed, 'orders'));
  const orders = [];
  for (let index = 0; index < ORDER_COUNT; index++) {
    const size = SIZE_MIN + Math.floor(random() * (SIZE_MAX - SIZE_MIN + 1));
    const cost = costOf(size);
    // The ceiling sits between cost + 1 and CEILING_MAX. Every twelfth order is a tight one:
    // its ceiling is only two points above the cost, so bids must be close to the floor.
    const spread = CEILING_MAX - cost;
    let ceiling = cost + 1 + Math.floor(random() * spread);
    if (index % 12 === 5) {
      ceiling = Math.min(CEILING_MAX, cost + 2);
    }
    ceiling = Math.max(CEILING_MIN, Math.min(CEILING_MAX, ceiling));
    orders.push({ index, size, ceiling, cost });
  }
  return orders;
}

/**
 * The orders a duel plays, as the short list the order panel shows.
 * @param {Array<{index: number, size: number, ceiling: number, cost: number}>} orders the orders
 * @returns {Array<{index: number, size: number, ceiling: number, cost: number}>} the same orders
 */
export function summarizeOrders(orders) {
  return orders.map((o) => ({ index: o.index, size: o.size, ceiling: o.ceiling, cost: o.cost }));
}
