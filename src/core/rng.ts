/**
 * Seeded random number generator (mulberry32).
 *
 * All game randomness goes through this so that a given seed always produces
 * the same battles. Never use Math.random() in game
 * logic.
 */
export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Internal state. Store it in the game state to resume the same sequence later. */
  readonly state: number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;

  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    get state() {
      return a;
    },
  };
}

/** A fresh seed for starting a new game. The only place Math.random() is allowed. */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

/**
 * Hashes some whole numbers into one seed, so a roll can be made from what
 * it's about (the game's seed, the turn, a city) rather than from a running
 * sequence: the same inputs always give the same roll, whatever happened
 * before. Used for events (systems/events.ts).
 */
export function mix(...values: number[]): number {
  let h = 0x9e3779b9;
  for (const value of values) {
    h = Math.imul(h ^ (value >>> 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
