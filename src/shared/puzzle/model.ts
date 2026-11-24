/**
 * Core model of a Twinflake crystal.
 *
 * A flake grows ring by ring. Each ring grew in humid air (1) or drier air (0).
 * The seed before ring 0 counts as dry. A ring's drawing (its glyph) shows the
 * air of the previous ring AND its own air, which is what makes the puzzle work:
 *
 *   dry   -> humid : branch  (a new pair of side branches)
 *   humid -> humid : fern    (the branches keep racing outward)
 *   humid -> dry   : cap     (growth slows, a flat facet seals the tip)
 *   dry   -> dry   : plate   (a flat hexagonal plate ring)
 *
 * Sequences are stored as bit masks: bit i is the air of ring i.
 */

export type Air = 0 | 1;

export type Glyph = 'branch' | 'fern' | 'cap' | 'plate';

export const MIN_RINGS = 8;
export const MAX_RINGS = 14;

export const GLYPHS: readonly Glyph[] = ['branch', 'fern', 'cap', 'plate'];

export const glyphOf = (prev: Air, cur: Air): Glyph => {
  if (cur === 1) return prev === 1 ? 'fern' : 'branch';
  return prev === 1 ? 'cap' : 'plate';
};

/** The (previous air, current air) pair that a glyph reveals. */
export const GLYPH_AIRS: Readonly<Record<Glyph, { prev: Air; cur: Air }>> = {
  branch: { prev: 0, cur: 1 },
  fern: { prev: 1, cur: 1 },
  cap: { prev: 1, cur: 0 },
  plate: { prev: 0, cur: 0 },
};

export const airAt = (mask: number, i: number): Air =>
  ((mask >> i) & 1) === 1 ? 1 : 0;

export const toMask = (seq: readonly Air[]): number => {
  let mask = 0;
  seq.forEach((air, i) => {
    if (air === 1) mask |= 1 << i;
  });
  return mask;
};

export const toSeq = (mask: number, n: number): Air[] =>
  Array.from({ length: n }, (_, i) => airAt(mask, i));

export const fullMask = (n: number): number => (1 << n) - 1;

/** Mask with bits from..to (inclusive) set. */
export const rangeMask = (from: number, to: number): number =>
  ((1 << (to - from + 1)) - 1) << from;

export const popcount = (x: number): number => {
  let count = 0;
  let v = x >>> 0;
  while (v !== 0) {
    v &= v - 1;
    count += 1;
  }
  return count;
};

/** Glyph of every ring of a full sequence. */
export const glyphsOf = (mask: number, n: number): Glyph[] =>
  Array.from({ length: n }, (_, i) =>
    glyphOf(i === 0 ? 0 : airAt(mask, i - 1), airAt(mask, i))
  );

/** Lengths of the maximal runs of `value`, from ring 0 outward. */
export const runsOf = (mask: number, n: number, value: Air): number[] => {
  const runs: number[] = [];
  let current = 0;
  for (let i = 0; i < n; i += 1) {
    if (airAt(mask, i) === value) {
      current += 1;
    } else if (current > 0) {
      runs.push(current);
      current = 0;
    }
  }
  if (current > 0) runs.push(current);
  return runs;
};

export const longestRun = (mask: number, n: number, value: Air): number =>
  runsOf(mask, n, value).reduce((max, run) => Math.max(max, run), 0);
