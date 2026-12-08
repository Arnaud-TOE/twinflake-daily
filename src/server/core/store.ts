/**
 * Redis storage. Only hashes, sorted sets and plain keys (Devvit Redis has no
 * lists or key listing). Every per-day key expires.
 *
 *   tf:posts            hash   postId -> date
 *   tf:daypost          hash   date -> postId of that day's official post
 *   tf:daypost:lock     hash   date -> "{ms}:{token}" (idempotent creation)
 *   tf:play:{date}      hash   userId -> JSON { tries: ["0110..."], done, elapsedMs }
 *   tf:stats:{date}     hash   players, t1, t2, t3
 *   tf:rank:{date}      zset   userId -> tries * 1e7 + elapsedMs (lower is better)
 *   tf:cracked:{date}   hash   n:{clue} -> count, u:{userId} -> clue ("What cracked it?")
 *   tf:first:{date}     hash   players, b0, b1... (first tries with a wrong ring in band i)
 *   tf:thread:dirty     hash   date -> "1" when the pinned comment needs a refresh
 */

import { redis } from '@devvit/web/server';

import { EMPTY_STREAK, type StreakState } from '../../shared/streak.ts';
import {
  isCrackKey,
  type CrackCounts,
  type CrackKey,
} from '../../shared/cracked.ts';

import type { DayStats, MyDay } from '../../shared/api.ts';
import { explain } from '../../shared/puzzle/explain.ts';
import { feedbackFor, type TryFeedback } from '../../shared/puzzle/feedback.ts';
import type { Air } from '../../shared/puzzle/model.ts';
import type { FlakeSpec } from '../../shared/puzzle/types.ts';

export const MAX_TRIES = 3;
const DAY_TTL_SECONDS = 120 * 24 * 3600;
const MAX_ELAPSED_MS = 9_999_999;
/** Rank score = tries * RANK_TRIES + elapsed ms (lower is better). */
const RANK_TRIES = 10_000_000;

const KEYS = {
  posts: 'tf:posts',
  dayPost: 'tf:daypost',
  dayPostLock: 'tf:daypost:lock',
  play: (date: string) => `tf:play:${date}`,
  stats: (date: string) => `tf:stats:${date}`,
  rank: (date: string) => `tf:rank:${date}`,
  cracked: (date: string) => `tf:cracked:${date}`,
  first: (date: string) => `tf:first:${date}`,
  threadDirty: 'tf:thread:dirty',
  user: (userId: string) => `tf:user:${userId}`,
  /** postId -> id of the pinned "share your flake here" comment. */
  thread: 'tf:thread',
};

const USER_TTL_SECONDS = 400 * 24 * 3600;

type StoredPlay = {
  tries: string[];
  done: boolean;
  elapsedMs: number;
};

export const encodeAttempt = (attempt: readonly Air[]): string =>
  attempt.join('');

export const decodeAttempt = (text: string): Air[] =>
  [...text].map((char): Air => (char === '1' ? 1 : 0));

// ---------- Posts ----------

export const postDate = async (postId: string): Promise<string | undefined> =>
  redis.hGet(KEYS.posts, postId);

export const rememberPost = async (
  postId: string,
  date: string
): Promise<void> => {
  await redis.hSet(KEYS.posts, { [postId]: date });
};

export const forgetPost = async (postId: string): Promise<void> => {
  await redis.hDel(KEYS.posts, [postId]);
};

export const officialPostId = async (
  date: string
): Promise<string | undefined> => redis.hGet(KEYS.dayPost, date);

/** A creation that died mid-way (timeout) must not block its day forever. */
const DAY_POST_LOCK_STALE_MS = 5 * 60_000;

