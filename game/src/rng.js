// Deterministic randomness. Every value the arena draws comes from a seeded stream, so the same
// seed and the same bots always produce the same duel log. Math.random is never used anywhere in
// the game: it would break the promise that a replay reproduces a duel exactly.

/**
 * A seeded 32-bit PRNG (mulberry32). The same seed gives the same sequence of numbers on every
 * machine and in every browser: no platform entropy, no time, nothing but the seed.
 * @param {number} seed a whole number; only its low 32 bits matter
 * @returns {() => number} a function giving the next float in [0, 1)
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * FNV-1a over a string: a small, stable hash. It is used to derive independent seeds from one
 * base seed and to fingerprint a duel log.
 * @param {string} text the text to hash
 * @returns {number} the 32-bit hash as an unsigned whole number
 */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A derived seed: a base seed mixed with a label, so each stream (the orders, a bot's randomness)
 * is independent of the others and of the order in which they are drawn.
 * @param {number} base the base seed
 * @param {string} label what the stream is for
 * @returns {number} a whole number to seed a PRNG with
 */
export function deriveSeed(base, label) {
  return fnv1a(`${base >>> 0}:${label}`);
}

/**
 * A short hex fingerprint of a string (eight lowercase hex characters), for showing that two
 * duels produced exactly the same log.
 * @param {string} text the text to fingerprint
 * @returns {string} eight hex characters
 */
export function shortHash(text) {
  return fnv1a(text).toString(16).padStart(8, '0');
}
