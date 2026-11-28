import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast, showLoginPrompt } from '@devvit/web/client';
import { trace, MIN_ANGLE, MAX_ANGLE, SHOTS_PER_DAY, DIFFICULTY_NAMES, shareText, W, H, type Pt } from '../shared/glint';
import type { Crowd, InitResponse, Me, Shot } from '../shared/api';
import { drawBoard, sizeCanvas, cutPath, pathLength, type DrawState } from './lib/draw';
import { loadInit, fireShot, wearFlair } from './lib/api';
import { Spectrum, ScoreBars } from './Spectrum';

const BEAM_SPEED = 190; // board units per second
const clampAngle = (a: number) => Math.min(MAX_ANGLE, Math.max(MIN_ANGLE, a));
const HINT_KEY = 'glint:seen-hint';

function readHintSeen() {
  try { return localStorage.getItem(HINT_KEY) === '1'; } catch { return false; }
}
function markHintSeen() {
  try { localStorage.setItem(HINT_KEY, '1'); } catch { /* storage blocked: the hint just shows again */ }
}

export function App() {
  const [data, setData] = useState<InitResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [crowd, setCrowd] = useState<Crowd | null>(null);
  const [angle, setAngle] = useState(90);
  const [firing, setFiring] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [hint, setHint] = useState(!readHintSeen());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
  const anim = useRef<{ pts: Pt[]; start: number; lit: number[]; total: number } | null>(null);
  const litRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    loadInit()
      .then((d) => {
        setData(d);
        setMe(d.me);
        setCrowd(d.crowd);
        const best = bestShot(d.me.shots);
        litRef.current = new Set(best?.lit ?? []);
        if (d.me.shots.length) setAngle(d.me.shots[d.me.shots.length - 1]?.angle ?? 90);
        if (d.me.done) setShowCard(true);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);

  const puzzle = data?.puzzle ?? null;
  const total = puzzle?.crystals.length ?? 0;
  const shotsLeft = me ? SHOTS_PER_DAY - me.shots.length : SHOTS_PER_DAY;
  const done = me?.done ?? false;

  // aiming guide: the first leg, plus a short stub after the first bounce
  const preview = useMemo(() => {
    if (!puzzle || done) return null;
    const t = trace(puzzle, angle);
    const pts = t.points.slice(0, 3);
    if (pts.length === 3) pts[2] = cutPath([pts[1] as Pt, pts[2] as Pt], 16).at(-1) as Pt;
    return pts;
  }, [puzzle, angle, done]);

  const reveal = useMemo(() => {
    if (!puzzle || !crowd?.windows.length) return null;
    const [a, b] = crowd.windows.reduce((best, w) => (w[1] - w[0] > best[1] - best[0] ? w : best));
    return trace(puzzle, (a + b) / 2).points;
  }, [puzzle, crowd]);

  // size the board to the viewport
  const resize = useCallback(() => {
    const c = canvasRef.current, wrap = wrapRef.current;
    if (!c || !wrap) return;
    const maxW = wrap.clientWidth, maxH = wrap.clientHeight;
    const cssW = Math.max(160, Math.min(maxW, (maxH * W) / H));
    scaleRef.current = sizeCanvas(c, Math.floor(cssW));
  }, []);
  useEffect(() => {
    resize();
    addEventListener('resize', resize);
    return () => removeEventListener('resize', resize);
  }, [resize, puzzle]);

  // render loop
  useEffect(() => {
    if (!puzzle) return;
    let raf = 0;
    const loop = (now: number) => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        const s = scaleRef.current;
        let beam: Pt[] | null = null;
        const a = anim.current;
        if (a) {
          const len = ((now - a.start) / 1000) * BEAM_SPEED;
          beam = cutPath(a.pts, len);
          const head = beam.at(-1);
          // light crystals as the beam reaches them
          if (head) for (const i of a.lit) {
            const cr = puzzle.crystals[i];
            if (cr && !litRef.current.has(i) && reached(beam, cr)) litRef.current.add(i);
          }
          if (len >= a.total) { beam = a.pts; anim.current = null; }
        }
        const shots = me?.shots ?? [];
        // the newest shot stays lit as a glowing beam until the next one; earlier shots are faint traces
        const st: DrawState = {
          lit: litRef.current,
          pastShots: shots.slice(0, -1).map((sh) => sh.points),
          beam: beam ?? (done ? null : (shots.at(-1)?.points ?? null)),
          preview: firing ? null : preview,
          angle: done ? null : angle,
          reveal: done && !showCard ? reveal : null,
          time: now / 1000,
        };
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        drawBoard(ctx, puzzle, st, s);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [puzzle, me, preview, angle, firing, done, reveal, showCard]);

  // aim by dragging anywhere on the board
  const aimFrom = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c || !puzzle || done || firing) return;
    const r = c.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W, y = ((clientY - r.top) / r.height) * H;
    const deg = (Math.atan2(puzzle.emitter.y - y, x - puzzle.emitter.x) * 180) / Math.PI;
    setAngle(clampAngle(Math.round(deg * 10) / 10));
    if (hint) { setHint(false); markHintSeen(); }
  };
  const dragging = useRef(false);

  const nudge = (d: number) => setAngle((a) => clampAngle(Math.round((a + d) * 10) / 10));
  const holdTimer = useRef<number | null>(null);
  const startHold = (d: number) => {
    nudge(d);
    let delay = 320;
    const tick = () => { nudge(d); delay = Math.max(40, delay * 0.8); holdTimer.current = window.setTimeout(tick, delay); };
    holdTimer.current = window.setTimeout(tick, delay);
  };
  const stopHold = () => { if (holdTimer.current) clearTimeout(holdTimer.current); holdTimer.current = null; };

  const fire = async () => {
    if (!puzzle || done || firing) return;
    setFiring(true);
    try {
      const res = await fireShot(angle);
      litRef.current = new Set(bestShot(me?.shots ?? [])?.lit ?? []);
      anim.current = { pts: res.shot.points, start: performance.now(), lit: res.shot.lit, total: pathLength(res.shot.points) };
      setMe(res.me);
      const wait = (pathLength(res.shot.points) / BEAM_SPEED) * 1000 + 450;
      window.setTimeout(() => {
        litRef.current = new Set(bestShot(res.me.shots)?.lit ?? []);
        setFiring(false);
        if (res.me.done) { setCrowd(res.crowd); setShowCard(true); }
        else showToast(res.shot.lit.length === total ? 'Perfect!' : `${res.shot.lit.length}/${total} lit · ${SHOTS_PER_DAY - res.me.shots.length} left`);
      }, wait);
    } catch (e: unknown) {
      setFiring(false);
      const status = (e as { status?: number }).status;
      if (status === 401) showLoginPrompt();
      else showToast(e instanceof Error ? e.message : 'Shot failed');
    }
  };

  if (error) return <Centered>{error}</Centered>;
  if (!data || !puzzle || !me) return <Centered><span className="glint-loader" /> Lighting the board…</Centered>;

  const archive = data.day < data.today;
  const best = me.best;

  return (
    <div className="h-full flex flex-col bg-[#0b0a1c] text-white select-none overflow-hidden">
      <header className="flex items-center justify-between px-4 pt-3 pb-2">
        <div>
          <h1 className="text-[17px] font-bold tracking-[0.18em] uppercase">Glint <span className="text-white/45 font-medium tracking-normal">#{data.day}</span></h1>
          <p className="text-[12px] text-white/55">{DIFFICULTY_NAMES[puzzle.difficulty]}{archive ? ` · archive (today is #${data.today})` : ''}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5" aria-label={`${shotsLeft} shots left`}>
            {Array.from({ length: SHOTS_PER_DAY }, (_, i) => (
              <span key={i} className={`w-2.5 h-2.5 rounded-full ${i < me.shots.length ? 'bg-white/15' : 'bg-[#ffe8a3] shadow-[0_0_8px_#ffd56a]'}`} />
            ))}
          </div>
          <div className="text-[13px] tabular-nums text-[#ffd56a] font-semibold" aria-label={`${best} of ${total} crystals lit`}>◆ {best}/{total}</div>
        </div>
      </header>

      <div ref={wrapRef} className="relative flex-1 min-h-0 flex items-center justify-center px-3">
        <canvas
          ref={canvasRef}
          className="rounded-xl touch-none shadow-[0_0_40px_rgba(90,80,200,0.25)]"
          onPointerDown={(e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); aimFrom(e.clientX, e.clientY); }}
          onPointerMove={(e) => { if (dragging.current) aimFrom(e.clientX, e.clientY); }}
          onPointerUp={() => { dragging.current = false; }}
          aria-label="Glint board: drag to aim the beam"
        />
        {hint && !done && (
          <div className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center">
            <div className="bg-black/70 backdrop-blur rounded-2xl px-4 py-3 text-center text-[13px] leading-snug max-w-[260px]">
              <p className="font-semibold text-[#ffe8a3]">Light every ◆ with one beam</p>
              <p className="text-white/80 mt-1">Drag to aim. Mirrors bounce, dark walls stop it. You get {SHOTS_PER_DAY} shots.</p>
            </div>
          </div>
        )}
      </div>

      {!done ? (
        <div className="px-4 pt-2 pb-4 flex items-center gap-2">
          <HoldButton label="Nudge left" onStart={() => startHold(0.1)} onStop={stopHold} disabled={firing}>‹</HoldButton>
          <div className="w-[64px] text-center tabular-nums text-[13px] text-white/70">{angle.toFixed(1)}°</div>
          <HoldButton label="Nudge right" onStart={() => startHold(-0.1)} onStop={stopHold} disabled={firing}>›</HoldButton>
          <button
            className="flex-1 h-12 rounded-full font-bold text-[15px] tracking-wide bg-gradient-to-b from-[#ffe8a3] to-[#ffc74a] text-[#1b1534] shadow-[0_0_18px_rgba(255,206,90,0.45)] active:scale-[0.98] disabled:opacity-50"
            onClick={fire}
            disabled={firing}
          >
            {firing ? 'Fly…' : `Fire${me.shots.length ? ` (${shotsLeft} left)` : ''}`}
          </button>
        </div>
      ) : (
        <div className="px-4 pt-2 pb-4">
          <button className="w-full h-11 rounded-full font-semibold bg-white/10 text-white" onClick={() => setShowCard(true)}>See today's results</button>
        </div>
      )}

      {showCard && crowd && (
        <ResultCard
          day={data.day}
          me={me}
          total={total}
          crowd={crowd}
          archive={archive}
          onClose={() => setShowCard(false)}
        />
      )}
    </div>
  );
}

