import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, trace, score, dayNumber, weekdayIndex, perfectWindow, shareText, angleBin, W, H } from './glint.ts';

test('day numbers start at #1 on 1 Nov 2026 and difficulty follows the weekday', () => {
  assert.equal(dayNumber(Date.UTC(2026, 10, 1, 12)), 1);
  assert.equal(dayNumber(Date.UTC(2026, 10, 30, 23, 59)), 30);
  assert.equal(weekdayIndex(dayNumber(Date.UTC(2026, 10, 30))), 0); // 30 Nov 2026 is a Monday
  assert.equal(weekdayIndex(dayNumber(Date.UTC(2026, 10, 29))), 6); // Sunday
});

test('a beam straight up hits the top edge; a mirror at 45° turns it sideways', () => {
  const empty = { emitter: { x: 50, y: H - 2 }, mirrors: [], walls: [], crystals: [] };
  const t = trace(empty, 90);
  assert.equal(t.points.length, 2);
  assert.ok(Math.abs(t.points[1].y) < 1e-6);
  const withMirror = { ...empty, mirrors: [{ kind: 'mirror' as const, a: { x: 45, y: 75 }, b: { x: 55, y: 65 } }] };
  const t2 = trace(withMirror, 90);
  assert.equal(t2.bounces, 1);
  assert.ok(Math.abs(t2.points[2].x - W) < 1e-6, `ends on the right edge, got ${t2.points[2].x}`);
  const withWall = { ...empty, walls: [{ kind: 'wall' as const, a: { x: 40, y: 50 }, b: { x: 60, y: 50 } }] };
  assert.equal(trace(withWall, 90).points.length, 2);
  assert.ok(Math.abs(trace(withWall, 90).points[1].y - 50) < 1e-6);
});

test('crystals light once when the beam passes through them', () => {
  const puz = { emitter: { x: 50, y: H - 2 }, mirrors: [], walls: [], crystals: [{ x: 50, y: 100, r: 3.2 }, { x: 80, y: 50, r: 3.2 }] };
  assert.deepEqual(trace(puz, 90).lit, [0]);
  assert.equal(score(puz, 60), 0);
});

test('every daily puzzle is solvable, deterministic and calibrated by weekday', () => {
  const widths: number[][] = [[], [], [], [], [], [], []];
  for (let day = 20; day < 48; day++) {
    const p = generate(day);
    assert.deepEqual(generate(day).mirrors, p.mirrors, 'same day, same board');
    assert.equal(score(p, p.solution), p.crystals.length, `day ${day} solution lights everything`);
    assert.ok(p.perfectWindow > 0);
    assert.ok(p.crystals.length >= 3);
    widths[p.difficulty].push(p.perfectWindow);
  }
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(avg(widths[0]) > avg(widths[6]) * 2, `Monday (${avg(widths[0]).toFixed(2)}°) should be much wider than Sunday (${avg(widths[6]).toFixed(2)}°)`);
});

test('the window measurement agrees with the solution', () => {
  const p = generate(33);
  const w = perfectWindow(p, 0.05);
  assert.equal(score(p, w.mid), p.crystals.length);
});

test('share text and bins', () => {
  assert.match(shareText(30, 4, 4, 1, 5), /Perfect glint, first shot!.*🔥5/s);
  assert.match(shareText(30, 2, 5, 3, 0), /✨✨◻️◻️◻️\n2\/5$/);
  assert.equal(angleBin(5), 12);
  assert.equal(angleBin(90.7), 90);
});
