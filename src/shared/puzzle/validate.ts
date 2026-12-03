/**
 * Acceptance checks for a daily flake (V1–V6 of the content spec).
 *
 *   V1 well-formed     ring count, humid/dry balance, run caps, band layout
 *   V2 uniqueness      exactly one sequence fits what the player sees, and it is the answer
 *   V3 necessity       every weather-log line and every shown band count is needed
 *   V4 no guessing     ignoring the day's featured clue leaves enough candidates
 *   V5 solvable        the tiered solver reaches the answer within the weekday's tier cap
 *   V6 difficulty      a score used to pick the best candidate for each weekday
 */

import { MAX_RINGS, MIN_RINGS, longestRun, popcount, toMask } from './model.ts';
import { constraintsOf, publicOf, solutions } from './rules.ts';
import { solve, type SolveResult, type Tier } from './solver.ts';
import type { FlakeSpec, PublicFlake, Weekday } from './types.ts';

/** Deepest reasoning tier allowed per weekday (0 = Sunday). */
export const TIER_CAP: Readonly<Record<Weekday, Tier>> = {
  0: 3,
  1: 2,
  2: 3,
  3: 3,
  4: 3,
  5: 3,
  6: 4,
};

/** Candidates left when the featured clue is ignored (V4). */
const GUESS_FLOOR: Readonly<Record<Weekday, number>> = {
  0: 2,
  1: 2,
  2: 2,
  3: 3,
  4: 3,
  5: 3,
  6: 3,
};

const STEP_WEIGHT: Readonly<Record<Tier, number>> = { 1: 1, 2: 2, 3: 3, 4: 5 };

export const MAX_HUMID_SPELL = 3;

export type Validation = {
  ok: boolean;
  failures: string[];
  solve: SolveResult;
  difficulty: number;
  /** Hidden rings that no leak reveals. */
  unknownRings: number;
  /** Index of the clue whose removal leaves the most candidates, if any. */
  featuredClue: number | null;
};

const countSolutions = (flake: PublicFlake, limit: number): number =>
  solutions(constraintsOf(flake), limit).length;

/**
 * Difficulty = weighted reasoning moves + chain length + unknown rings.
 * A "move" is one insight (one leak, or one band/clue/split used in a round),
 * however many rings it settles at once.
 */
export const difficultyOf = (
  result: SolveResult,
  unknownRings: number
): number => {
  const moves = new Map<string, Tier>();
  for (const step of result.steps) {
    const r = step.reason;
    const id =
      r.kind === 'leak'
        ? `leak:${r.from}`
        : r.kind === 'band'
          ? `band:${r.band}:${step.round}`
          : r.kind === 'clue'
            ? `clue:${r.clue}:${step.round}`
            : `split:${step.round}`;
    moves.set(id, step.tier);
  }
  let weight = 0;
  for (const tier of moves.values()) weight += STEP_WEIGHT[tier];
  return weight + 2 * Math.max(0, result.rounds - 1) + 0.5 * unknownRings;
};

const minBandLength = (weekday: Weekday): number =>
  weekday === 1 || weekday === 2 ? 2 : 3;

export const validateFlake = (
  spec: FlakeSpec,
  weekday: Weekday
): Validation => {
  const failures: string[] = [];
  const { n, seq, bands } = spec;
  const mask = toMask(seq);

  // V1: well-formed
  if (n < MIN_RINGS || n > MAX_RINGS) {
    failures.push(`V1: ${n} rings (allowed ${MIN_RINGS}–${MAX_RINGS})`);
  }
  if (seq.length !== n) failures.push('V1: sequence length does not match n');
  const humid = popcount(mask);
  if (humid < 2 || n - humid < 2)
    failures.push('V1: needs at least 2 humid and 2 dry rings');
  if (longestRun(mask, n, 1) > MAX_HUMID_SPELL) {
    failures.push(`V1: a humid spell is longer than ${MAX_HUMID_SPELL}`);
  }
  if (bands.length === 0) failures.push('V1: no rime band');
  let hidden = 0;
  bands.forEach((band, b) => {
    const length = band.to - band.from + 1;
    hidden += length;
    if (band.from < 1) failures.push(`V1: band ${b} covers the first ring`);
    if (band.to > n - 2)
      failures.push(`V1: band ${b} covers the tip (no leak)`);
    if (length < minBandLength(weekday))
      failures.push(`V1: band ${b} is too short`);
    const next = bands[b + 1];
    if (next && next.from < band.to + 2) {
      failures.push(
        `V1: bands ${b} and ${b + 1} are not separated by a clear ring`
      );
    }
  });
  const unknownRings = hidden - bands.length;
  if (unknownRings > Math.floor(n / 2)) {
    failures.push(`V1: ${unknownRings} unknown rings is too many for ${n}`);
  }

  const flake = publicOf(spec);

  // V2: uniqueness
  const found = solutions(constraintsOf(flake), 2);
  if (found.length !== 1 || found[0] !== mask) {
    failures.push(`V2: ${found.length} sequences fit (need exactly 1)`);
  }

  // V3: necessity
  flake.clues.forEach((_, k) => {
    const without = { ...flake, clues: flake.clues.filter((__, j) => j !== k) };
    if (countSolutions(without, 2) < 2)
      failures.push(`V3: clue ${k} is not needed`);
  });
  flake.bands.forEach((band, b) => {
    if (band.count === null) return;
    const without = {
      ...flake,
      bands: flake.bands.map((other, j) =>
        j === b ? { ...other, count: null } : other
      ),
    };
    if (countSolutions(without, 2) < 2)
      failures.push(`V3: band ${b} count is not needed`);
  });

  // V4: no guessing advantage
  let featuredClue: number | null = null;
  if (flake.clues.length > 0) {
    let best = -1;
    flake.clues.forEach((_, k) => {
      const without = {
        ...flake,
        clues: flake.clues.filter((__, j) => j !== k),
      };
      const left = countSolutions(without, 16);
      if (left > best) {
        best = left;
        featuredClue = k;
      }
    });
    if (best < GUESS_FLOOR[weekday]) {
      failures.push(
        `V4: ignoring the featured clue leaves only ${best} candidates`
      );
    }
  }

  // V5: solvable by reasoning within the weekday's cap
  const result = solve(flake, { maxCaseSplits: 1 });
  if (!result.solved) failures.push('V5: not solvable by reasoning alone');
  if (result.tierMax > TIER_CAP[weekday]) {
    failures.push(
      `V5: needs tier ${result.tierMax}, cap is ${TIER_CAP[weekday]}`
    );
  }

  return {
    ok: failures.length === 0,
    failures,
    solve: result,
    difficulty: difficultyOf(result, unknownRings),
    unknownRings,
    featuredClue,
  };
};
