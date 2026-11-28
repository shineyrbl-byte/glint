import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { toPublic, dayNumber, MIN_ANGLE, MAX_ANGLE } from '../../shared/glint';
import type { ErrorResponse, FlairResponse, InitResponse, ShotRequest, ShotResponse } from '../../shared/api';
import { dayForPost, getCrowd, getMe, getPuzzle, playersSoFar, setStreakFlair, takeShot } from '../core/game';

export const api = new Hono();

const fail = (message: string) => ({ status: 'error' as const, message });

api.get('/init', async (c) => {
  try {
    const day = await dayForPost(context.postId);
    const [puzzle, username] = await Promise.all([getPuzzle(day), reddit.getCurrentUsername()]);
    const me = await getMe(day, username ?? null, puzzle.crystals.length);
    return c.json<InitResponse>({
      type: 'init',
      day,
      today: dayNumber(),
      puzzle: toPublic(puzzle),
      me,
      crowd: me.done ? await getCrowd(day, puzzle) : null,
      playersSoFar: await playersSoFar(day),
    });
  } catch (e) {
    console.error('init failed', e);
    return c.json<ErrorResponse>(fail('Could not load today’s Glint.'), 500);
  }
});

api.post('/shot', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<ErrorResponse>(fail('Log in to take your shot.'), 401);
  const body = await c.req.json<ShotRequest>().catch(() => null);
  const angle = Number(body?.angle);
  if (!Number.isFinite(angle) || angle < MIN_ANGLE || angle > MAX_ANGLE) return c.json<ErrorResponse>(fail('That angle is off the board.'), 400);
  try {
    const day = await dayForPost(context.postId);
    const puzzle = await getPuzzle(day);
    const { shot, me } = await takeShot(day, username, puzzle, angle);
    return c.json<ShotResponse>({ type: 'shot', shot, me, crowd: me.done ? await getCrowd(day, puzzle) : null });
  } catch (e) {
    return c.json<ErrorResponse>(fail(e instanceof Error ? e.message : 'Shot failed.'), 400);
  }
});

api.post('/flair', async (c) => {
  const username = await reddit.getCurrentUsername();
  if (!username) return c.json<ErrorResponse>(fail('Log in first.'), 401);
  try {
    const day = await dayForPost(context.postId);
    const puzzle = await getPuzzle(day);
    const me = await getMe(day, username, puzzle.crystals.length);
    const text = await setStreakFlair(username, me.streak, me.perfects);
    return c.json<FlairResponse>({ type: 'flair', ok: true, text });
  } catch (e) {
    console.error('flair failed', e);
    return c.json<ErrorResponse>(fail('Could not set flair here.'), 400);
  }
});
