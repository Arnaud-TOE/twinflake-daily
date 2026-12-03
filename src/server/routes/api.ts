import { context, reddit } from '@devvit/web/server';
import { Hono } from 'hono';

import { CRACK_PHRASE, isCrackKey } from '../../shared/cracked.ts';
import type {
  CrackedResponse,
  ErrorResponse,
  FlairResponse,
  JoinResponse,
  ShareResponse,
  TodayResponse,
  TryRequest,
  TryResponse,
} from '../../shared/api.ts';
import {
  dayFor,
  puzzleNumber,
  puzzleTitle,
  shortLabel,
  todayUtc,
  weekdayName,
} from '../../shared/puzzle/calendar.ts';
import { explain } from '../../shared/puzzle/explain.ts';
import { feedbackFor, isValidAttempt } from '../../shared/puzzle/feedback.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import { cleanNote, shareText } from '../../shared/share.ts';
import { applyDay, liveStreak, type StreakState } from '../../shared/streak.ts';
import {
  MAX_TRIES,
  claimShare,
  decodeAttempt,
  hasShared,
  markThreadDirty,
  myCrack,
  myDay,
  postDate,
  rankOf,
  readPlay,
  readStats,
  readStreak,
  recordTry,
  recordFirstTry,
  releaseShare,
  rememberPost,
  saveStreak,
  setCrack,
} from '../core/store.ts';
import { ensureThread } from '../core/post.ts';

export const api = new Hono();

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The day a post plays: stored at creation, else today (and remembered). */
const resolveDate = async (): Promise<string> => {
  const { postId, postData } = context;
  const fromData =
    postData && typeof postData.date === 'string' ? postData.date : undefined;
  if (postId) {
    const stored = await postDate(postId);
    if (stored) return stored;
    const date =
      fromData && DATE_PATTERN.test(fromData) ? fromData : todayUtc();
    await rememberPost(postId, date);
    return date;
  }
  return fromData && DATE_PATTERN.test(fromData) ? fromData : todayUtc();
};

const error = (message: string): ErrorResponse => ({ type: 'error', message });

const streakView = (state: StreakState, today: string) => ({
  current: liveStreak(state, today),
  best: state.best,
  freezes: state.freezes,
});

const timer = () => {
  const t0 = Date.now();
  const marks: string[] = [];
  let last = t0;
  return {
    mark: (label: string): void => {
      const now = Date.now();
      marks.push(`${label}=${now - last}ms`);
      last = now;
    },
    log: (route: string): void =>
      console.log(
        `[timing] ${route} total=${Date.now() - t0}ms ${marks.join(' ')}`
      ),
  };
};

api.get('/today', async (c) => {
  const t = timer();
  try {
    const date = await resolveDate();
    t.mark('date');
    const day = dayFor(date);
    t.mark('flake');
    const { userId } = context;
    const [username, play, stats, streak, shared, cracked] = await Promise.all([
      userId ? reddit.getCurrentUsername() : Promise.resolve(undefined),
      userId ? readPlay(date, userId) : Promise.resolve(null),
      readStats(date),
      userId ? readStreak(userId) : Promise.resolve(null),
      userId ? hasShared(userId, date) : Promise.resolve(false),
      userId ? myCrack(date, userId) : Promise.resolve(null),
    ]);
    t.mark('reads');
    const rank = userId && play?.done ? await rankOf(date, userId) : null;
    t.mark('rank');
    t.log('GET /today');
    return c.json<TodayResponse>({
      type: 'today',
      date,
      title: puzzleTitle(date),
      label: shortLabel(date),
      number: puzzleNumber(date),
      weekday: weekdayName(date),
      maxTries: MAX_TRIES,
      flake: publicOf(day.spec),
      me: myDay(day.spec, play, {
        loggedIn: Boolean(userId),
        username: username ?? null,
        rank,
        streak: streak ? streakView(streak, todayUtc()) : null,
        shared,
        cracked,
      }),
      stats,
    });
  } catch (err) {
    console.error('GET /api/today failed', err);
    return c.json(error('Could not load today’s flake.'), 500);
  }
});

