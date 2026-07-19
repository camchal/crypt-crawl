/** Shared, injectable randomness primitives for the domain layer. */

export type Rng = () => number;

export const defaultRng: Rng = Math.random;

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
