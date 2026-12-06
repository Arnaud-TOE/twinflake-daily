import { Hono } from 'hono';

import { addDays } from '../../shared/puzzle/generate.ts';
import { todayUtc } from '../../shared/puzzle/calendar.ts';
import { snowfallText } from '../../shared/snowfall.ts';
import { ensureDailyPost, refreshThread } from '../core/post.ts';
import { officialPostId, readStats, takeThreadDirty } from '../core/store.ts';

const isPostId = (id: string): id is `t3_${string}` => id.startsWith('t3_');

export const cron = new Hono();

/** Runs at 00:00 UTC: post today's flake (idempotent). */
cron.post('/daily-post', async (c) => {
  try {
    const post = await ensureDailyPost(todayUtc());
    console.log(`Daily post ${post.id} (created: ${post.created})`);
    return c.json({ status: 'ok', postId: post.id }, 200);
  } catch (err) {
    console.error('Daily post cron failed', err);
    return c.json({ status: 'error' }, 500);
  }
});

/**
 * Safety net for a skipped midnight run (2026-12-04 got no daily post and no
 * log line at all): post today's flake if it is still missing.
 */
const catchUpDailyPost = async (today: string): Promise<void> => {
  const now = new Date();
  // The first minutes belong to the midnight job itself.
  if (now.getUTCHours() === 0 && now.getUTCMinutes() < 5) return;
  try {
    const post = await ensureDailyPost(today);
    if (post.created)
      console.log(`Daily post ${post.id} (created: true, catch-up)`);
  } catch (err) {
    console.error('Daily post catch-up failed', err);
  }
};

/**
 * Every 10 minutes: make sure today's flake is posted; then, if players
 * finished or answered since the last run, rewrite that day's pinned comment
 * with the community's numbers.
 */
cron.post('/snowfall', async (c) => {
  const today = todayUtc();
  await catchUpDailyPost(today);
  const refreshed: string[] = [];
  for (const date of [today, addDays(today, -1)]) {
    try {
      if (!(await takeThreadDirty(date))) continue;
      const postId = await officialPostId(date);
      if (!postId || !isPostId(postId)) continue;
      const stats = await readStats(date);
      if (await refreshThread(postId, snowfallText(stats)))
        refreshed.push(date);
    } catch (err) {
      console.error(`Snowfall refresh failed for ${date}`, err);
    }
  }
  if (refreshed.length > 0) console.log(`[snowfall] ${refreshed.join(', ')}`);
  return c.json({ status: 'ok', refreshed }, 200);
});
