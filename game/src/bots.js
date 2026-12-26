// The built-in bots, and the interface they are written against.
//
// A bot is a plain function. It is handed the visible state of the order on offer and returns one
// whole-number bid, or null to pass. It never sees the other bot's bid: the bids are sealed.
//
//   /** @typedef {Object} BotView
//    *  @property {number} orderIndex   the order's number, 0-based
//    *  @property {number} orderCount   how many orders the duel has (30)
//    *  @property {number} ordersLeft   how many orders come after this one
//    *  @property {number} size         capacity units the order needs (1 to 5)
//    *  @property {number} ceiling      the price ceiling: the most that may be paid
//    *  @property {number} cost         what the order costs (3 points a unit)
//    *  @property {number} capacityLeft the bot's own remaining capacity units
//    *  @property {number} score        the bot's own running score
//    */
//   /** @typedef {(view: BotView, ctx: BotContext) => number|null} BotStrategy
//    *  @typedef {Object} BotContext
//    *  @property {() => number} random a seeded stream, for bots that want noise
//    */

// A version is one concrete strategy. Two versions of the same family are what the version
// comparison screen runs against each other.

/**
 * The bid every family shares: the cheapest legal price, one point above the cost. A bot that
 * cannot afford the order passes.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the floor bid, or null when the order does not fit
 */
function floorBid(view) {
  if (view.capacityLeft < view.size) return null;
  return view.cost + 1;
}

/**
 * Sprint, version 1: "Sprint" bids the floor on every order it can afford, to win volume.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the floor bid, or null
 */
function sprintV1(view) {
  return floorBid(view);
}

/**
 * Sprint, version 2: as version 1, but big orders are left to the other bot: a run of small
 * orders fits more work into the same 24 units.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the floor bid, or null
 */
function sprintV2(view) {
  if (view.size > 3) return null;
  return floorBid(view);
}

/**
 * Marge, version 1: "Marge" bids the ceiling, the most it may pay, to earn margin.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the ceiling, or null
 */
function margeV1(view) {
  if (view.capacityLeft < view.size) return null;
  return view.ceiling;
}

/**
 * Marge, version 2: it only pays the ceiling when the order carries a real margin, and it keeps
 * a unit back for a smaller order later.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the bid, or null
 */
function margeV2(view) {
  if (view.capacityLeft - view.size < 1) return null;
  const margin = view.ceiling - view.cost;
  if (margin < 6) return view.cost + 2;
  return view.ceiling;
}

/**
 * Taktik, version 1: "Taktik" adapts to the capacity it has left and the orders still to come.
 * With plenty of capacity it pays for margin, with little it takes what it can get.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the bid, or null
 */
function taktikV1(view) {
  if (view.capacityLeft < view.size) return null;
  const perOrder = view.capacityLeft / Math.max(1, view.ordersLeft + 1);
  if (perOrder >= 2.2) return view.ceiling;
  if (perOrder >= 1.2) return view.cost + 3;
  return view.cost + 1;
}

/**
 * Taktik, version 2: as version 1, but it holds a reserve for the orders still to come, so it
 * passes an order it could afford when spending it would leave it short.
 * @param {import('./bots.js').BotView} view the visible state
 * @returns {number|null} the bid, or null
 */
function taktikV2(view) {
  if (view.capacityLeft < view.size) return null;
  const reserve = Math.min(5, view.ordersLeft);
  const free = view.capacityLeft - view.size - reserve;
  if (free < 0) return null;
  const perOrder = view.capacityLeft / Math.max(1, view.ordersLeft + 1);
  if (perOrder >= 2.2) return view.ceiling;
  if (perOrder >= 1.2) return view.cost + 3;
  return view.cost + 1;
}

/**
 * Zufall-fix, version 1: "Zufall-fix" bids a seeded pseudo-random price inside the legal range.
 * The stream is seeded from the duel's seed, so the noise is the same on every replay.
 * @param {import('./bots.js').BotView} view the visible state
 * @param {import('./bots.js').BotContext} ctx the seeded stream
 * @returns {number|null} the bid, or null
 */