api.post('/try', async (c) => {
  const t = timer();
  let body: Partial<TryRequest>;
  try {
    body = await c.req.json<Partial<TryRequest>>();
  } catch {
    return c.json(error('Invalid request.'), 400);
  }
  try {
    const date = await resolveDate();
    t.mark('date');
    const day = dayFor(date);
    t.mark('flake');
    const attempt: unknown[] = Array.isArray(body.attempt) ? body.attempt : [];
    if (!isValidAttempt(attempt, day.spec.n)) {
      return c.json(error(`A try needs exactly ${day.spec.n} rings.`), 400);
    }
    const elapsedMs = typeof body.elapsedMs === 'number' ? body.elapsedMs : 0;
    const { userId } = context;

    if (!userId) {
      // Logged-out play: judged, never stored or ranked.
      const feedback = feedbackFor(day.spec, attempt);
      const tryNumber = typeof body.tryNumber === 'number' ? body.tryNumber : 1;
      const done = feedback.twin || tryNumber >= MAX_TRIES;
      return c.json<TryResponse>({
        type: 'try',
        feedback,
        me: {
          loggedIn: false,
          username: null,
          tries: [],
          done,
          answer: done ? [...day.spec.seq] : null,
          why: done ? explain(day.spec) : null,
          rank: null,
          streak: null,
          shared: false,
          cracked: null,
        },
        stats: await readStats(date),
      });
    }

    const [recorded, username] = await Promise.all([
      recordTry(day.spec, date, userId, attempt, elapsedMs),
      reddit.getCurrentUsername(),
    ]);
    t.mark('record');
    if (!recorded.ok)
      return c.json(error('You already finished today’s flake.'), 409);
    // The day's trouble spot: which bands people miss on their first try.
    const firstTry =
      recorded.play.tries.length === 1
        ? recordFirstTry(
            date,
            recorded.feedback.bands.map((band) => band.wrong)
          )
        : Promise.resolve();
    // The pinned comment shows the day's numbers once someone finishes.
    await Promise.all([
      firstTry,
      recorded.play.done ? markThreadDirty(date) : Promise.resolve(),
    ]);
    // A finished daily (played on its own day) extends the streak.
    let streak = await readStreak(userId);
    if (recorded.play.done && date === todayUtc()) {
      streak = applyDay(streak, date).state;
      await saveStreak(userId, streak);
    }
    const [stats, rank, shared, cracked] = await Promise.all([
      readStats(date),
      recorded.play.done ? rankOf(date, userId) : Promise.resolve(null),
      hasShared(userId, date),
      myCrack(date, userId),
    ]);
    t.mark('reads');
    t.log('POST /try');
    return c.json<TryResponse>({
      type: 'try',
      feedback: recorded.feedback,
      me: myDay(day.spec, recorded.play, {
        loggedIn: true,
        username: username ?? null,
        rank,
        streak: streakView(streak, todayUtc()),
        shared,
        cracked,
      }),
      stats,
    });
  } catch (err) {
    console.error('POST /api/try failed', err);
    return c.json(error('Could not judge this try.'), 500);
  }
});

/** Warm-up call: wakes a cold server before the player taps Grow. */
api.get('/ping', (c) => c.json({ type: 'pong' }));

/** Client-measured round trips, logged for performance tuning (no personal data). */
api.post('/metric', async (c) => {
  try {
    const body: unknown = await c.req.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      'name' in body &&
      'ms' in body
    ) {
      const name =
        typeof body.name === 'string' ? body.name.slice(0, 32) : 'unknown';
      const ms =
        typeof body.ms === 'number' && Number.isFinite(body.ms)
          ? Math.round(body.ms)
          : -1;
      console.log(`[client] ${name}=${ms}ms`);
    }
  } catch {
    // Metrics are best effort.
  }
  return c.json({ type: 'ok' });
});

