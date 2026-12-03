import {
  addDays,
  generateDay,
  generateSeries,
  weekdayOf,
  type GeneratedDay,
} from './generate.ts';
import type { FlakeSpec } from './types.ts';

/** Day of Twinflake #1. Days before it are previews (testing). */
export const EPOCH = '2026-12-01';

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const todayUtc = (now: Date = new Date()): string =>
  now.toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string): number =>
  Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000
  );

/** Twinflake number (1 on EPOCH), or null for preview days. */
export const puzzleNumber = (date: string): number | null => {
  const offset = daysBetween(EPOCH, date);
  return offset >= 0 ? offset + 1 : null;
};

export const weekdayName = (date: string): string =>
  WEEKDAY_NAMES[weekdayOf(date)] ?? '';

export const puzzleTitle = (date: string): string => {
  const number = puzzleNumber(date);
  return number === null
    ? `Twinflake · Preview · ${weekdayName(date)} ${date}`
    : `Twinflake #${number} · ${weekdayName(date)}`;
};

export const shortLabel = (date: string): string => {
  const number = puzzleNumber(date);
  return number === null ? 'Twinflake · Preview' : `Twinflake #${number}`;
};

/**
 * The flake of a given day. From EPOCH on, days are generated as a series so
 * that each one is checked for variety against the days before it.
 */
const cache = new Map<string, GeneratedDay>();

export const dayFor = (date: string): GeneratedDay => {
  const hit = cache.get(date);
  if (hit) return hit;
  const offset = daysBetween(EPOCH, date);
  if (offset < 0) {
    const day = generateDay(date);
    cache.set(date, day);
    return day;
  }
  // Generate (and cache) every day from EPOCH up to `date`.
  const history: FlakeSpec[] = [];
  let result: GeneratedDay | null = null;
  for (let k = 0; k <= offset; k += 1) {
    const d = addDays(EPOCH, k);
    let day = cache.get(d);
    if (!day) {
      day = generateDay(d, { history });
      cache.set(d, day);
    }
    history.push(day.spec);
    result = day;
  }
  if (!result) throw new Error(`No flake for ${date}`);
  return result;
};

/** Same result as dayFor, used by the content report to list a range. */
export const seriesFrom = (days: number): GeneratedDay[] =>
  generateSeries(EPOCH, days);