function zufallV1(view, ctx) {
  if (view.capacityLeft < view.size) return null;
  const span = view.ceiling - view.cost;
  return view.cost + 1 + Math.floor(ctx.random() * span);
}

/**
 * Zufall-fix, version 2: the same noise inside a narrower band, so it never overpays.
 * @param {import('./bots.js').BotView} view the visible state
 * @param {import('./bots.js').BotContext} ctx the seeded stream
 * @returns {number|null} the bid, or null
 */
function zufallV2(view, ctx) {
  if (view.capacityLeft < view.size) return null;
  const span = Math.min(6, view.ceiling - view.cost);
  return view.cost + 1 + Math.floor(ctx.random() * span);
}

/**
 * The built-in bot families. Each family holds two versions, so the version comparison screen has
 * something to compare. Every strategy is deterministic: the ones that want noise take it from
 * the seeded stream the engine hands them.
 * @type {Array<{id: string, name: string, blurb: string, versions: Array<{id: string, label: string, note: string, strategy: import('./bots.js').BotStrategy}>}>}
 */
export const BOT_FAMILIES = [
  {
    id: 'sprint',
    name: 'Sprint',
    blurb: 'bids the floor on every order it can afford, to win volume',
    versions: [
      { id: 'sprint@v1', label: 'v1', note: 'takes every order it can afford at the floor price', strategy: sprintV1 },
      { id: 'sprint@v2', label: 'v2', note: 'leaves orders of more than three units to the other bot', strategy: sprintV2 },
    ],
  },
  {
    id: 'marge',
    name: 'Marge',
    blurb: 'bids the price ceiling, to earn margin',
    versions: [
      { id: 'marge@v1', label: 'v1', note: 'always pays the ceiling', strategy: margeV1 },
      { id: 'marge@v2', label: 'v2', note: 'pays the ceiling only on a wide margin, keeps a unit in hand', strategy: margeV2 },
    ],
  },
  {
    id: 'taktik',
    name: 'Taktik',
    blurb: 'adapts to the capacity left and the orders still to come',
    versions: [
      { id: 'taktik@v1', label: 'v1', note: 'margin when capacity is plentiful, the floor when it is thin', strategy: taktikV1 },
      { id: 'taktik@v2', label: 'v2', note: 'holds a reserve for the orders still to come', strategy: taktikV2 },
    ],
  },
  {
    id: 'zufall',
    name: 'Zufall-fix',
    blurb: 'bids a seeded pseudo-random price inside the legal range',
    versions: [
      { id: 'zufall@v1', label: 'v1', note: 'a random price anywhere under the ceiling', strategy: zufallV1 },
      { id: 'zufall@v2', label: 'v2', note: 'the same noise inside a narrow band under the ceiling', strategy: zufallV2 },
    ],
  },
];

/**
 * Every version of every family, flattened: the list the pickers and the leaderboard use.
 * @type {Array<{id: string, familyId: string, familyName: string, label: string, note: string, strategy: import('./bots.js').BotStrategy}>}
 */
export const ALL_VERSIONS = BOT_FAMILIES.flatMap((family) =>
  family.versions.map((version) => ({
    id: version.id,
    familyId: family.id,
    familyName: family.name,
    label: `${family.name} ${version.label}`,
    note: version.note,
    strategy: version.strategy,
  })),
);

/**
 * One version by its id.
 * @param {string} id the version's id, like 'taktik@v2'
 * @returns {{id: string, familyId: string, familyName: string, label: string, note: string, strategy: import('./bots.js').BotStrategy}|null} the version, or null when there is none
 */
export function versionById(id) {
  return ALL_VERSIONS.find((v) => v.id === id) ?? null;
}

/**
 * The two versions of one family, for the version comparison screen.
 * @param {string} familyId the family's id
 * @returns {Array<object>} the family's versions
 */
export function versionsOfFamily(familyId) {
  const family = BOT_FAMILIES.find((f) => f.id === familyId);
  return family ? family.versions : [];
}
