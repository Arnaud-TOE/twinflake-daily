import { context } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { Hono } from 'hono';

import { dayFor, todayUtc } from '../../shared/puzzle/calendar.ts';
import { createPostFor, ensureDailyPost } from '../core/post.ts';
import { resetPlay } from '../core/store.ts';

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
    return c.json<UiResponse>(
      { showToast: 'Could not create today’s post' },
      400
    );
  }
});

/** Moderator tool for testing: a fresh extra post playing today's flake. */
menu.post('/test-post', async (c) => {
  try {
    const post = await createPostFor(todayUtc());
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (err) {
    console.error('Menu test-post failed', err);
    return c.json<UiResponse>(
      { showToast: 'Could not create a test post' },
      400
    );
  }
});

/** Moderator testing tool: replay today's flake from scratch. */
menu.post('/reset-me', async (c) => {
  const { userId } = context;
  if (!userId) return c.json<UiResponse>({ showToast: 'Log in first' }, 200);
  try {
    const date = todayUtc();
    await resetPlay(dayFor(date).spec, date, userId);
    return c.json<UiResponse>(
      { showToast: 'Your play for today was reset. Refresh the post.' },
      200
    );
  } catch (err) {
    console.error('Menu reset-me failed', err);
    return c.json<UiResponse>({ showToast: 'Could not reset your play' }, 400);
  }
});
