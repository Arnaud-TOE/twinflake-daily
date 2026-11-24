import { context } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { Hono } from 'hono';

import { todayUtc } from '../../shared/puzzle/calendar.ts';
import { createPostFor, ensureDailyPost } from '../core/post.ts';

export const menu = new Hono();

const postUrl = (postId: string): string =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId}`;

/** Moderator fallback if the daily cron did not run: open or create today's post. */
menu.post('/daily-post', async (c) => {
  try {
    const post = await ensureDailyPost(todayUtc());
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (err) {
    console.error('Menu daily-post failed', err);
    return c.json<UiResponse>({ showToast: 'Could not create today’s post' }, 400);
  }
});

/** Moderator tool for testing: a fresh extra post playing today's flake. */
menu.post('/test-post', async (c) => {
  try {
    const post = await createPostFor(todayUtc());
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (err) {
    console.error('Menu test-post failed', err);
    return c.json<UiResponse>({ showToast: 'Could not create a test post' }, 400);
  }
});
