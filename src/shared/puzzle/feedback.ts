/**
 * Feedback after a try. In a binary puzzle, naming a wrong position gives the
 * answer away, so feedback is aggregated: per rime band, plus the number of
 * clear rings misread. It never says WHICH ring is wrong.
 */

import { popcount, toMask, type Air } from './model.ts';
import { bandMask, hiddenMaskOf } from './rules.ts';
import type { FlakeSpec } from './types.ts';

export type BandFeedback = { from: number; to: number; wrong: number };

export type TryFeedback = {
  twin: boolean;
  ringsRight: number;
  clearMisreads: number;
  bands: BandFeedback[];
};

export const isValidAttempt = (
  attempt: readonly unknown[],
  n: number
): attempt is Air[] =>
  attempt.length === n && attempt.every((air) => air === 0 || air === 1);

export const feedbackFor = (
  spec: FlakeSpec,
  attempt: readonly Air[]
): TryFeedback => {
  if (attempt.length !== spec.n) {
    throw new Error(`Attempt has ${attempt.length} rings, expected ${spec.n}`);
  }
  const answer = toMask(spec.seq);
  const diff = answer ^ toMask(attempt);
  const hidden = hiddenMaskOf(spec.bands);
  const wrong = popcount(diff);
  return {
    twin: diff === 0,
    ringsRight: spec.n - wrong,
    clearMisreads: popcount(diff & ~hidden & ((1 << spec.n) - 1)),
    bands: spec.bands.map((band) => ({
      from: band.from,
      to: band.to,
      wrong: popcount(diff & bandMask(band)),
    })),
  };
};
