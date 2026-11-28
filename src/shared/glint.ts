// Glint's puzzle engine: daily board generation, beam tracing and scoring.
// Pure and deterministic, shared by the server (generates and verifies) and the client (draws and previews).

export const W = 100;
export const H = 150;
export const MIN_ANGLE = 12;
export const MAX_ANGLE = 168;
export const SHOTS_PER_DAY = 3;
const MAX_BOUNCES = 16;
const CRYSTAL_R = 3.2;
const EPS = 1e-7;

export type Pt = { x: number; y: number };
export type Seg = { a: Pt; b: Pt };
export type Mirror = Seg & { kind: 'mirror' };
export type Wall = Seg & { kind: 'wall' };
export type Crystal = Pt & { r: number };

export type Puzzle = {
  day: number;
  seed: number;
  difficulty: number; // 0 (Mon, gentle) … 6 (Sun, fiendish)
  emitter: Pt;
  mirrors: Mirror[];
  walls: Wall[];
  crystals: Crystal[];
  perfectWindow: number; // total degrees of aim that light every crystal
  solution: number; // one perfect angle (kept server-side)
};

export type PublicPuzzle = Omit<Puzzle, 'solution' | 'seed'>;

export type Trace = {
  points: Pt[]; // the beam's path, emitter first
  lit: number[]; // indices of crystals lit, in the order the beam reached them
  bounces: number;
};

// ---------- days ----------

const EPOCH = Date.UTC(2026, 10, 1); // Glint #1 = 1 Nov 2026 (UTC)
export const dayNumber = (ms: number = Date.now()) => Math.floor((ms - EPOCH) / 86_400_000) + 1;
export const dayDate = (day: number) => new Date(EPOCH + (day - 1) * 86_400_000);
/** 0 = Monday … 6 = Sunday, so difficulty climbs through the week. */
export const weekdayIndex = (day: number) => (dayDate(day).getUTCDay() + 6) % 7;
export const DIFFICULTY_NAMES = ['Gentle', 'Easy', 'Steady', 'Tricky', 'Sharp', 'Hard', 'Fiendish'];

// ---------- random ----------

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- geometry ----------

const dirOf = (deg: number): Pt => ({ x: Math.cos((deg * Math.PI) / 180), y: -Math.sin((deg * Math.PI) / 180) });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;

/** Distance along a ray (p + t·d) to a segment, or Infinity. */
function raySeg(p: Pt, d: Pt, s: Seg): number {
  const ex = s.b.x - s.a.x, ey = s.b.y - s.a.y;
  const den = d.x * ey - d.y * ex;
  if (Math.abs(den) < 1e-12) return Infinity;
  const qx = s.a.x - p.x, qy = s.a.y - p.y;
  const t = (qx * ey - qy * ex) / den;
  const u = (qx * d.y - qy * d.x) / den;
  return t > EPS && u >= -1e-9 && u <= 1 + 1e-9 ? t : Infinity;
}

/** Entry distance of a ray into a circle within [0, maxT], or Infinity. */
function rayCircle(p: Pt, d: Pt, c: Crystal, maxT: number): number {
  const fx = p.x - c.x, fy = p.y - c.y;
  const b = fx * d.x + fy * d.y;
  const cc = fx * fx + fy * fy - c.r * c.r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  const t0 = -b - s, t1 = -b + s;
  if (t1 < 0 || t0 > maxT) return Infinity;
  return Math.max(t0, 0);
}

const EDGES: Seg[] = [
  { a: { x: 0, y: 0 }, b: { x: W, y: 0 } },
  { a: { x: W, y: 0 }, b: { x: W, y: H } },
  { a: { x: W, y: H }, b: { x: 0, y: H } },
  { a: { x: 0, y: H }, b: { x: 0, y: 0 } },
];

/** Follow the beam: mirrors reflect, walls and the board edge stop it, crystals light up as it passes. */
export function trace(puz: Pick<Puzzle, 'emitter' | 'mirrors' | 'walls' | 'crystals'>, angleDeg: number): Trace {
  let p = { ...puz.emitter };
  let d = dirOf(angleDeg);
  const points: Pt[] = [{ ...p }];
  const lit: number[] = [];
  const litSet = new Set<number>();
  let bounces = 0;
  for (let step = 0; step <= MAX_BOUNCES; step++) {
    let best = Infinity, hit: Seg | null = null, mirror = false;
    for (const m of puz.mirrors) { const t = raySeg(p, d, m); if (t < best) { best = t; hit = m; mirror = true; } }
    for (const w of puz.walls) { const t = raySeg(p, d, w); if (t < best) { best = t; hit = w; mirror = false; } }
    for (const e of EDGES) { const t = raySeg(p, d, e); if (t < best) { best = t; hit = e; mirror = false; } }
    if (!isFinite(best)) break;
    // crystals along this segment, nearest first
    const along: [number, number][] = [];
    puz.crystals.forEach((c, i) => {
      if (litSet.has(i)) return;
      const t = rayCircle(p, d, c, best);
      if (isFinite(t)) along.push([t, i]);
    });
    along.sort((a, b) => a[0] - b[0]).forEach(([, i]) => { litSet.add(i); lit.push(i); });
    const q = { x: p.x + d.x * best, y: p.y + d.y * best };
    points.push(q);
    if (!mirror || !hit) break;
    const ex = hit.b.x - hit.a.x, ey = hit.b.y - hit.a.y;
    const len = Math.hypot(ex, ey);
    const n = { x: -ey / len, y: ex / len };
    const k = 2 * dot(d, n);
    d = { x: d.x - k * n.x, y: d.y - k * n.y };
    p = q;
    bounces++;
  }
  return { points, lit, bounces };
}

