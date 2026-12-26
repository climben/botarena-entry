// Tournaments: the round-robin leaderboard and the version comparison. Both run real duels
// through the same engine the arena uses, so every number on those screens is a result, never a
// number typed in by hand.
import { ALL_VERSIONS, versionById } from './bots.js';
import { playDuel } from './engine.js';

/** How many seeds the leaderboard runs every pair over. */
export const LEADERBOARD_SEEDS = [1, 2, 3, 4];

/**
 * One row of the leaderboard.
 * @typedef {Object} LeaderRow
 * @property {string} versionId the version's id
 * @property {string} name the version's name, like 'Taktik v2'
 * @property {string} family the family it belongs to
 * @property {number} wins the duels it won
 * @property {number} draws the duels it drew
 * @property {number} losses the duels it lost
 * @property {number} points the league points: 3 for a win, 1 for a draw
 * @property {number} averageScore the average points it scored over every duel it played
 * @property {number} averageMargin the average points it won or lost by
 */

/**
 * Plays every pair of bots, in both seat orders, over every seed, and builds the leaderboard.
 *
 * Every pair meets twice per seed, once with each bot in seat A, so a bot cannot win on the
 * seat priority alone.
 * @param {{seeds?: number[], versions?: Array<object>}} options the seeds and the bots to run
 * @returns {{rows: LeaderRow[], duels: number}} the standings and how many duels were played
 */
export function runLeaderboard({ seeds = LEADERBOARD_SEEDS, versions = ALL_VERSIONS } = {}) {
  const stats = new Map();
  for (const version of versions) {
    stats.set(version.id, {
      versionId: version.id,
      name: version.label,
      family: version.familyName,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      scoreTotal: 0,
      games: 0,
      marginTotal: 0,
    });
  }
  let duels = 0;
  for (let i = 0; i < versions.length; i++) {
    for (let j = i + 1; j < versions.length; j++) {
      const a = versions[i];
      const b = versions[j];
      for (const seed of seeds) {
        // Both seat orders: the first with A in seat 0, the second with A in seat 1.
        for (const swap of [false, true]) {
          const first = swap ? b : a;
          const second = swap ? a : b;
          const log = playDuel({ seed, versionA: first, versionB: second });
          duels += 1;
          const scoreA = log.scoreA;
          const scoreB = log.scoreB;
          const rowA = stats.get(first.id);
          const rowB = stats.get(second.id);
          rowA.games += 1;
          rowB.games += 1;
          rowA.scoreTotal += scoreA;
          rowB.scoreTotal += scoreB;
          rowA.marginTotal += scoreA - scoreB;
          rowB.marginTotal += scoreB - scoreA;
          if (scoreA > scoreB) {
            rowA.wins += 1;
            rowA.points += 3;
            rowB.losses += 1;
          } else if (scoreB > scoreA) {
            rowB.wins += 1;
            rowB.points += 3;
            rowA.losses += 1;
          } else {
            rowA.draws += 1;
            rowB.draws += 1;
            rowA.points += 1;
            rowB.points += 1;
          }
        }
      }
    }
  }
  const rows = [...stats.values()].map((row) => ({
    versionId: row.versionId,
    name: row.name,
    family: row.family,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    points: row.points,
    averageScore: row.games === 0 ? 0 : row.scoreTotal / row.games,
    averageMargin: row.games === 0 ? 0 : row.marginTotal / row.games,
  }));
  // League points first, then the average score, then the name, so the order never depends on
  // the order the bots happened to be listed in.
  rows.sort((x, y) => y.points - x.points || y.averageScore - x.averageScore || (x.name < y.name ? -1 : 1));
  return { rows, duels };
}

