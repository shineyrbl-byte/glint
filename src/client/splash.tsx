import './index.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { DIFFICULTY_NAMES, dayDate } from '../shared/glint';
import type { InitResponse } from '../shared/api';
import { drawBoard, sizeCanvas } from './lib/draw';
import { loadInit } from './lib/api';

// The card people see in their feed: today's board, the date, how the sub is doing, and one button.
export function Splash() {
  const [data, setData] = useState<InitResponse | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => { loadInit().then(setData).catch(() => setData(null)); }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !data) return;
    const s = sizeCanvas(c, Math.min(150, Math.round(window.innerHeight * 0.42)));
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const loop = (now: number) => {
      drawBoard(ctx, data.puzzle, { lit: new Set(), pastShots: [], beam: null, preview: null, angle: 90, reveal: null, time: now / 1000 }, s);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [data]);

  const date = data ? dayDate(data.day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
  const me = data?.me;
  const total = data?.puzzle.crystals.length ?? 0;
  const status = !me ? '' : me.done ? (me.best === total ? `You lit all ${total} ✨` : `You lit ${me.best}/${total}`) : me.shots.length ? `${3 - me.shots.length} shots left` : '';

  return (
    <div className="h-full flex items-center justify-center gap-5 px-5 bg-[radial-gradient(ellipse_at_bottom,#221c55,#0b0a1c_70%)] text-white">
      <canvas ref={canvasRef} className="rounded-lg shadow-[0_0_30px_rgba(110,100,230,0.35)]" aria-hidden="true" />
      <div className="flex flex-col items-start gap-2 max-w-[220px]">
        <h1 className="text-[34px] font-black tracking-[0.2em] uppercase leading-none text-[#fff1b8] drop-shadow-[0_0_14px_rgba(255,206,90,0.55)]">Glint</h1>
        <p className="text-[14px] text-white/80 leading-snug">One beam of light. Light every crystal.</p>
        {data && (
          <p className="text-[12px] text-white/55">
            #{data.day} · {date} · {DIFFICULTY_NAMES[data.puzzle.difficulty]}
            <br />
            {data.playersSoFar > 0 ? `${data.playersSoFar} played today` : 'Be the first to play today'}
          </p>
        )}
        <button
          className="mt-1 h-11 px-7 rounded-full font-bold text-[15px] bg-gradient-to-b from-[#ffe8a3] to-[#ffc74a] text-[#1b1534] shadow-[0_0_18px_rgba(255,206,90,0.45)] active:scale-[0.98]"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          {me?.done ? 'See results' : me?.shots.length ? 'Keep going' : 'Play'}
        </button>
        {status && <p className="text-[12px] text-[#ffd56a]">{status}</p>}
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