/** Post the player's spoiler-free result as a reply to the pinned comment (explicit button). */
api.post('/share', async (c) => {
  const { userId, postId } = context;
  if (!userId || !postId)
    return c.json(error('Log in to share your result.'), 401);
  let note: string | null = null;
  try {
    const body: unknown = await c.req.json();
    note =
      typeof body === 'object' && body !== null && 'note' in body
        ? cleanNote(body.note)
        : null;
  } catch {
    // No body: share without a note.
  }
  const date = await resolveDate();
  try {
    const day = dayFor(date);
    const play = await readPlay(date, userId);
    if (!play?.done) return c.json(error('Finish today’s flake first.'), 400);
    if (!(await claimShare(userId, date))) {
      return c.json(error('You already shared today’s result.'), 409);
    }
    try {
      const [username, streak, threadId, cracked] = await Promise.all([
        reddit.getCurrentUsername(),
        readStreak(userId),
        ensureThread(postId),
        myCrack(date, userId),
      ]);
      const frosted = publicOf(day.spec).rings.flatMap((glyph, i) =>
        glyph === null ? [i] : []
      );
      const text = shareText({
        title: puzzleTitle(date),
        attempts: play.tries.map(decodeAttempt),
        answer: day.spec.seq,
        frosted,
        maxTries: MAX_TRIES,
        streak: liveStreak(streak, todayUtc()),
        username: username ?? 'someone',
        crackedWith: cracked ? CRACK_PHRASE[cracked] : null,
        note,
      });
      await reddit.submitComment({ id: threadId, text, runAs: 'USER' });
      console.log(`[share] ok ${date}`);
      return c.json<ShareResponse>({ type: 'shared' });
    } catch (err) {
      await releaseShare(userId, date);
      throw err;
    }
  } catch (err) {
    console.error('POST /api/share failed', err);
    return c.json(error('Could not post your result. Try again.'), 500);
  }
});

/** Opt-in user flair showing the streak (explicit button). */
api.post('/flair', async (c) => {
  const { userId, subredditName } = context;
  if (!userId || !subredditName)
    return c.json(error('Log in to wear your streak.'), 401);
  try {
    const [username, state] = await Promise.all([
      reddit.getCurrentUsername(),
      readStreak(userId),
    ]);
    const current = liveStreak(state, todayUtc());
    if (!username || current < 1)
      return c.json(error('Grow a flake first to start a streak.'), 400);
    const text = current === 1 ? '❄ 1-day streak' : `❄ ${current}-day streak`;
    await reddit.setUserFlair({
      subredditName,
      username,
      text,
      backgroundColor: '#14293a',
      textColor: 'light',
    });
    console.log(`[flair] ok ${current}`);
    return c.json<FlairResponse>({ type: 'flair', text });
  } catch (err) {
    console.error('POST /api/flair failed', err);
    return c.json(error('Could not set your flair.'), 500);
  }
});

/** "What cracked it?": one answer per player and day, once they are done. */
api.post('/cracked', async (c) => {
  const { userId } = context;
  if (!userId) return c.json(error('Log in to answer.'), 401);
  let key: unknown;
  try {
    const body: unknown = await c.req.json();
    key =
      typeof body === 'object' && body !== null && 'key' in body
        ? body.key
        : undefined;
  } catch {
    return c.json(error('Invalid request.'), 400);
  }
  if (!isCrackKey(key)) return c.json(error('Unknown answer.'), 400);
  try {
    const date = await resolveDate();
    const play = await readPlay(date, userId);
    if (!play?.done) return c.json(error('Finish today’s flake first.'), 400);
    if (await setCrack(date, userId, key)) await markThreadDirty(date);
    const [stats, cracked] = await Promise.all([
      readStats(date),
      myCrack(date, userId),
    ]);
    console.log(`[cracked] ${cracked ?? key}`);
    return c.json<CrackedResponse>({
      type: 'cracked',
      cracked: cracked ?? key,
      stats,
    });
  } catch (err) {
    console.error('POST /api/cracked failed', err);
    return c.json(error('Could not save your answer.'), 500);
  }
});

/** Explicit "Join" button on the result card: tomorrow's flake in the feed. */
api.post('/join', async (c) => {
  const { userId, subredditName } = context;
  if (!userId || !subredditName)
    return c.json(error('Log in to join the community.'), 401);
  try {
    await reddit.subscribeToCurrentSubreddit();
    console.log('[join] ok');
    return c.json<JoinResponse>({ type: 'join', subredditName, joined: true });
  } catch (err) {
    // Until Reddit approves the app's user actions, subscribing for the
    // player is refused: the client sends them to the community's own Join.
    if (String(err).includes('permission not granted')) {
      console.log('[join] not approved: opening the community');
      return c.json<JoinResponse>({
        type: 'join',
        subredditName,
        joined: false,
      });
    }
    console.error('POST /api/join failed', err);
    return c.json(error('Could not join. Try again.'), 500);
  }
});
