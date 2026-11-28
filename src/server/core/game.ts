import { redis, reddit, context } from '@devvit/web/server';
import { generate, trace, dayNumber, angleBin, perfectWindow, MIN_ANGLE, MAX_ANGLE, SHOTS_PER_DAY, DIFFICULTY_NAMES, weekdayIndex, dayDate, type Puzzle } from '../../shared/glint';
import type { Crowd, Me, Shot } from '../../shared/api';

// Redis keys
const K = {
  puzzle: (d: number) => `glint:puzzle:${d}`,
  windows: (d: number) => `glint:windows:${d}`,
  post: (d: number) => `glint:post:${d}`,
  postDay: (postId: string) => `glint:postday:${postId}`,
  shots: (d: number, u: string) => `glint:shots:${d}:${u}`,
  user: (u: string) => `glint:user:${u}`,
  stats: (d: number) => `glint:stats:${d}`,
  scores: (d: number) => `glint:scores:${d}`,
  spectrum: (d: number) => `glint:spectrum:${d}`,
};

export async function getPuzzle(day: number): Promise<Puzzle> {
  const cached = await redis.get(K.puzzle(day));
  if (cached) return JSON.parse(cached) as Puzzle;
  const p = generate(day);
  await redis.set(K.puzzle(day), JSON.stringify(p));
  return p;
}

/** Every angle range that lights all crystals, for the reveal after you finish. */
export async function getWindows(day: number, p: Puzzle): Promise<[number, number][]> {
  const cached = await redis.get(K.windows(day));
  if (cached) return JSON.parse(cached) as [number, number][];
  const all = p.crystals.length, step = 0.02, out: [number, number][] = [];
  let start = -1;
  for (let a = MIN_ANGLE; a <= MAX_ANGLE + 1e-9; a += step) {
    const ok = trace(p, a).lit.length === all;
    if (ok && start < 0) start = a;
    if ((!ok || a + step > MAX_ANGLE) && start >= 0) { out.push([round2(start), round2(ok ? a : a - step)]); start = -1; }
  }
  void perfectWindow; // (same sweep as the generator, kept explicit here for the reveal)
  await redis.set(K.windows(day), JSON.stringify(out));
  return out;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Which day a post plays. Posts made by the scheduler carry their day; anything else plays today. */
export async function dayForPost(postId: string | undefined): Promise<number> {
  if (postId) {
    const d = await redis.get(K.postDay(postId));
    if (d) return Number(d);
  }
  return dayNumber();
}

export async function createDailyPost(day = dayNumber()) {
  const existing = await redis.get(K.post(day));
  if (existing) return { id: existing, created: false };
  const date = dayDate(day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName!,
    title: `Glint #${day} · ${date} · ${DIFFICULTY_NAMES[weekdayIndex(day)]}`,
    postData: { day },
    textFallback: { text: `Glint #${day}: one beam of light, three shots. Open this post on new Reddit or the app to play.` },
  });
  await redis.set(K.post(day), post.id);
  await redis.set(K.postDay(post.id), String(day));
  await getPuzzle(day); // warm the cache
  return { id: post.id, created: true };
}

const emptyMe = (username: string | null): Me => ({ username, shots: [], done: false, best: 0, streak: 0, maxStreak: 0, played: 0, perfects: 0 });

export async function getMe(day: number, username: string | null, crystals: number): Promise<Me> {
  if (!username) return emptyMe(null);
  const [raw, u] = await Promise.all([redis.get(K.shots(day, username)), redis.hGetAll(K.user(username))]);
  const shots = raw ? (JSON.parse(raw) as Shot[]) : [];
  const best = shots.reduce((m, s) => Math.max(m, s.lit.length), 0);
  const today = dayNumber();
  // a streak only survives if you played today or yesterday
  const last = Number(u.lastDay ?? 0);
  const streak = last >= today - 1 ? Number(u.streak ?? 0) : 0;
  return {
    username,
    shots,
    done: shots.length >= SHOTS_PER_DAY || best === crystals,
    best,
    streak,
    maxStreak: Number(u.maxStreak ?? 0),
    played: Number(u.played ?? 0),
    perfects: Number(u.perfects ?? 0),
  };
}

