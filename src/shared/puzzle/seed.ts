import type { FlakeSpec } from './types.ts';

/**
 * The unranked practice flake: six rings, three of them under frost. Each
 * hidden ring is settled by one of the three ideas every daily flake uses:
 *   ring 1: plate   (dry air, clear)
 *   ring 2: frost   (dry: band A hides 1 humid ring, and ring 3 is it)
 *   ring 3: frost   (humid: dry here would make 3 dry rings in a row)
 *   ring 4: frost   (dry: given away by the plate after it, which starts dry)
 *   ring 5: plate   (dry air stayed dry, clear)
 *   ring 6: branch  (dry air turned humid, clear)
 */
export const SEED: FlakeSpec = {
  n: 6,
  seq: [0, 0, 1, 0, 0, 1],
  bands: [{ from: 1, to: 3, showCount: true }],
  clues: [{ kind: 'longestDry', value: 2 }],
};

/** Ring given away by the ring after the frost (0-based). */
export const SEED_LEAK_RING = 3;
/** Ring settled by the weather note (0-based). */
export const SEED_NOTE_RING = 2;
/** Ring settled by the band count (0-based). */
export const SEED_COUNT_RING = 1;