/** Returns true for exactly one caller per date (triggers may fire twice). */
export const claimDayPost = async (date: string): Promise<boolean> => {
  const now = Date.now();
  const token = `${now}:${Math.random().toString(36).slice(2, 10)}`;
  if ((await redis.hSetNX(KEYS.dayPostLock, date, token)) === 1) return true;
  // Older locks hold "1", which reads as stale.
  const heldSince = Number.parseInt(
    (await redis.hGet(KEYS.dayPostLock, date)) ?? '0',
    10
  );
  if (now - heldSince < DAY_POST_LOCK_STALE_MS) return false;
  await redis.hSet(KEYS.dayPostLock, { [date]: token });
  // Two takers at once: only the last writer goes on.
  return (await redis.hGet(KEYS.dayPostLock, date)) === token;
};

export const releaseDayPost = async (date: string): Promise<void> => {
  await redis.hDel(KEYS.dayPostLock, [date]);
};

export const setOfficialPost = async (
  date: string,
  postId: string
): Promise<void> => {
  await redis.hSet(KEYS.dayPost, { [date]: postId });
};

// ---------- Plays ----------

const parsePlay = (raw: string | undefined): StoredPlay | null => {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === 'object' &&
      value !== null &&
      'tries' in value &&
      Array.isArray(value.tries) &&
      'done' in value &&
      typeof value.done === 'boolean'
    ) {
      const tries = value.tries.filter(
        (t: unknown): t is string => typeof t === 'string'
      );
      const elapsedMs =
        'elapsedMs' in value && typeof value.elapsedMs === 'number'
          ? value.elapsedMs
          : 0;
      return { tries, done: value.done, elapsedMs };
    }
  } catch {
    // Corrupt entry: treat as a fresh play.
  }
  return null;
};

export const readPlay = async (
  date: string,
  userId: string
): Promise<StoredPlay | null> =>
  parsePlay(await redis.hGet(KEYS.play(date), userId));

const int = (v: string | undefined): number =>
  v ? Number.parseInt(v, 10) || 0 : 0;

export const readStats = async (date: string): Promise<DayStats> => {
  const [h, c, f] = await Promise.all([
    redis.hGetAll(KEYS.stats(date)),
    redis.hGetAll(KEYS.cracked(date)),
    redis.hGetAll(KEYS.first(date)),
  ]);
  const bands = Object.keys(f).filter((k) => /^b\d+$/.test(k)).length;
  const missedByBand = Array.from({ length: bands }, (_, i) =>
    Math.max(0, int(f[`b${i}`]))
  );
  const n = (key: CrackKey): number => Math.max(0, int(c[`n:${key}`]));
  const cracked: CrackCounts = {
    leak: n('leak'),
    count: n('count'),
    note: n('note'),
    luck: n('luck'),
  };
  // Test resets of plays older than a counter can leave it below zero.
  const count = (raw: string | undefined): number => Math.max(0, int(raw));
  return {
    players: count(h.players),
    twins: [count(h.t1), count(h.t2), count(h.t3)],
    cracked,
    firstTries: { players: count(f.players), missedByBand },
  };
};

/**
 * Counts a player's first try of the day: which bands had a wrong ring.
 * Every band gets a field (0 or more) so the number of bands is known.
 */
export const recordFirstTry = async (
  date: string,
  wrongByBand: readonly number[]
): Promise<void> => {
  await Promise.all([
    redis.hIncrBy(KEYS.first(date), 'players', 1),
    ...wrongByBand.map((wrong, i) =>
      redis.hIncrBy(KEYS.first(date), `b${i}`, wrong > 0 ? 1 : 0)
    ),
    redis.expire(KEYS.first(date), DAY_TTL_SECONDS),
  ]);
};

/** Asks the scheduler to refresh that day's pinned comment. */
export const markThreadDirty = async (date: string): Promise<void> => {
  await redis.hSet(KEYS.threadDirty, { [date]: '1' });
};

/** True once per change: clears the flag it reports. */
export const takeThreadDirty = async (date: string): Promise<boolean> =>
  (await redis.hDel(KEYS.threadDirty, [date])) > 0;

