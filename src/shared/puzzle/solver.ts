/**
 * A human-like, tiered solver. It is used to prove that each daily flake can
 * be solved by reasoning alone (no guessing) and to estimate its difficulty.
 *
 * Tiers, from easiest to hardest:
 *   T1  leak       the visible ring right after a rime band reveals the band's last ring
 *   T2  band       one band's "❄ k humid" count forces some of its rings
 *   T3  clue       one weather-log line, together with the band counts, forces rings
 *   T4  case split assume one ring, propagate T2/T3, reach a contradiction
 */

import { GLYPH_AIRS, fullMask, type Air } from './model.ts';
import {
  bandHolds,
  clueHolds,
  constraintsOf,
  satisfies,
  spread,
  type Constraints,
} from './rules.ts';
import type { PublicFlake } from './types.ts';

export type Tier = 1 | 2 | 3 | 4;

export type StepReason =
  | { kind: 'leak'; from: number }
  | { kind: 'band'; band: number }
  | { kind: 'clue'; clue: number }
  | { kind: 'split'; assumed: Air };

export type SolveStep = {
  tier: Tier;
  ring: number;
  value: Air;
  reason: StepReason;
  round: number;
};

export type SolveResult = {
  solved: boolean;
  /** Final known values (the answer when solved). */
  mask: number;
  steps: SolveStep[];
  tierMax: 0 | Tier;
  caseSplits: number;
  /** Number of deduction rounds after reading (a proxy for chain depth). */
  rounds: number;
};

type State = { known: number; values: number };

type Deduction = { ring: number; value: Air; reason: StepReason; tier: Tier };

const isKnown = (s: State, i: number): boolean => ((s.known >> i) & 1) === 1;

const unknownIn = (s: State, from: number, to: number): number[] => {
  const out: number[] = [];
  for (let i = from; i <= to; i += 1) if (!isKnown(s, i)) out.push(i);
  return out;
};

/**
 * Enumerate the assignments of `positions` that `accept` allows.
 * Returns the rings forced to one value, or null on contradiction.
 */
const forcedBy = (
  s: State,
  positions: readonly number[],
  accept: (mask: number) => boolean
): Array<{ ring: number; value: Air }> | null => {
  let and = -1;
  let or = 0;
  let count = 0;
  const total = 1 << positions.length;
  for (let a = 0; a < total; a += 1) {
    const mask = s.values | spread(a, positions);
    if (accept(mask)) {
      count += 1;
      and &= mask;
      or |= mask;
    }
  }
  if (count === 0) return null;
  const forced: Array<{ ring: number; value: Air }> = [];
  for (const ring of positions) {
    if (((and >> ring) & 1) === 1) forced.push({ ring, value: 1 });
    else if (((or >> ring) & 1) === 0) forced.push({ ring, value: 0 });
  }
  return forced;
};

const allBandsHold = (c: Constraints, mask: number): boolean =>
  c.bands.every((band) => bandHolds(band, mask));

/** T2: each band count on its own. */
const deduceBands = (s: State, c: Constraints): Deduction[] | null => {
  const out: Deduction[] = [];
  for (let b = 0; b < c.bands.length; b += 1) {
    const band = c.bands[b];
    if (!band || band.count === null) continue;
    const positions = unknownIn(s, band.from, band.to);
    if (positions.length === 0) {
      if (!bandHolds(band, s.values)) return null;
      continue;
    }
    const forced = forcedBy(s, positions, (mask) => bandHolds(band, mask));
    if (forced === null) return null;
    for (const f of forced) {
      if (!out.some((d) => d.ring === f.ring)) {
        out.push({ ...f, tier: 2, reason: { kind: 'band', band: b } });
      }
    }
  }
  return out;
};

/** T3: each weather-log line on its own (with the band counts). */
const deduceClues = (s: State, c: Constraints): Deduction[] | null => {
  const positions = unknownIn(s, 0, c.n - 1);
  const out: Deduction[] = [];
  for (let k = 0; k < c.clues.length; k += 1) {
    const clue = c.clues[k];
    if (!clue) continue;
    const forced = forcedBy(
      s,
      positions,
      (mask) => allBandsHold(c, mask) && clueHolds(clue, mask, c.n)
    );
    if (forced === null) return null;
    for (const f of forced) {
      if (!out.some((d) => d.ring === f.ring)) {
        out.push({ ...f, tier: 3, reason: { kind: 'clue', clue: k } });
      }
    }
  }
  return out;
};