/**
 * The result of comparing two versions of one bot against the same opponents on the same seeds.
 * @typedef {Object} VersionComparison
 * @property {string} familyId the family that was compared
 * @property {string} versionX the id of the first version
 * @property {string} versionY the id of the second version
 * @property {Array<{opponentId: string, opponentName: string, x: {wins: number, draws: number, losses: number, score: number}, y: {wins: number, draws: number, losses: number, score: number}, delta: number}>} opponents the rows, one per opponent
 * @property {number} deltaX the total points version X scored over all the duels
 * @property {number} deltaY the total points version Y scored over all the duels
 * @property {number} delta the difference, X minus Y
 * @property {Array<object>} changedOrders the orders where the result changed between the versions
 * @property {number} duels how many duels were played
 */

/**
 * Runs two versions of a bot against the same three opponents on the same seeds, and lists the
 * orders where the result changed between the two versions.
 *
 * The two versions meet the same opponent in the same seat on the same seed, so the only thing
 * that differs between the two runs is the version under test.
 * @param {{familyId: string, versionXId: string, versionYId: string, opponents: Array<object>, seeds: number[]}} options what to compare
 * @returns {VersionComparison} the comparison
 */
export function compareVersions({ familyId, versionXId, versionYId, opponents, seeds }) {
  const x = versionById(versionXId);
  const y = versionById(versionYId);
  const rows = [];
  const changedOrders = [];
  let duels = 0;
  let totalX = 0;
  let totalY = 0;

  for (const opponent of opponents) {
    const row = {
      opponentId: opponent.id,
      opponentName: opponent.label,
      x: { wins: 0, draws: 0, losses: 0, score: 0 },
      y: { wins: 0, draws: 0, losses: 0, score: 0 },
      delta: 0,
    };
    for (const seed of seeds) {
      for (const swap of [false, true]) {
        // The version under test always sits in seat A here, so both versions see the same
        // seat, the same orders and the same opponent's behaviour.
        const logX = playDuel({ seed, versionA: x, versionB: opponent });
        const logY = playDuel({ seed, versionA: y, versionB: opponent });
        duels += 2;
        totalX += logX.scoreA;
        totalY += logY.scoreA;
        row.x.score += logX.scoreA;
        row.y.score += logY.scoreA;
        const outcomeX = logX.scoreA > logX.scoreB ? 'win' : logX.scoreA < logX.scoreB ? 'loss' : 'draw';
        const outcomeY = logY.scoreA > logY.scoreB ? 'win' : logY.scoreA < logY.scoreB ? 'loss' : 'draw';
        row.x[outcomeX === 'draw' ? 'draws' : outcomeX === 'win' ? 'wins' : 'losses'] += 1;
        row.y[outcomeY === 'draw' ? 'draws' : outcomeY === 'win' ? 'wins' : 'losses'] += 1;
        // The orders where the result changed, taken from the first playing of each duel: the
        // same seat, the same orders, so every difference is the version's doing.
        const movesX = logX.playings[0].moves;
        const movesY = logY.playings[0].moves;
        for (let i = 0; i < movesX.length; i++) {
          const mx = movesX[i];
          const my = movesY[i];
          const bidX = mx.bids.find((b) => b.side === 'A');
          const bidY = my.bids.find((b) => b.side === 'A');
          const wonX = mx.winnerSeat === mx.seatA;
          const wonY = my.winnerSeat === my.seatA;
          if (bidX.bid === bidY.bid && wonX === wonY) continue;
          changedOrders.push({
            seed,
            opponent: opponent.label,
            orderIndex: mx.orderIndex,
            order: mx.order,
            bidX: bidX.bid,
            bidY: bidY.bid,
            wonX,
            wonY,
            pointsX: mx.points,
            pointsY: my.points,
          });
        }
      }
    }
    row.delta = row.y.score - row.x.score;
    rows.push(row);
  }

  return {
    familyId,
    versionX: versionXId,
    versionY: versionYId,
    opponents: rows,
    deltaX: totalX,
    deltaY: totalY,
    delta: totalY - totalX,
    changedOrders,
    duels,
  };
}