/** Every day whose pinned comment is waiting for a refresh. */
export const dirtyThreadDates = async (): Promise<string[]> =>
  redis.hKeys(KEYS.threadDirty);

/** The clue this player said cracked the day's flake, if they answered. */
export const myCrack = async (
  date: string,
  userId: string
): Promise<CrackKey | null> => {
  const value = await redis.hGet(KEYS.cracked(date), `u:${userId}`);
  return isCrackKey(value) ? value : null;
};

/** Records the player's answer once; returns false if they had answered. */
export const setCrack = async (
  date: string,
  userId: string,
  key: CrackKey
): Promise<boolean> => {
  const first =
    (await redis.hSetNX(KEYS.cracked(date), `u:${userId}`, key)) === 1;
  if (first) {
    await Promise.all([
      redis.hIncrBy(KEYS.cracked(date), `n:${key}`, 1),
      redis.expire(KEYS.cracked(date), DAY_TTL_SECONDS),
    ]);
  }
  return first;
};

export const rankOf = async (
  date: string,
  userId: string
): Promise<{ position: number; total: number } | null> => {
  const position = await redis.zRank(KEYS.rank(date), userId);
  if (position === undefined) return null;
  const total = await redis.zCard(KEYS.rank(date));
  return { position: position + 1, total };
};

export const myDay = (
  spec: FlakeSpec,
  play: StoredPlay | null,
  options: {
    loggedIn: boolean;
    username: string | null;
    rank: MyDay['rank'];
    streak?: MyDay['streak'];
    shared?: boolean;
    cracked?: CrackKey | null;
  }
): MyDay => {
  const tries = (play?.tries ?? []).map((text) => {
    const attempt = decodeAttempt(text);
    return { attempt, feedback: feedbackFor(spec, attempt) };
  });
  const done = play?.done ?? false;
  return {
    loggedIn: options.loggedIn,
    username: options.username,
    tries,
    done,
    answer: done ? [...spec.seq] : null,
    why: done ? explain(spec) : null,
    rank: options.rank,
    streak: options.streak ?? null,
    shared: options.shared ?? false,
    cracked: options.cracked ?? null,
  };
};

export type RecordedTry =
  | { ok: true; play: StoredPlay; feedback: TryFeedback }
  | { ok: false; reason: 'done' };

/** The server is the referee: it judges the try against the secret answer. */
export const recordTry = async (
  spec: FlakeSpec,
  date: string,
  userId: string,
  attempt: Air[],
  elapsedMs: number
): Promise<RecordedTry> => {
  const play = (await readPlay(date, userId)) ?? {
    tries: [],
    done: false,
    elapsedMs: 0,
  };
  if (play.done) return { ok: false, reason: 'done' };
  const feedback = feedbackFor(spec, attempt);
  play.tries.push(encodeAttempt(attempt));
  play.elapsedMs = Math.max(0, Math.min(MAX_ELAPSED_MS, Math.round(elapsedMs)));
  if (feedback.twin || play.tries.length >= MAX_TRIES) play.done = true;

  // Independent writes run in parallel: each Redis call is a network round trip.
  const writes: Array<Promise<unknown>> = [
    redis.hSet(KEYS.play(date), { [userId]: JSON.stringify(play) }),
    redis.expire(KEYS.play(date), DAY_TTL_SECONDS),
  ];
  if (play.done) {
    writes.push(redis.hIncrBy(KEYS.stats(date), 'players', 1));
    writes.push(redis.expire(KEYS.stats(date), DAY_TTL_SECONDS));
    if (feedback.twin) {
      writes.push(redis.hIncrBy(KEYS.stats(date), `t${play.tries.length}`, 1));
      writes.push(
        redis.zAdd(KEYS.rank(date), {
          member: userId,
          score: play.tries.length * RANK_TRIES + play.elapsedMs,
        })
      );
      writes.push(redis.expire(KEYS.rank(date), DAY_TTL_SECONDS));
    }
  }
  await Promise.all(writes);
  return { ok: true, play, feedback };
};

