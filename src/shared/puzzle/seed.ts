import type { FlakeSpec } from './types.ts';

/**
 * The unranked tutorial seed: three rings, the middle one under frost.
 *   ring 1: branch  (the air turned humid)
 *   ring 2: frost   (given away by the cap after it: humid)
 *   ring 3: cap     (humid air turned dry)
 */
export const SEED: FlakeSpec = {
  n: 3,
  seq: [1, 1, 0],
  bands: [{ from: 1, to: 1, showCount: false }],
  clues: [],
};
