import {
  GLYPH_AIRS,
  fullMask,
  glyphsOf,
  longestRun,
  popcount,
  rangeMask,
  runsOf,
  toMask,
} from './model.ts';
import type {
  Band,
  Clue,
  ClueKind,
  FlakeSpec,
  PublicBand,
  PublicFlake,
} from './types.ts';

export const evalClue = (kind: ClueKind, mask: number, n: number): number => {
  switch (kind) {
    case 'humidTotal':
      return popcount(mask & fullMask(n));
    case 'humidSpells':
      return runsOf(mask, n, 1).length;
    case 'longestHumid':
      return longestRun(mask, n, 1);
    case 'longestDry':
      return longestRun(mask, n, 0);
  }
};

/** One plain-English line per clue, as shown in the weather log. */
export const clueText = (clue: Clue): string => {
  const v = clue.value;
  switch (clue.kind) {
    case 'humidTotal':
      return `${v} humid ring${v === 1 ? '' : 's'} in the whole flake`;
    case 'humidSpells':
      return v === 1
        ? 'Humid air came in 1 single spell'
        : `Humid air came in ${v} separate spells`;
    case 'longestHumid':
      return `Longest humid spell: ${v} ring${v === 1 ? '' : 's'} in a row`;
    case 'longestDry':
      return `Longest dry spell: ${v} ring${v === 1 ? '' : 's'} in a row`;
  }
};

export const bandMask = (band: { from: number; to: number }): number =>
  rangeMask(band.from, band.to);

export const hiddenMaskOf = (bands: readonly Band[]): number =>
  bands.reduce((mask, band) => mask | bandMask(band), 0);

/** Strip the answer: what the player sees. */
export const publicOf = (spec: FlakeSpec): PublicFlake => {
  const mask = toMask(spec.seq);
  const hidden = hiddenMaskOf(spec.bands);
  const glyphs = glyphsOf(mask, spec.n);
  return {
    n: spec.n,
    rings: glyphs.map((glyph, i) => (((hidden >> i) & 1) === 1 ? null : glyph)),
    bands: spec.bands.map((band): PublicBand => ({
      from: band.from,
      to: band.to,
      count: band.showCount ? popcount(mask & bandMask(band)) : null,
    })),
    clues: spec.clues.map((clue) => ({ ...clue })),
  };
};

/** Everything a solver may use, in bit-mask form. */
export type Constraints = {
  n: number;
  /** Rings whose air is known from reading the visible glyphs. */
  knownMask: number;
  knownValues: number;
  bands: PublicBand[];
  clues: Clue[];
};

export const constraintsOf = (flake: PublicFlake): Constraints => {
  let knownMask = 0;
  let knownValues = 0;
  flake.rings.forEach((glyph, i) => {
    if (glyph === null) return;
    const { prev, cur } = GLYPH_AIRS[glyph];
    knownMask |= 1 << i;
    if (cur === 1) knownValues |= 1 << i;
    if (i > 0) {
      knownMask |= 1 << (i - 1);
      if (prev === 1) knownValues |= 1 << (i - 1);
    }
  });
  return {
    n: flake.n,
    knownMask,
    knownValues,
    bands: flake.bands.map((band) => ({ ...band })),
    clues: flake.clues.map((clue) => ({ ...clue })),
  };
};

export const bandHolds = (band: PublicBand, mask: number): boolean =>
  band.count === null || popcount(mask & bandMask(band)) === band.count;

export const clueHolds = (clue: Clue, mask: number, n: number): boolean =>
  evalClue(clue.kind, mask, n) === clue.value;

/** Does a full candidate sequence agree with everything the player can see? */
export const satisfies = (c: Constraints, mask: number): boolean =>
  (mask & c.knownMask) === c.knownValues &&
  c.bands.every((band) => bandHolds(band, mask)) &&
  c.clues.every((clue) => clueHolds(clue, mask, c.n));

/** Ring indices not fixed by reading the glyphs. */
export const freePositions = (c: Constraints): number[] => {
  const free: number[] = [];
  for (let i = 0; i < c.n; i += 1) {
    if (((c.knownMask >> i) & 1) === 0) free.push(i);
  }
  return free;
};

/** Spread the bits of `assignment` onto the given ring positions. */
export const spread = (
  assignment: number,
  positions: readonly number[]
): number => {
  let mask = 0;
  positions.forEach((pos, k) => {
    if (((assignment >> k) & 1) === 1) mask |= 1 << pos;
  });
  return mask;
};

/** Every full sequence consistent with the constraints (optionally capped). */
export const solutions = (
  c: Constraints,
  limit = Number.POSITIVE_INFINITY
): number[] => {
  const free = freePositions(c);
  const found: number[] = [];
  const total = 1 << free.length;
  for (let a = 0; a < total; a += 1) {
    const mask = c.knownValues | spread(a, free);
    if (satisfies(c, mask)) {
      found.push(mask);
      if (found.length >= limit) break;
    }
  }
  return found;
};
