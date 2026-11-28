import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { createDailyPost } from '../core/game';

export const triggers = new Hono();

// Installing Glint posts today's puzzle straight away.
triggers.post('/on-app-install', async (c) => {
  try {
    const { id } = await createDailyPost();
    return c.json<TriggerResponse>({ status: 'success', message: `Posted today's Glint (${id})` });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});
