import { Hono } from 'hono';

import { todayUtc } from '../../shared/puzzle/calendar.ts';
import { ensureDailyPost } from '../core/post.ts';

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
