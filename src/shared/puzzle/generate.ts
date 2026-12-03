/**
 * Deterministic daily flake generator: generate many candidates from a seeded
 * PRNG, keep only those that pass every validation check, and pick the one
 * whose difficulty best matches the weekday.
 */

import { toMask, type Air } from './model.ts';
import { constraintsOf, evalClue, publicOf, solutions } from './rules.ts';
import type { Band, Clue, ClueKind, FlakeSpec, Weekday } from './types.ts';
import { validateFlake, type Validation } from './validate.ts';

// ---------- Seeded randomness ----------

/** FNV-1a 32-bit hash of a string. */
export const hashString = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

export type Rng = () => number;

/** Small, fast, well-distributed seeded PRNG returning [0, 1). */
export const mulberry32 = (seed: number): Rng => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const randInt = (rng: Rng, lo: number, hi: number): number =>
  lo + Math.floor(rng() * (hi - lo + 1));

const shuffled = <T>(rng: Rng, items: readonly T[]): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randInt(rng, 0, i);
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
};

// ---------- Dates ----------

const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export const weekdayOf = (date: string): Weekday => {
  const day = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  if (day === undefined) throw new Error(`Invalid date: ${date}`);
  return day;
};

export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// ---------- Weekly plan ----------

export type DayPlan = {
  rings: readonly [number, number];
  bands: readonly [number, number];
  bandLength: readonly [number, number];
  /** At least one band of 4 rings. */
  longBand: boolean;
  clues: readonly [number, number];
  /** Bands shown without a "❄ k humid" count. */
  countlessBands: number;
  /** Target window for the difficulty score (working values, to recalibrate at GATE 1). */
  target: readonly [number, number];
  /**
   * Require a "what if" case split. With the current clue catalogue the tiered
   * solver never needs one (measured on ~40k unique flakes), so no day uses it yet.
   */
  caseSplit: boolean;
};

export const DAY_PLANS: Readonly<Record<Weekday, DayPlan>> = {
  1: {
    rings: [8, 9],
    bands: [1, 1],
    bandLength: [3, 3],
    longBand: false,
    clues: [0, 0],
    countlessBands: 0,
    target: [0, 6],
    caseSplit: false,
  },
  2: {
    rings: [9, 10],
    bands: [1, 2],
    bandLength: [3, 3],
    longBand: false,
    clues: [0, 1],
    countlessBands: 0,
    target: [5, 9],
    caseSplit: false,
  },
  3: {
    rings: [10, 11],
    bands: [2, 2],
    bandLength: [3, 4],
    longBand: true,
    clues: [1, 1],
    countlessBands: 0,
    target: [9, 13],
    caseSplit: false,
  },
  4: {
    rings: [10, 12],
    bands: [2, 2],
    bandLength: [3, 4],
    longBand: false,
    clues: [1, 1],
    countlessBands: 0,
    target: [9, 14],
    caseSplit: false,
  },
  5: {
    rings: [11, 13],
    bands: [2, 2],
    bandLength: [3, 4],
    longBand: false,
    clues: [2, 2],
    countlessBands: 1,
    target: [12, 17],
    caseSplit: false,
  },
  6: {
    rings: [12, 14],
    bands: [2, 3],
    bandLength: [3, 4],
    longBand: false,
    clues: [2, 2],
    countlessBands: 1,
    target: [15, 40],
    caseSplit: false,
  },
  0: {
    rings: [9, 12],
    bands: [1, 2],
    bandLength: [3, 4],
    longBand: false,
    clues: [0, 1],
    countlessBands: 0,
    target: [6, 11],
    caseSplit: false,
  },
};

export const CLUE_KINDS: readonly ClueKind[] = [
  'humidTotal',
  'humidSpells',
  'longestHumid',
  'longestDry',
];

// ---------- Candidate building ----------

const MAX_HUMID_RUN = 3;
const MAX_DRY_RUN = 4;

const sampleSequence = (rng: Rng, n: number): Air[] => {
  let cur: Air = rng() < 0.45 ? 1 : 0;
  let run = 1;
  const seq: Air[] = [cur];
  for (let i = 1; i < n; i += 1) {
    const cap = cur === 1 ? MAX_HUMID_RUN : MAX_DRY_RUN;
    if (run >= cap || rng() < 0.45) {
      cur = cur === 1 ? 0 : 1;
      run = 1;
    } else {
      run += 1;
    }
    seq.push(cur);
  }
  return seq;
};

const placeBands = (rng: Rng, n: number, plan: DayPlan): Band[] | null => {
  const count = randInt(rng, plan.bands[0], plan.bands[1]);
  const lengths = Array.from({ length: count }, () =>
    randInt(rng, plan.bandLength[0], plan.bandLength[1])
  );
  if (plan.longBand && !lengths.includes(4))
    lengths[randInt(rng, 0, count - 1)] = 4;
  // Rings 1..n-2 may be hidden; bands need one clear ring between them.
  const needed = lengths.reduce((sum, len) => sum + len, 0) + (count - 1);
  let slack = n - 2 - needed;
  if (slack < 0) return null;
  const bands: Band[] = [];
  let pos = 1;
  for (const len of lengths) {
    const skip = randInt(rng, 0, slack);
    slack -= skip;
    pos += skip;
    bands.push({ from: pos, to: pos + len - 1, showCount: true });
    pos += len + 1;
  }
  return bands;
};

