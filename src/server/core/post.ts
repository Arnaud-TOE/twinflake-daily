import { reddit } from '@devvit/web/server';

import { puzzleTitle } from '../../shared/puzzle/calendar.ts';
import {
  claimDayPost,
  officialPostId,
  releaseDayPost,
  rememberPost,
  setOfficialPost,
} from './store.ts';

const TEXT_FALLBACK =
  'Twinflake is a daily snowflake puzzle. Frost hides some rings of today’s flake; ' +
  'the ring after the frost gives them away. Grow its twin in three tries. ' +
  'Open this post in the Reddit app or on new Reddit to play.';

/** Create a Twinflake post for a given day (no idempotency: use ensureDailyPost). */
export const createPostFor = async (date: string): Promise<{ id: string }> => {
  const post = await reddit.submitCustomPost({
    title: puzzleTitle(date),
    postData: { date },
    textFallback: { text: TEXT_FALLBACK },
  });
  await rememberPost(post.id, date);
  return { id: post.id };
};

/**
 * Make sure the day's official post exists, creating it at most once even if
 * the cron job or the install trigger fires twice.
 */
export const ensureDailyPost = async (date: string): Promise<{ id: string; created: boolean }> => {
  const existing = await officialPostId(date);
  if (existing) return { id: existing, created: false };
  if (!(await claimDayPost(date))) {
    const raced = await officialPostId(date);
    if (raced) return { id: raced, created: false };
    throw new Error(`Daily post for ${date} is being created by another call`);
  }
  try {
    const post = await createPostFor(date);
    await setOfficialPost(date, post.id);
    return { id: post.id, created: true };
  } catch (error) {
    await releaseDayPost(date);
    throw error;
  }
};