function ResultCard({ day, me, total, crowd, archive, onClose }: { day: number; me: Me; total: number; crowd: Crowd; archive: boolean; onClose: () => void }) {
  const perfect = me.best === total;
  const best = bestShot(me.shots);
  const pct = crowd.players ? Math.round((crowd.perfect / crowd.players) * 100) : 0;
  const share = shareText(day, me.best, total, perfect ? me.shots.findIndex((s) => s.lit.length === total) + 1 : me.shots.length, archive ? 0 : me.streak);
  const [flair, setFlair] = useState<string | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(share); showToast('Copied! Paste it in the comments'); }
    catch { showToast(share.split('\n').join(' · ')); }
  };
  const flairIt = async () => {
    try { const r = await wearFlair(); setFlair(r.text); showToast(`Flair set: ${r.text}`); }
    catch (e: unknown) { showToast(e instanceof Error ? e.message : 'Could not set flair'); }
  };
  return (
    <div className="absolute inset-0 z-20 bg-[#0b0a1c]/80 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="glint-card w-full max-w-[400px] max-h-full overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#17143a] border border-white/10 p-5 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-start">
          <div>
            <p className="text-[12px] uppercase tracking-[0.2em] text-white/50">Glint #{day}</p>
            <h2 className="text-[26px] font-extrabold leading-tight mt-0.5">{perfect ? 'Perfect glint ✨' : me.best >= total - 1 ? 'So close' : 'Lights out'}</h2>
            <p className="text-white/70 text-[14px] mt-1">
              {me.best}/{total} crystals {perfect ? `in ${me.shots.findIndex((s) => s.lit.length === total) + 1} shot${me.shots.findIndex((s) => s.lit.length === total) ? 's' : ''}` : `with your best of ${me.shots.length}`}
              {best ? ` · ${best.angle.toFixed(1)}°` : ''}
            </p>
          </div>
          <button className="text-white/50 text-2xl leading-none px-1" onClick={onClose} aria-label="Close and view the board">×</button>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
          <Stat value={archive ? '–' : `🔥 ${me.streak}`} label="streak" />
          <Stat value={`${pct}%`} label="got perfect" />
          <Stat value={String(crowd.players)} label="played" />
        </div>

        <div className="mt-4"><Spectrum crowd={crowd} total={total} myAngle={best?.angle ?? null} /></div>
        <div className="mt-3"><ScoreBars crowd={crowd} total={total} mine={me.best} /></div>
        {crowd.firstShotPerfect > 0 && <p className="text-[12px] text-white/55 mt-2 text-center">{crowd.firstShotPerfect} {crowd.firstShotPerfect === 1 ? 'player' : 'players'} nailed it on the first shot.</p>}

        <div className="flex gap-2 mt-4">
          <button className="flex-1 h-11 rounded-full font-bold bg-gradient-to-b from-[#ffe8a3] to-[#ffc74a] text-[#1b1534]" onClick={copy}>Share result</button>
          {!archive && (me.streak >= 2 || me.perfects > 0) && (
            <button className="flex-1 h-11 rounded-full font-semibold bg-white/10" onClick={flairIt} disabled={!!flair}>{flair ? 'Flair on ✓' : 'Wear as flair'}</button>
          )}
        </div>
        <p className="text-[12px] text-white/50 text-center mt-3">Close this to see the perfect path · a new board drops at 00:00 UTC</p>
      </div>
    </div>
  );
}

