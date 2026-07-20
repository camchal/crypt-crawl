/** Shared, injectable randomness primitives for the domain layer. */

export type Rng = () => number;

export const defaultRng: Rng = Math.random;

/**
 * Deterministic PRNG (mulberry32) from a 32-bit seed. Same seed -> same sequence,
 * which makes dungeon generation reproducible and unit-testable.
 */
export const makeSeededRng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const pick = <T>(items: readonly T[], rng: Rng = defaultRng): T =>
  items[Math.floor(rng() * items.length)];

export const shuffle = <T>(items: readonly T[], rng: Rng = defaultRng): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
