import type { TriggerResponse } from '@devvit/web/shared';
import { Hono } from 'hono';

import { todayUtc } from '../../shared/puzzle/calendar.ts';
import { ensureDailyPost } from '../core/post.ts';
import { forgetPost } from '../core/store.ts';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const post = await ensureDailyPost(todayUtc());
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Today's post: ${post.id} (created: ${post.created})`,
      },
      200
    );
  } catch (err) {
    console.error('onAppInstall failed', err);
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Failed to create post' },
      400
    );
  }
});

/** Purge data linked to a deleted post (Devvit data rules). */
triggers.post('/on-post-delete', async (c) => {
  try {
    const body: unknown = await c.req.json();
    const postId =
      typeof body === 'object' &&
      body !== null &&
      'postId' in body &&
      typeof body.postId === 'string'
        ? body.postId
        : undefined;
    if (postId) await forgetPost(postId);
    return c.json<TriggerResponse>({ status: 'success', message: 'ok' }, 200);
  } catch (err) {
    console.error('onPostDelete failed', err);
    return c.json<TriggerResponse>({ status: 'error', message: 'failed' }, 400);
  }
});
