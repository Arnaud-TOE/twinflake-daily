/**
 * Daily streaks with a forgiving "freeze": one missed day is covered when the
 * player has a freeze in the bank. A freeze is earned every 7 streak days
 * (at most one banked), following research that broken streaks hurt
 * engagement and that a repair option helps.
 */

import { addDays } from './puzzle/generate.ts';

export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 1;

export type StreakState = {
  /** Last puzzle date the player finished (YYYY-MM-DD), or null. */
  lastDate: string | null;
  current: number;
  best: number;
  freezes: number;
};

export const EMPTY_STREAK: StreakState = {
  lastDate: null,
  current: 0,
  best: 0,
  freezes: 0,
};

export type StreakUpdate = {
  state: StreakState;
  usedFreeze: boolean;
  earnedFreeze: boolean;
};

/** Record that the player finished the puzzle of `date`. */
export const applyDay = (previous: StreakState, date: string): StreakUpdate => {
  const { lastDate } = previous;
  if (lastDate === date)
    return { state: previous, usedFreeze: false, earnedFreeze: false };
  let current = 1;
  let freezes = previous.freezes;
  let usedFreeze = false;
  if (lastDate !== null && addDays(lastDate, 1) === date) {
    current = previous.current + 1;
  } else if (
    lastDate !== null &&
    addDays(lastDate, 2) === date &&
    freezes > 0
  ) {
    current = previous.current + 1;
    freezes -= 1;
    usedFreeze = true;
  }
  let earnedFreeze = false;
  if (current % FREEZE_EVERY === 0 && freezes < MAX_FREEZES) {
    freezes += 1;
    earnedFreeze = true;
  }
  return {
    state: {
      lastDate: date,
      current,
      best: Math.max(previous.best, current),
      freezes,
    },
    usedFreeze,
    earnedFreeze,
  };
};

/** The streak to show on `today`: still alive if today or yesterday was played (or a freeze covers the gap). */
export const liveStreak = (state: StreakState, today: string): number => {
  const { lastDate, current, freezes } = state;
  if (lastDate === null) return 0;
  if (lastDate === today || addDays(lastDate, 1) === today) return current;
  if (addDays(lastDate, 2) === today && freezes > 0) return current;
  return 0;
};