const countFits = (spec: FlakeSpec, limit = Number.POSITIVE_INFINITY): number =>
  solutions(constraintsOf(publicOf(spec)), limit).length;

/** Add true weather-log lines until the answer is unique, then prune to a minimal set. */
const autoClue = (rng: Rng, base: FlakeSpec, plan: DayPlan): Clue[] | null => {
  const mask = toMask(base.seq);
  const truths: Clue[] = CLUE_KINDS.map((kind) => ({
    kind,
    value: evalClue(kind, mask, base.n),
  }));
  let clues: Clue[] = [];
  let left = countFits(base);
  while (left > 1) {
    if (clues.length >= plan.clues[1]) return null;
    const options: Array<{ clue: Clue; left: number }> = [];
    for (const clue of truths) {
      if (clues.some((used) => used.kind === clue.kind)) continue;
      const after = countFits({ ...base, clues: [...clues, clue] });
      if (after < left) options.push({ clue, left: after });
    }
    const choice = options[randInt(rng, 0, options.length - 1)];
    if (!choice) return null;
    clues = [...clues, choice.clue];
    left = choice.left;
  }
  for (const clue of shuffled(rng, clues)) {
    const without = clues.filter((other) => other !== clue);
    if (countFits({ ...base, clues: without }, 2) === 1) clues = without;
  }
  if (clues.length < plan.clues[0]) return null;
  return CLUE_KINDS.flatMap((kind) =>
    clues.filter((clue) => clue.kind === kind)
  );
};

// ---------- Variety (no-reuse rules) ----------

const hamming = (a: readonly Air[], b: readonly Air[]): number =>
  a.reduce<number>((sum, air, i) => sum + (air === b[i] ? 0 : 1), 0);

const clueSignature = (spec: FlakeSpec): string =>
  spec.clues.map((clue) => clue.kind).join('+') || 'none';

const layoutSignature = (spec: FlakeSpec): string =>
  `${spec.n}:${spec.bands.map((band) => `${band.from}-${band.to}`).join(',')}`;

export const isVariedEnough = (
  spec: FlakeSpec,
  history: readonly FlakeSpec[]
): boolean => {
  const recent = history.slice(-60);
  if (recent.some((old) => old.n === spec.n && hamming(old.seq, spec.seq) < 3))
    return false;
  const yesterday = history[history.length - 1];
  if (
    yesterday &&
    spec.clues.length > 0 &&
    clueSignature(yesterday) === clueSignature(spec)
  ) {
    return false;
  }
  return !history
    .slice(-2)
    .some((old) => layoutSignature(old) === layoutSignature(spec));
};

// ---------- Public API ----------

export type GeneratedDay = {
  date: string;
  weekday: Weekday;
  spec: FlakeSpec;
  validation: Validation;
};

const distanceToWindow = (
  value: number,
  window: readonly [number, number]
): number =>
  value < window[0]
    ? window[0] - value
    : value > window[1]
      ? value - window[1]
      : 0;

export const generateDay = (
  date: string,
  options: { candidates?: number; history?: readonly FlakeSpec[] } = {}
): GeneratedDay => {
  const weekday = weekdayOf(date);
  const plan = DAY_PLANS[weekday];
  const history = options.history ?? [];
  const wanted = options.candidates ?? 60;
  const rng = mulberry32(hashString(`twinflake:${date}`));

  let best: GeneratedDay | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  let valid = 0;
  for (
    let attempt = 0;
    attempt < wanted * 400 && valid < wanted;
    attempt += 1
  ) {
    const n = randInt(rng, plan.rings[0], plan.rings[1]);
    const seq = sampleSequence(rng, n);
    const bands = placeBands(rng, n, plan);
    if (!bands) continue;
    for (const index of shuffled(
      rng,
      bands.map((_, i) => i)
    ).slice(0, plan.countlessBands)) {
      const band = bands[index];
      if (band) band.showCount = false;
    }
    const clues = autoClue(rng, { n, seq, bands, clues: [] }, plan);
    if (!clues) continue;
    const spec: FlakeSpec = { n, seq, bands, clues };
    const validation = validateFlake(spec, weekday);
    if (!validation.ok || !isVariedEnough(spec, history)) continue;
    if (plan.caseSplit !== validation.solve.caseSplits > 0) continue;
    valid += 1;
    const distance = distanceToWindow(validation.difficulty, plan.target);
    if (distance < bestDistance) {
      best = { date, weekday, spec, validation };
      bestDistance = distance;
      if (distance === 0) break;
    }
  }
  if (!best) throw new Error(`No valid flake could be generated for ${date}`);
  return best;
};

/** Generate consecutive days, each one checked for variety against the previous ones. */
export const generateSeries = (
  startDate: string,
  days: number
): GeneratedDay[] => {
  const out: GeneratedDay[] = [];
  for (let k = 0; k < days; k += 1) {
    out.push(
      generateDay(addDays(startDate, k), {
        history: out.map((day) => day.spec),
      })
    );
  }
  return out;
};
