import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EMPTY_CRACKS, isCrackKey, topCrack } from './cracked.ts';
import { shareText } from './share.ts';
import {
  EMPTY_STREAK,
  applyDay,
  liveStreak,
  type StreakState,
} from './streak.ts';

const play = (
  dates: string[],
  start: StreakState = EMPTY_STREAK
): StreakState =>
  dates.reduce((state, date) => applyDay(state, date).state, start);

describe('streak', () => {
  it('starts at 1 and grows on consecutive days', () => {
    const s = play(['2026-12-01', '2026-12-02', '2026-12-03']);
    assert.equal(s.current, 3);
    assert.equal(s.best, 3);
  });

  it('ignores a second finish on the same day', () => {
    const s = play(['2026-12-01', '2026-12-01']);
    assert.equal(s.current, 1);
  });

  it('resets after a missed day without a freeze', () => {
    const s = play(['2026-12-01', '2026-12-02', '2026-12-04']);
    assert.equal(s.current, 1);
    assert.equal(s.best, 2);
  });

  it('earns a freeze every 7 days and spends it on one missed day', () => {
    const week = Array.from({ length: 7 }, (_, i) => `2026-12-0${i + 1}`);
    const s = play(week);
    assert.equal(s.current, 7);
    assert.equal(s.freezes, 1);
    const update = applyDay(s, '2026-12-09'); // missed the 8th
    assert.equal(update.usedFreeze, true);
    assert.equal(update.state.current, 8);
    assert.equal(update.state.freezes, 0);
  });

  it('never banks more than one freeze', () => {
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 11, 1 + i));
      return d.toISOString().slice(0, 10);
    });
    assert.equal(play(days).freezes, 1);
  });

  it('shows a live streak only while it can still continue', () => {
    const s = play(['2026-12-01', '2026-12-02']);
    assert.equal(liveStreak(s, '2026-12-02'), 2);
    assert.equal(liveStreak(s, '2026-12-03'), 2);
    assert.equal(liveStreak(s, '2026-12-04'), 0);
    assert.equal(liveStreak({ ...s, freezes: 1 }, '2026-12-04'), 2);
    assert.equal(liveStreak(EMPTY_STREAK, '2026-12-04'), 0);
  });

  it('handles month and year boundaries', () => {
    const s = play(['2026-12-31', '2027-01-01']);
    assert.equal(s.current, 2);
  });
});

describe('share text', () => {
  it('shows only frosted rings, one row per try, and the verdict', () => {
    const text = shareText({
      title: 'Twinflake #8 · Wednesday',
      attempts: [
        [0, 1, 1, 0, 1],
        [0, 1, 0, 0, 1],
      ],
      answer: [0, 1, 0, 0, 1],
      frosted: [2, 3],
      maxTries: 3,
      streak: 5,
      username: 'snow_fan',
    });
    assert.ok(text.startsWith('**Twinflake #8 · Wednesday** — Twin in 2/3 ❄'));
    assert.ok(text.includes('⬛🧊  \n🧊🧊'));
    assert.ok(text.includes('🔥 5-day streak · grown by u/snow_fan'));
  });

  it('says so when there is no twin, without a streak line for day one', () => {
    const text = shareText({
      title: 'Twinflake #1 · Tuesday',
      attempts: [[1], [1], [1]],
      answer: [0],
      frosted: [0],
      maxTries: 3,
      streak: 1,
      username: 'a',
    });
    assert.ok(text.includes('no twin today (3/3)'));
    assert.ok(text.endsWith('grown by u/a'));
  });

  it('adds what cracked it, as a line for others to reply to', () => {
    const text = shareText({
      title: 'Twinflake #2 · Wednesday',
      attempts: [[1, 0]],
      answer: [1, 0],
      frosted: [1],
      maxTries: 3,
      streak: 0,
      username: 'b',
      crackedWith: 'the ring after the frost',
    });
    assert.ok(text.includes('Cracked it with the ring after the frost.'));
  });
});

describe('what cracked it', () => {
  it('names the most chosen clue and its share', () => {
    assert.equal(topCrack(EMPTY_CRACKS), null);
    assert.deepEqual(topCrack({ leak: 6, count: 3, note: 0, luck: 1 }), {
      key: 'leak',
      percent: 60,
      total: 10,
    });
  });

  it('accepts only known answers', () => {
    assert.ok(isCrackKey('count'));
    assert.ok(!isCrackKey('guess'));
    assert.ok(!isCrackKey(3));
  });
});
