/**
 * "What cracked it?": after finishing, a player names the clue that unlocked
 * today's flake. It is added to their shared comment and counted, so the
 * next player sees how the community solved it (a spoiler-free mark).
 */

export const CRACK_KEYS = ['leak', 'count', 'note', 'luck'] as const;

export type CrackKey = (typeof CRACK_KEYS)[number];

export type CrackCounts = Record<CrackKey, number>;

/** Chip text on the result card. */
export const CRACK_CHIP: Readonly<Record<CrackKey, string>> = {
  leak: 'Ring after the frost',
  count: 'A band count',
  note: 'A weather note',
  luck: 'Lucky guess',
};

/** Phrase used in sentences ("cracked it with …"). */
export const CRACK_PHRASE: Readonly<Record<CrackKey, string>> = {
  leak: 'the ring after the frost',
  count: 'a band count',
  note: 'a weather note',
  luck: 'a lucky guess',
};

export const EMPTY_CRACKS: CrackCounts = {
  leak: 0,
  count: 0,
  note: 0,
  luck: 0,
};

export const isCrackKey = (value: unknown): value is CrackKey =>
  typeof value === 'string' && CRACK_KEYS.some((key) => key === value);

/** The most chosen clue and its share of all answers, if anyone answered. */
export const topCrack = (
  counts: CrackCounts
): { key: CrackKey; percent: number; total: number } | null => {
  const total = CRACK_KEYS.reduce((sum, key) => sum + counts[key], 0);
  if (total === 0) return null;
  let best: CrackKey = 'leak';
  for (const key of CRACK_KEYS) if (counts[key] > counts[best]) best = key;
  return {
    key: best,
    percent: Math.round((counts[best] / total) * 100),
    total,
  };
};