const Stat = ({ value, label }: { value: string; label: string }) => (
  <div className="rounded-xl bg-white/5 py-2">
    <div className="text-[18px] font-bold tabular-nums">{value}</div>
    <div className="text-[11px] text-white/50">{label}</div>
  </div>
);

function HoldButton({ children, label, onStart, onStop, disabled }: { children: ReactNode; label: string; onStart: () => void; onStop: () => void; disabled: boolean }) {
  return (
    <button
      aria-label={label}
      disabled={disabled}
      className="w-12 h-12 rounded-full bg-white/10 text-2xl leading-none active:bg-white/20 disabled:opacity-40"
      onPointerDown={(e) => { e.preventDefault(); onStart(); }}
      onPointerUp={onStop}
      onPointerLeave={onStop}
      onPointerCancel={onStop}
    >
      {children}
    </button>
  );
}

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="h-full flex items-center justify-center gap-2 bg-[#0b0a1c] text-white/70 text-sm">{children}</div>
);

function bestShot(shots: Shot[]): Shot | undefined {
  return shots.reduce<Shot | undefined>((b, s) => (!b || s.lit.length > b.lit.length ? s : b), undefined);
}

function reached(beam: Pt[], c: { x: number; y: number; r: number }) {
  const a = beam.at(-2), b = beam.at(-1);
  if (!a || !b) return false;
  const ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey || 1;
  const t = Math.max(0, Math.min(1, ((c.x - a.x) * ex + (c.y - a.y) * ey) / l2));
  return Math.hypot(c.x - (a.x + t * ex), c.y - (a.y + t * ey)) <= c.r;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
