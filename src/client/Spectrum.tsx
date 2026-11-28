import { MIN_ANGLE, MAX_ANGLE } from '../shared/glint';
import type { Crowd } from '../shared/api';

// The crowd spectrum: where everyone aimed their best shot, laid out like the board
// (left of the chart = beam pointing left). Gold bands are the angles that light everything.
export function Spectrum({ crowd, total, myAngle }: { crowd: Crowd; total: number; myAngle: number | null }) {
  const Wd = 312, Hd = 74, span = MAX_ANGLE - MIN_ANGLE;
  const x = (angle: number) => ((MAX_ANGLE - angle) / span) * Wd;
  const bins = Object.entries(crowd.spectrum).map(([b, [n, sum]]) => ({ bin: Number(b), n, avg: n ? sum / n : 0 }));
  const max = Math.max(1, ...bins.map((b) => b.n));
  const color = (avg: number) => {
    const t = Math.min(1, avg / total);
    const lerp = (a: number, b: number) => Math.round(a + (b - a) * t);
    return `rgb(${lerp(92, 255)}, ${lerp(96, 213)}, ${lerp(150, 106)})`;
  };
  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${Wd} ${Hd + 16}`} className="w-full" role="img" aria-label={`Where ${crowd.players} players aimed their best shot today`}>
        <rect x="0" y="0" width={Wd} height={Hd} rx="6" fill="rgba(255,255,255,0.04)" />
        {crowd.windows.map(([a, b], i) => (
          <rect key={i} x={x(b)} y="0" width={Math.max(1.5, x(a) - x(b))} height={Hd} fill="rgba(255,213,106,0.28)" />
        ))}
        {bins.map((b) => {
          const h = Math.max(2, (b.n / max) * (Hd - 8));
          return <rect key={b.bin} x={x(b.bin + 1)} y={Hd - h} width={Math.max(1.2, x(b.bin) - x(b.bin + 1) - 0.4)} height={h} fill={color(b.avg)} rx="0.6" />;
        })}
        {myAngle !== null && (
          <g>
            <line x1={x(myAngle)} x2={x(myAngle)} y1="0" y2={Hd} stroke="#fff" strokeWidth="1.4" />
            <text x={Math.min(Wd - 14, Math.max(14, x(myAngle)))} y={Hd + 12} textAnchor="middle" fontSize="9" fill="#fff">you</text>
          </g>
        )}
        <text x="2" y={Hd + 12} fontSize="8" fill="rgba(255,255,255,0.5)">← left</text>
        <text x={Wd - 2} y={Hd + 12} fontSize="8" fill="rgba(255,255,255,0.5)" textAnchor="end">right →</text>
      </svg>
      <figcaption className="text-[11px] text-white/55 text-center mt-0.5">
        Where everyone aimed · <span className="text-[#ffd56a]">gold</span> = the perfect angles
      </figcaption>
    </figure>
  );
}

export function ScoreBars({ crowd, total, mine }: { crowd: Crowd; total: number; mine: number }) {
  const rows = Array.from({ length: total + 1 }, (_, i) => total - i);
  const max = Math.max(1, ...rows.map((r) => crowd.scores[String(r)] ?? 0));
  return (
    <div className="w-full flex flex-col gap-[3px]">
      {rows.map((r) => {
        const n = crowd.scores[String(r)] ?? 0;
        return (
          <div key={r} className="flex items-center gap-2 text-[11px]">
            <span className="w-7 text-right text-white/60 tabular-nums">{r}/{total}</span>
            <div className="flex-1 h-[13px] rounded-sm bg-white/5 overflow-hidden">
              <div
                className={`h-full rounded-sm flex items-center justify-end pr-1 ${r === mine ? 'bg-[#ffd56a] text-[#1a1530]' : 'bg-[#5b5fae] text-white/90'}`}
                style={{ width: `${Math.max(n ? 8 : 0, (n / max) * 100)}%` }}
              >
                {n > 0 && <span className="tabular-nums font-semibold">{n}</span>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