export async function getCrowd(day: number, p: Puzzle): Promise<Crowd> {
  const [stats, scores, spec, windows] = await Promise.all([
    redis.hGetAll(K.stats(day)), redis.hGetAll(K.scores(day)), redis.hGetAll(K.spectrum(day)), getWindows(day, p),
  ]);
  const spectrum: Record<string, [number, number]> = {};
  for (const [k, v] of Object.entries(spec)) {
    const [bin, field] = k.split(':');
    if (!bin) continue;
    const entry = spectrum[bin] ?? [0, 0];
    entry[field === 's' ? 1 : 0] = Number(v);
    spectrum[bin] = entry;
  }
  return {
    players: Number(stats.players ?? 0),
    perfect: Number(stats.perfect ?? 0),
    firstShotPerfect: Number(stats.first ?? 0),
    scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Number(v)])),
    spectrum,
    windows,
  };
}

export const playersSoFar = async (day: number) => Number((await redis.hGet(K.stats(day), 'players')) ?? 0);

/** Record a shot (verified on the server). When the player finishes, fold them into the crowd and their streak. */
export async function takeShot(day: number, username: string, p: Puzzle, angle: number) {
  const me = await getMe(day, username, p.crystals.length);
  if (me.done) throw new Error("You've already finished today's Glint.");
  const t = trace(p, angle);
  const shot: Shot = { angle: round2(angle), lit: t.lit, points: t.points.map((q) => ({ x: round2(q.x), y: round2(q.y) })) };
  const shots = [...me.shots, shot];
  await redis.set(K.shots(day, username), JSON.stringify(shots));
  const after = await getMe(day, username, p.crystals.length);
  if (after.done) await finish(day, username, p, shots, after.best);
  return { shot, me: await getMe(day, username, p.crystals.length) };
}

async function finish(day: number, username: string, p: Puzzle, shots: Shot[], best: number) {
  const perfect = best === p.crystals.length;
  const bestShot = shots.find((s) => s.lit.length === best) ?? shots[0];
  if (!bestShot) return;
  const bin = angleBin(bestShot.angle);
  await Promise.all([
    redis.hIncrBy(K.stats(day), 'players', 1),
    perfect ? redis.hIncrBy(K.stats(day), 'perfect', 1) : Promise.resolve(0),
    perfect && shots.length === 1 ? redis.hIncrBy(K.stats(day), 'first', 1) : Promise.resolve(0),
    redis.hIncrBy(K.scores(day), String(best), 1),
    redis.hIncrBy(K.spectrum(day), `${bin}:n`, 1),
    redis.hIncrBy(K.spectrum(day), `${bin}:s`, best),
  ]);
  // Streaks count today's puzzle only; archive days still count toward totals.
  const u = await redis.hGetAll(K.user(username));
  const today = dayNumber();
  const update: Record<string, string> = {
    played: String(Number(u.played ?? 0) + 1),
    perfects: String(Number(u.perfects ?? 0) + (perfect ? 1 : 0)),
  };
  if (day === today) {
    const last = Number(u.lastDay ?? 0);
    const streak = last === today ? Number(u.streak ?? 1) : last === today - 1 ? Number(u.streak ?? 0) + 1 : 1;
    update.streak = String(streak);
    update.lastDay = String(today);
    update.maxStreak = String(Math.max(streak, Number(u.maxStreak ?? 0)));
  }
  await redis.hSet(K.user(username), update);
}

export async function setStreakFlair(username: string, streak: number, perfects: number) {
  const text = streak >= 2 ? `✨ ${streak}-day glint streak` : `✨ ${perfects} perfect glint${perfects === 1 ? '' : 's'}`;
  await reddit.setUserFlair({ subredditName: context.subredditName!, username, text, backgroundColor: '#1f1a3d', textColor: 'light' });
  return text;
}