/** Moderator testing tool: forget one player's play for a day. */
export const resetPlay = async (
  spec: FlakeSpec,
  date: string,
  userId: string
): Promise<void> => {
  const [play, crack] = await Promise.all([
    readPlay(date, userId),
    myCrack(date, userId),
  ]);
  const undo: Array<Promise<unknown>> = [
    redis.hDel(KEYS.play(date), [userId]),
    redis.zRem(KEYS.rank(date), [userId]),
    // Testing tool: allow sharing again after a replay.
    redis.hDel(KEYS.user(userId), [`shared:${date}`]),
  ];
  if (crack) {
    undo.push(redis.hDel(KEYS.cracked(date), [`u:${userId}`]));
    undo.push(redis.hIncrBy(KEYS.cracked(date), `n:${crack}`, -1));
  }
  const first = play?.tries[0];
  if (first !== undefined) {
    // The first try fed the day's trouble spot: take it back out.
    const wrongByBand = feedbackFor(spec, decodeAttempt(first)).bands.map(
      (band) => band.wrong
    );
    undo.push(redis.hIncrBy(KEYS.first(date), 'players', -1));
    wrongByBand.forEach((wrong, i) => {
      if (wrong > 0) undo.push(redis.hIncrBy(KEYS.first(date), `b${i}`, -1));
    });
  }
  if (play?.done) {
    // Keep the day's stats honest: remove this play from them too.
    undo.push(redis.hIncrBy(KEYS.stats(date), 'players', -1));
    const last = play.tries[play.tries.length - 1];
    if (last !== undefined && feedbackFor(spec, decodeAttempt(last)).twin) {
      undo.push(redis.hIncrBy(KEYS.stats(date), `t${play.tries.length}`, -1));
    }
  }
  // The pinned comment follows the corrected numbers.
  if (first !== undefined || crack) undo.push(markThreadDirty(date));
  await Promise.all(undo);
};

// ---------- Streaks ----------

export const readStreak = async (userId: string): Promise<StreakState> => {
  const h = await redis.hGetAll(KEYS.user(userId));
  const int = (v: string | undefined): number =>
    v ? Number.parseInt(v, 10) || 0 : 0;
  if (!h.lastDate) return EMPTY_STREAK;
  return {
    lastDate: h.lastDate,
    current: int(h.current),
    best: int(h.best),
    freezes: int(h.freezes),
  };
};

export const saveStreak = async (
  userId: string,
  state: StreakState
): Promise<void> => {
  await Promise.all([
    redis.hSet(KEYS.user(userId), {
      lastDate: state.lastDate ?? '',
      current: String(state.current),
      best: String(state.best),
      freezes: String(state.freezes),
    }),
    redis.expire(KEYS.user(userId), USER_TTL_SECONDS),
  ]);
};

// ---------- Sharing ----------

/** True once per player and day: guards against double comments. */
export const claimShare = async (
  userId: string,
  date: string
): Promise<boolean> =>
  (await redis.hSetNX(KEYS.user(userId), `shared:${date}`, '1')) === 1;

export const releaseShare = async (
  userId: string,
  date: string
): Promise<void> => {
  await redis.hDel(KEYS.user(userId), [`shared:${date}`]);
};

export const hasShared = async (
  userId: string,
  date: string
): Promise<boolean> =>
  (await redis.hGet(KEYS.user(userId), `shared:${date}`)) === '1';

export const threadCommentId = async (
  postId: string
): Promise<string | undefined> => redis.hGet(KEYS.thread, postId);

export const setThreadComment = async (
  postId: string,
  commentId: string
): Promise<void> => {
  await redis.hSet(KEYS.thread, { [postId]: commentId });
};
