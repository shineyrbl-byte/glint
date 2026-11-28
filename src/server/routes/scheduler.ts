import { Hono } from 'hono';
import { createDailyPost } from '../core/game';

export const schedulerRoutes = new Hono();

// Runs every day at 00:01 UTC: a fresh Glint post for the new day.
schedulerRoutes.post('/daily-post', async (c) => {
  try {
    const { id, created } = await createDailyPost();
    console.log(created ? `Posted daily Glint ${id}` : `Daily Glint already existed (${id})`);
    return c.json({ status: 'success' });
  } catch (error) {
    console.error('daily post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
