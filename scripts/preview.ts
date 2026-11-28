// Local preview: serves the built client and fakes the /api routes with an in-memory store,
// using the same shared engine as the real server. Not used on Reddit.
//   npm run build && node --experimental-strip-types scripts/preview.ts   →  http://localhost:5199/game.html
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { generate, toPublic, trace, dayNumber, angleBin, SHOTS_PER_DAY, MIN_ANGLE, MAX_ANGLE } from '../src/shared/glint.ts';

const day = Number(process.env.DAY ?? dayNumber());
const puz = generate(day);
const shots: { angle: number; lit: number[]; points: { x: number; y: number }[] }[] = [];
// pretend a crowd already played, clustered around near-misses and the solution
const spectrum: Record<string, [number, number]> = {};
const scores: Record<string, number> = {};
let players = 0, perfect = 0;
for (let i = 0; i < 140; i++) {
  const a = Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, puz.solution + (Math.random() - 0.5) * (i % 3 ? 26 : 5)));
  const s = trace(puz, a).lit.length;
  const b = String(angleBin(a));
  spectrum[b] = [(spectrum[b]?.[0] ?? 0) + 1, (spectrum[b]?.[1] ?? 0) + s];
  scores[s] = (scores[s] ?? 0) + 1;
  players++; if (s === puz.crystals.length) perfect++;
}
const windows: [number, number][] = [];
{ let st = -1; for (let a = MIN_ANGLE; a <= MAX_ANGLE; a += 0.02) { const ok = trace(puz, a).lit.length === puz.crystals.length; if (ok && st < 0) st = a; if (!ok && st >= 0) { windows.push([st, a - 0.02]); st = -1; } } }

const me = () => {
  const best = Math.max(0, ...shots.map((s) => s.lit.length));
  const done = shots.length >= SHOTS_PER_DAY || best === puz.crystals.length;
  return { username: 'preview_user', shots, done, best, streak: done ? 4 : 3, maxStreak: 6, played: 12, perfects: 5 };
};
const crowd = () => ({ players, perfect, firstShotPerfect: 9, scores, spectrum, windows });
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json' };

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const json = (o: unknown, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (url.pathname === '/api/init') return json({ type: 'init', day, today: dayNumber(), puzzle: toPublic(puz), me: me(), crowd: me().done ? crowd() : null, playersSoFar: players });
  if (url.pathname === '/api/shot') {
    let body = ''; for await (const c of req) body += c;
    const angle = Number(JSON.parse(body).angle);
    if (me().done) return json({ status: 'error', message: 'Already finished' }, 400);
    const t = trace(puz, angle);
    shots.push({ angle, lit: t.lit, points: t.points });
    return json({ type: 'shot', shot: shots.at(-1), me: me(), crowd: me().done ? crowd() : null });
  }
  if (url.pathname === '/api/reset') { shots.length = 0; return json({ ok: true }); }
  if (url.pathname === '/api/solution') return json({ solution: puz.solution, window: puz.perfectWindow });
  try {
    const file = join('dist/client', url.pathname === '/' ? 'game.html' : url.pathname);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(5199, () => console.log(`Glint #${day} preview on http://localhost:5199/game.html (solution ${puz.solution.toFixed(2)}°)`));
