// BotArena rule check - a runnable proof that the duel follows the sponsor's rules.
// Run it with: node rules-check.mjs   (Node 22+, no dependencies, no network).
import { createDuel, playDuel, hashLog } from './game/src/engine.js';
import {
  ORDER_COUNT, CAPACITY_START, COST_PER_UNIT, SIZE_MIN, SIZE_MAX,
  CEILING_MIN, CEILING_MAX, PLAYINGS, costOf, checkBid, resolveOrder,
} from './game/src/rules.js';
import { ALL_VERSIONS } from './game/src/bots.js';

const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

// --- the constants the brief fixes ---
ok(ORDER_COUNT === 30, 'the brief says 30 delivery orders');
ok(CAPACITY_START === 24, 'the brief says 24 capacity units per bot');
ok(COST_PER_UNIT === 3, 'the brief says 3 points per capacity unit');
ok(SIZE_MIN === 1 && SIZE_MAX === 5, 'the brief says 1 to 5 capacity units per order');
ok(CEILING_MIN === 8 && CEILING_MAX === 28, 'the brief says at most 8 to 28 points per order');
ok(PLAYINGS === 2, 'the brief says the sequence is played twice with the seats swapped');

// --- the order book ---
for (const seed of [1, 2, 7, 99, 1234]) {
  const duel = createDuel({ seed, versionA: ALL_VERSIONS[0], versionB: ALL_VERSIONS[1] });
  ok(duel.orders.length === ORDER_COUNT, 'seed ' + seed + ': expected ' + ORDER_COUNT + ' orders, got ' + duel.orders.length);
  for (const o of duel.orders) {
    ok(o.size >= SIZE_MIN && o.size <= SIZE_MAX, 'seed ' + seed + ': order size out of range: ' + o.size);
    ok(o.ceiling >= CEILING_MIN && o.ceiling <= CEILING_MAX, 'seed ' + seed + ': ceiling out of range: ' + o.ceiling);
    ok(o.cost === costOf(o.size), 'seed ' + seed + ': the cost must be 3 points per unit');
  }
}

// --- what makes a bid valid ---
const order = { index: 0, size: 3, ceiling: 20, cost: 9 };
ok(checkBid(9, order, 24).valid === false, 'a bid equal to the cost is not valid');
ok(checkBid(8, order, 24).valid === false, 'a bid below the cost is not valid');
ok(checkBid(10, order, 24).valid === true, 'a bid above the cost is valid');
ok(checkBid(21, order, 24).valid === false, 'a bid above the price ceiling is not valid');
ok(checkBid(20, order, 24).valid === true, 'a bid at the price ceiling is valid');
ok(checkBid(10, order, 2).valid === false, 'a bid that needs more capacity than is left is not valid');
ok(checkBid(null, order, 24).valid === false, 'a pass is not a valid bid');

// --- who wins an order ---
let r = resolveOrder([{ seat: 0, bid: 12, valid: true }, { seat: 1, bid: 9, valid: true }]);
ok(r.winnerSeat === 1, 'the lowest valid bid wins the order');
r = resolveOrder([{ seat: 0, bid: 9, valid: true }, { seat: 1, bid: 12, valid: true }]);
ok(r.winnerSeat === 0, 'the lowest valid bid wins the order');
r = resolveOrder([{ seat: 0, bid: 11, valid: true }, { seat: 1, bid: 11, valid: true }]);
ok(r.winnerSeat === 0, 'equal bids go to the fixed seat priority');
r = resolveOrder([{ seat: 0, bid: 11, valid: false }, { seat: 1, bid: 11, valid: true }]);
ok(r.winnerSeat === 1, 'an invalid bid cannot win an order');

// --- a real duel ---
const A = ALL_VERSIONS.find((v) => v.id === 'taktik@v2') ?? ALL_VERSIONS[0];
const B = ALL_VERSIONS.find((v) => v.id === 'sprint@v1') ?? ALL_VERSIONS[1];
const log = playDuel({ seed: 1, versionA: A, versionB: B });

ok(log.playings.length === PLAYINGS, 'a duel plays the sequence twice');
ok(log.playings[0].seatA !== log.playings[1].seatA, 'the seats are swapped between the two playings');

const perBot = { A: 0, B: 0 };
for (const playing of log.playings) {
  ok(playing.moves.length === ORDER_COUNT, 'each playing covers all ' + ORDER_COUNT + ' orders');
  for (const m of playing.moves) {
    if (m.winnerSeat === null || m.winnerSeat === undefined) continue;
    const win = m.bids.find((b) => b.seat === m.winnerSeat);
    ok(Boolean(win) && win.valid, 'the winner of an order must hold a valid bid');
    if (!win) continue;
    ok(m.points === win.bid - m.order.cost, 'the winner earns its bid minus the cost');
    const others = m.bids.filter((b) => b.seat !== m.winnerSeat && b.valid);
    if (others.length) {
      ok(win.bid <= Math.min(...others.map((b) => b.bid)), 'the winner holds the lowest valid bid');
    }
    // the points go to the bot, not to the seat it sat in
    const side = m.winnerSeat === playing.seatA ? 'A' : 'B';
    perBot[side] += m.points;
  }
}
ok(perBot.A === log.scoreA && perBot.B === log.scoreB,
  'the totals are the bots\' points across both playings (got ' + perBot.A + '/' + perBot.B
  + ', reported ' + log.scoreA + '/' + log.scoreB + ')');
ok(log.scoreA !== log.scoreB, 'a duel must be able to end decisively, not always a draw');
ok((log.scoreA > log.scoreB ? 'A' : 'B') === log.winner, 'the higher total wins the duel');

// --- determinism ---
const h1 = hashLog(playDuel({ seed: 1, versionA: A, versionB: B }));
const h2 = hashLog(playDuel({ seed: 1, versionA: A, versionB: B }));
ok(h1 === h2, 'the same seed and the same bots give the same duel log');
ok(hashLog(playDuel({ seed: 2, versionA: A, versionB: B })) !== h1, 'a different seed gives a different duel log');

let draws = 0;
let decisive = 0;
for (let s = 1; s <= 24; s++) {
  const l = playDuel({ seed: s, versionA: A, versionB: B });
  if (l.scoreA === l.scoreB) draws++;
  else decisive++;
}
ok(decisive > 0, 'duels must be able to end decisively');
console.log('sample of 24 duels: ' + decisive + ' decisive, ' + draws + ' drawn');

console.log(fails.length === 0 ? 'ALL RULE CHECKS PASSED' : 'FAILURES:\n - ' + fails.join('\n - '));
console.log('seed 1: ' + log.versionA + ' vs ' + log.versionB + ' -> ' + log.scoreA + ' to ' + log.scoreB
  + ', winner ' + log.winner + ', log hash ' + log.logHash);
process.exit(fails.length === 0 ? 0 : 1);
