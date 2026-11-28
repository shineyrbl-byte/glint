// Canvas rendering for the Glint board. Board units are 100 × 150; `s` scales them to pixels.
import { W, H, type PublicPuzzle, type Pt } from '../../shared/glint';

export const COLORS = {
  bg0: '#0b0a1c',
  bg1: '#17143a',
  beam: '#fff1b8',
  beamGlow: 'rgba(255, 214, 102, 0.9)',
  crystal: '#8b8ff0',
  crystalLit: '#ffd56a',
  mirror: '#dfe6ff',
  wall: '#3a3f5c',
  shots: ['#7dd3fc', '#c4b5fd', '#fda4af'],
};

export type DrawState = {
  lit: Set<number>; // crystals lit by the current or best shot
  pastShots: Pt[][]; // earlier beams, drawn faint
  beam: Pt[] | null; // the beam being animated (already cut to its current length)
  preview: Pt[] | null; // aiming guide
  angle: number | null;
  reveal: Pt[] | null; // a perfect path, shown after you finish
  time: number; // seconds, for shimmer
};

export function sizeCanvas(c: HTMLCanvasElement, cssW: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cssH = (cssW * H) / W;
  c.style.width = `${cssW}px`;
  c.style.height = `${cssH}px`;
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssH * dpr);
  return (c.width / W);
}

function polyline(ctx: CanvasRenderingContext2D, pts: Pt[], s: number) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x * s, p.y * s) : ctx.moveTo(p.x * s, p.y * s)));
}

export function drawBoard(ctx: CanvasRenderingContext2D, puz: PublicPuzzle, st: DrawState, s: number) {
  const cw = W * s, ch = H * s;
  // night-sky background with a faint grid of dots
  const g = ctx.createRadialGradient(cw / 2, ch * 0.95, 0, cw / 2, ch * 0.6, ch);
  g.addColorStop(0, COLORS.bg1);
  g.addColorStop(1, COLORS.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  ctx.fillStyle = 'rgba(160, 170, 255, 0.07)';
  for (let x = 5; x < W; x += 5) for (let y = 5; y < H; y += 5) ctx.fillRect(x * s - 0.6, y * s - 0.6, 1.2, 1.2);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // perfect path reveal
  if (st.reveal) {
    ctx.save();
    ctx.setLineDash([1.2 * s, 1.6 * s]);
    ctx.strokeStyle = 'rgba(255, 213, 106, 0.45)';
    ctx.lineWidth = 0.7 * s;
    polyline(ctx, st.reveal, s);
    ctx.stroke();
    ctx.restore();
  }

  // earlier shots
  st.pastShots.forEach((pts, i) => {
    ctx.strokeStyle = COLORS.shots[i % COLORS.shots.length] ?? '#fff';
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 0.55 * s;
    polyline(ctx, pts, s);
    ctx.stroke();
    ctx.globalAlpha = 1;
  });

  // walls
  for (const w of puz.walls) {
    ctx.strokeStyle = COLORS.wall;
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(w.a.x * s, w.a.y * s); ctx.lineTo(w.b.x * s, w.b.y * s); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.5 * s;
    ctx.stroke();
  }

  // mirrors
  for (const m of puz.mirrors) {
    ctx.save();
    ctx.shadowColor = 'rgba(190, 205, 255, 0.55)';
    ctx.shadowBlur = 2.2 * s;
    ctx.strokeStyle = COLORS.mirror;
    ctx.lineWidth = 1.25 * s;
    ctx.beginPath(); ctx.moveTo(m.a.x * s, m.a.y * s); ctx.lineTo(m.b.x * s, m.b.y * s); ctx.stroke();
    ctx.restore();
  }

  // crystals
  puz.crystals.forEach((c, i) => {
    const lit = st.lit.has(i);
    const pulse = 1 + Math.sin(st.time * 2.4 + i) * 0.06;
    const r = c.r * s * (lit ? 1.08 : pulse);
    ctx.save();
    ctx.translate(c.x * s, c.y * s);
    ctx.rotate(Math.PI / 4);
    if (lit) { ctx.shadowColor = COLORS.beamGlow; ctx.shadowBlur = 5 * s; }
    ctx.fillStyle = lit ? COLORS.crystalLit : 'rgba(139, 143, 240, 0.18)';
    ctx.strokeStyle = lit ? '#fff7d6' : COLORS.crystal;
    ctx.lineWidth = 0.55 * s;
    ctx.beginPath(); ctx.rect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); ctx.fill(); ctx.stroke();
    ctx.restore();
  });

  // aiming guide
  if (st.preview && st.preview.length > 1) {
    ctx.save();
    ctx.setLineDash([1.4 * s, 1.2 * s]);
    ctx.strokeStyle = 'rgba(255, 244, 200, 0.75)';
    ctx.lineWidth = 0.55 * s;
    polyline(ctx, st.preview.slice(0, 2), s);
    ctx.stroke();
    if (st.preview.length > 2) {
      // a short faint stub after the first bounce
      ctx.strokeStyle = 'rgba(255, 244, 200, 0.3)';
      polyline(ctx, st.preview.slice(1, 3), s);
      ctx.stroke();
    }
    ctx.restore();
  }

  // the live beam
  if (st.beam && st.beam.length > 1) {
    ctx.save();
    ctx.shadowColor = COLORS.beamGlow;
    ctx.shadowBlur = 4 * s;
    ctx.strokeStyle = 'rgba(255, 210, 110, 0.55)';
    ctx.lineWidth = 2.2 * s;
    polyline(ctx, st.beam, s);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = COLORS.beam;
    ctx.lineWidth = 0.75 * s;
    ctx.stroke();
    ctx.restore();
  }

  // emitter
  const e = puz.emitter;
  ctx.save();
  ctx.shadowColor = COLORS.beamGlow;
  ctx.shadowBlur = 4 * s;
  ctx.fillStyle = '#ffe8a3';
  ctx.beginPath(); ctx.arc(e.x * s, e.y * s, 2.4 * s, Math.PI, 0); ctx.fill();
  ctx.restore();
  if (st.angle !== null) {
    const a = (st.angle * Math.PI) / 180;
    ctx.strokeStyle = '#ffe8a3';
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath(); ctx.moveTo(e.x * s, e.y * s); ctx.lineTo((e.x + Math.cos(a) * 4) * s, (e.y - Math.sin(a) * 4) * s); ctx.stroke();
  }
}

/** Cut a polyline to its first `len` units of length. */
export function cutPath(pts: Pt[], len: number): Pt[] {
  const out: Pt[] = [];
  let left = len;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!p) break;
    if (i === 0) { out.push(p); continue; }
    const q = pts[i - 1];
    if (!q) break;
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= left) { out.push(p); left -= d; continue; }
    const f = left / d;
    out.push({ x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f });
    break;
  }
  return out;
}

export const pathLength = (pts: Pt[]) => pts.reduce((sum, p, i) => {
  const q = pts[i - 1];
  return q ? sum + Math.hypot(p.x - q.x, p.y - q.y) : sum;
}, 0);