export const score = (puz: Pick<Puzzle, 'emitter' | 'mirrors' | 'walls' | 'crystals'>, angle: number) => trace(puz, angle).lit.length;

// ---------- generation ----------

/** Shortest distance from point to segment. */
function distPtSeg(p: Pt, s: Seg) {
  const ex = s.b.x - s.a.x, ey = s.b.y - s.a.y;
  const l2 = ex * ex + ey * ey;
  const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * ex + (p.y - s.a.y) * ey) / l2));
  return Math.hypot(p.x - (s.a.x + t * ex), p.y - (s.a.y + t * ey));
}
function segsCross(s: Seg, r: Seg) {
  const d = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const d1 = d(r.a, r.b, s.a), d2 = d(r.a, r.b, s.b), d3 = d(s.a, s.b, r.a), d4 = d(s.a, s.b, r.b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
function segDist(s: Seg, r: Seg) {
  if (segsCross(s, r)) return 0;
  return Math.min(distPtSeg(s.a, r), distPtSeg(s.b, r), distPtSeg(r.a, s), distPtSeg(r.b, s));
}
const inside = (p: Pt, m = 7) => p.x > m && p.x < W - m && p.y > m && p.y < H - m;

/** Total degrees of aim (and one centre angle) that light every crystal, sweeping at `step` degrees. */
export function perfectWindow(puz: Pick<Puzzle, 'emitter' | 'mirrors' | 'walls' | 'crystals'>, step = 0.02) {
  let width = 0, runStart = -1, bestRun = 0, bestMid = -1;
  const all = puz.crystals.length;
  for (let a = MIN_ANGLE; a <= MAX_ANGLE + 1e-9; a += step) {
    const ok = score(puz, a) === all;
    if (ok) { width += step; if (runStart < 0) runStart = a; }
    if ((!ok || a + step > MAX_ANGLE) && runStart >= 0) {
      const end = ok ? a : a - step;
      if (end - runStart >= bestRun) { bestRun = end - runStart; bestMid = (runStart + end) / 2; }
      runStart = -1;
    }
  }
  return { width, mid: bestMid };
}

/** Target perfect-window range (degrees) by weekday: wide on Monday, razor-thin by Sunday. */
const WINDOW_TARGET: [number, number][] = [[2.2, 7], [1.5, 4.5], [1.0, 3], [0.7, 2.2], [0.5, 1.6], [0.35, 1.1], [0.2, 0.75]];

function attempt(r: () => number, difficulty: number): Omit<Puzzle, 'day' | 'seed' | 'perfectWindow' | 'solution'> & { planned: number } | null {
  const legs = 2 + Math.floor(difficulty / 2) + (r() < 0.5 ? 1 : 0); // mirrors on the solution path
  const emitter = { x: 18 + r() * 64, y: H - 2 };
  const angle = 40 + r() * 100;
  let p = { ...emitter };
  let d = dirOf(angle);
  const path: Seg[] = [];
  const mirrors: Mirror[] = [];
  const half = 6.5 - difficulty * 0.45; // shorter mirrors later in the week
  for (let k = 0; k < legs; k++) {
    // travel to the next mirror position
    let q: Pt | null = null;
    for (let tries = 0; tries < 30 && !q; tries++) {
      const L = 22 + r() * 48;
      const c = { x: p.x + d.x * L, y: p.y + d.y * L };
      if (inside(c, 12) && path.every((s, i) => i === path.length - 1 || distPtSeg(c, s) > 9)) q = c;
    }
    if (!q) return null;
    // choose an outgoing direction and orient the mirror to produce it
    const turn = (r() < 0.5 ? -1 : 1) * (55 + r() * 70);
    const inDeg = (Math.atan2(-d.y, d.x) * 180) / Math.PI;
    const outDeg = inDeg + 180 + turn;
    const out = dirOf(outDeg);
    const nx = out.x - d.x, ny = out.y - d.y;
    const nl = Math.hypot(nx, ny);
    if (nl < 1e-6) return null;
    const tx = -ny / nl, ty = nx / nl; // mirror runs perpendicular to the normal
    mirrors.push({ kind: 'mirror', a: { x: q.x - tx * half, y: q.y - ty * half }, b: { x: q.x + tx * half, y: q.y + ty * half } });
    path.push({ a: p, b: q });
    p = q;
    d = out;
  }
  // last leg runs to the board edge
  let tEdge = Infinity;
  for (const e of EDGES) tEdge = Math.min(tEdge, raySeg(p, d, e));
  const end = { x: p.x + d.x * tEdge, y: p.y + d.y * tEdge };
  path.push({ a: p, b: end });

  // crystals sit on the solution path, away from mirrors and each other
  const nCrystals = 3 + Math.floor(difficulty / 2) + (difficulty >= 5 ? 1 : 0);
  const crystals: Crystal[] = [];
  for (let tries = 0; tries < 200 && crystals.length < nCrystals; tries++) {
    const s = path[Math.floor(r() * path.length)];
    if (!s) continue;
    const f = 0.18 + r() * 0.64;
    const c = { x: s.a.x + (s.b.x - s.a.x) * f, y: s.a.y + (s.b.y - s.a.y) * f, r: CRYSTAL_R };
    if (!inside(c, 6)) continue;
    if (mirrors.some((m) => distPtSeg(c, m) < 7)) continue;
    if (crystals.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 11)) continue;
    if (Math.hypot(c.x - emitter.x, c.y - emitter.y) < 12) continue;
    crystals.push(c);
  }
  if (crystals.length < nCrystals) return null;

  // decoys: extra mirrors and walls that never touch the solution path
  const walls: Wall[] = [];
  const decoyMirrors = 2 + difficulty;
  const nWalls = 1 + Math.floor(difficulty / 2);
  const clear = (s: Seg) =>
    path.every((ps) => segDist(s, ps) > 3.5) &&
    crystals.every((c) => distPtSeg(c, s) > 7) &&
    [...mirrors, ...walls].every((o) => segDist(s, o) > 4) &&
    distPtSeg(emitter, s) > 10;
  for (let tries = 0; tries < 400 && (mirrors.length < legs + decoyMirrors || walls.length < nWalls); tries++) {
    const c = { x: 10 + r() * (W - 20), y: 10 + r() * (H - 26) };
    const th = r() * Math.PI;
    const isWall = walls.length < nWalls && r() < 0.45;
    const hl = isWall ? 5 + r() * 8 : half * (0.8 + r() * 0.4);
    const s = { a: { x: c.x - Math.cos(th) * hl, y: c.y - Math.sin(th) * hl }, b: { x: c.x + Math.cos(th) * hl, y: c.y + Math.sin(th) * hl } };
    if (!inside(s.a, 4) || !inside(s.b, 4) || !clear(s)) continue;
    if (isWall) walls.push({ kind: 'wall', ...s });
    else if (mirrors.length < legs + decoyMirrors) mirrors.push({ kind: 'mirror', ...s });
  }
  return { difficulty, emitter, mirrors, walls, crystals, planned: angle };
}

/** The puzzle for a given day. Same day → same board, everywhere. */
export function generate(day: number): Puzzle {
  const difficulty = weekdayIndex(day);
  const [lo, hi] = WINDOW_TARGET[difficulty] ?? [0.5, 2];
  let fallback: Puzzle | null = null;
  for (let i = 0; i < 400; i++) {
    const seed = (day * 2654435761 + i * 40503) >>> 0;
    const a = attempt(rng(seed), difficulty);
    if (!a) continue;
    const { planned, ...board } = a;
    if (score(board, planned) !== board.crystals.length) continue; // decoys must not break the solution
    const win = perfectWindow(board, 0.05);
    if (win.width <= 0) continue;
    const puz: Puzzle = { day, seed, ...board, perfectWindow: win.width, solution: win.mid };
    if (win.width >= lo && win.width <= hi) return refine(puz);
    if (!fallback || Math.abs(Math.log(win.width / Math.sqrt(lo * hi))) < Math.abs(Math.log(fallback.perfectWindow / Math.sqrt(lo * hi)))) fallback = puz;
  }
  if (!fallback) throw new Error(`No puzzle for day ${day}`);
  return refine(fallback);
}

/** Re-measure the perfect window at fine resolution for display and stats. */
function refine(p: Puzzle): Puzzle {
  const w = perfectWindow(p, 0.01);
  return { ...p, perfectWindow: Math.round(w.width * 100) / 100, solution: w.mid };
}

export function toPublic(p: Puzzle): PublicPuzzle {
  const { solution: _s, seed: _seed, ...rest } = p;
  return rest;
}

/** Bucket an angle for the crowd spectrum (1° bins). */
export const angleBin = (angle: number) => Math.max(MIN_ANGLE, Math.min(MAX_ANGLE - 1, Math.floor(angle)));

/** The emoji line people paste in the comments. */
export function shareText(day: number, best: number, total: number, shotsUsed: number, streak: number) {
  const row = '✨'.repeat(best) + '◻️'.repeat(Math.max(0, total - best));
  const verdict = best === total ? (shotsUsed === 1 ? 'Perfect glint, first shot!' : `Perfect glint in ${shotsUsed}`) : `${best}/${total}`;
  return `Glint #${day} · ${DIFFICULTY_NAMES[weekdayIndex(day)]}\n${row}\n${verdict}${streak > 1 ? ` · 🔥${streak}` : ''}`;
}
