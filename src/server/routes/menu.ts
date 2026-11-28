import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/game';

export const menu = new Hono();

// Moderators can post today's Glint by hand (the scheduler also does it every day at 00:01 UTC).
menu.post('/post-create', async (c) => {
  try {
    const { id, created } = await createDailyPost();
    return c.json<UiResponse>({
      showToast: created ? "Posted today's Glint" : "Today's Glint is already up",
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${id.replace(/^t3_/, '')}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});