const apply = (s: State, deductions: readonly Deduction[]): State => {
  let { known, values } = s;
  for (const d of deductions) {
    known |= 1 << d.ring;
    if (d.value === 1) values |= 1 << d.ring;
    else values &= ~(1 << d.ring);
  }
  return { known, values };
};

/** Propagate T2 and T3 to a fixpoint. Returns null on contradiction. */
const fixpoint = (start: State, c: Constraints): State | null => {
  let s = start;
  const full = fullMask(c.n);
  for (;;) {
    const bands = deduceBands(s, c);
    if (bands === null) return null;
    if (bands.length > 0) {
      s = apply(s, bands);
      continue;
    }
    const clues = deduceClues(s, c);
    if (clues === null) return null;
    if (clues.length > 0) {
      s = apply(s, clues);
      continue;
    }
    break;
  }
  if (s.known === full && !satisfies(c, s.values)) return null;
  return s;
};

/** T4: a single depth-1 case split that ends in a contradiction. */
const deduceSplit = (s: State, c: Constraints): Deduction | null => {
  for (let ring = 0; ring < c.n; ring += 1) {
    if (isKnown(s, ring)) continue;
    for (const assumed of [0, 1] as const) {
      const trial = apply(s, [
        { ring, value: assumed, tier: 4, reason: { kind: 'split', assumed } },
      ]);
      if (fixpoint(trial, c) === null) {
        const value: Air = assumed === 1 ? 0 : 1;
        return { ring, value, tier: 4, reason: { kind: 'split', assumed } };
      }
    }
  }
  return null;
};

/** Read the visible glyphs, then reason tier by tier. */
export const solve = (
  flake: PublicFlake,
  options: { maxCaseSplits?: number } = {}
): SolveResult => {
  const maxCaseSplits = options.maxCaseSplits ?? 1;
  const c = constraintsOf(flake);
  const steps: SolveStep[] = [];

  // Reading: every visible ring shows its own air.
  let s: State = { known: 0, values: 0 };
  flake.rings.forEach((glyph, i) => {
    if (glyph === null) return;
    s.known |= 1 << i;
    if (GLYPH_AIRS[glyph].cur === 1) s.values |= 1 << i;
  });
  // T1 leaks: a visible ring also shows the air of the ring before it.
  flake.rings.forEach((glyph, i) => {
    if (glyph === null || i === 0 || isKnown(s, i - 1)) return;
    const value = GLYPH_AIRS[glyph].prev;
    s = apply(s, [
      { ring: i - 1, value, tier: 1, reason: { kind: 'leak', from: i } },
    ]);
    steps.push({
      tier: 1,
      ring: i - 1,
      value,
      reason: { kind: 'leak', from: i },
      round: 0,
    });
  });

  const full = fullMask(c.n);
  let rounds = 0;
  let caseSplits = 0;
  while (s.known !== full) {
    let found: Deduction[] | null = deduceBands(s, c);
    if (found !== null && found.length === 0) found = deduceClues(s, c);
    if (found === null) break; // contradiction: the flake is inconsistent
    if (found.length === 0 && caseSplits < maxCaseSplits) {
      const split = deduceSplit(s, c);
      if (split !== null) {
        found = [split];
        caseSplits += 1;
      }
    }
    if (found.length === 0) break;
    rounds += 1;
    s = apply(s, found);
    for (const d of found) {
      steps.push({
        tier: d.tier,
        ring: d.ring,
        value: d.value,
        reason: d.reason,
        round: rounds,
      });
    }
  }

  const solved = s.known === full && satisfies(c, s.values);
  const tierMax = steps.reduce<0 | Tier>(
    (max, step) => (step.tier > max ? step.tier : max),
    0
  );
  return { solved, mask: s.values, steps, tierMax, caseSplits, rounds };
};
