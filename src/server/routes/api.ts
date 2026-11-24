import { context, reddit } from '@devvit/web/server';
import { Hono } from 'hono';

import type { ErrorResponse, TodayResponse, TryRequest, TryResponse } from '../../shared/api.ts';
import { dayFor, puzzleTitle, shortLabel, todayUtc, weekdayName } from '../../shared/puzzle/calendar.ts';
import { explain } from '../../shared/puzzle/explain.ts';
import { feedbackFor, isValidAttempt } from '../../shared/puzzle/feedback.ts';
import { publicOf } from '../../shared/puzzle/rules.ts';
import {
  MAX_TRIES,
  myDay,
  postDate,
  rankOf,
  readPlay,
  readStats,
  recordTry,
  rememberPost,
} from '../core/store.ts';

export const api = new Hono();

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The day a post plays: stored at creation, else today (and remembered). */
const resolveDate = async (): Promise<string> => {
  const { postId, postData } = context;
  const fromData = postData && typeof postData.date === 'string' ? postData.date : undefined;
  if (postId) {
    const stored = await postDate(postId);
    if (stored) return stored;
    const date = fromData && DATE_PATTERN.test(fromData) ? fromData : todayUtc();
    await rememberPost(postId, date);
    return date;
  }
  return fromData && DATE_PATTERN.test(fromData) ? fromData : todayUtc();
};

const error = (message: string): ErrorResponse => ({ type: 'error', message });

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
    log: (route: string): void => console.log(`[timing] ${route} total=${Date.now() - t0}ms ${marks.join(' ')}`),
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
    const [username, play, stats] = await Promise.all([
      userId ? reddit.getCurrentUsername() : Promise.resolve(undefined),
      userId ? readPlay(date, userId) : Promise.resolve(null),
      readStats(date),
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
      weekday: weekdayName(date),
      maxTries: MAX_TRIES,
      flake: publicOf(day.spec),
      me: myDay(day.spec, play, { loggedIn: Boolean(userId), username: username ?? null, rank }),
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
        },
        stats: await readStats(date),
      });
    }

    const recorded = await recordTry(day.spec, date, userId, attempt, elapsedMs);
    t.mark('record');
    if (!recorded.ok) return c.json(error('You already finished today’s flake.'), 409);
    const [username, stats, rank] = await Promise.all([
      reddit.getCurrentUsername(),
      readStats(date),
      recorded.play.done ? rankOf(date, userId) : Promise.resolve(null),
    ]);
    t.mark('reads');
    t.log('POST /try');
    return c.json<TryResponse>({
      type: 'try',
      feedback: recorded.feedback,
      me: myDay(day.spec, recorded.play, { loggedIn: true, username: username ?? null, rank }),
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
    if (typeof body === 'object' && body !== null && 'name' in body && 'ms' in body) {
      const name = typeof body.name === 'string' ? body.name.slice(0, 32) : 'unknown';
      const ms = typeof body.ms === 'number' && Number.isFinite(body.ms) ? Math.round(body.ms) : -1;
      console.log(`[client] ${name}=${ms}ms`);
    }
  } catch {
    // Metrics are best effort.
  }
  return c.json({ type: 'ok' });
});
