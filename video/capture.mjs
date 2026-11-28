// Records the Glint demo as real-time video from the local build, paced to the voiceover.
import { chromium } from "/Users/avishasrivastava/moss-and-moon/node_modules/playwright/index.mjs";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";

const U = "http://localhost:5199";
const dur = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const GAP = 0.6;
const scene = (i) => (dur(`video/vo${String(i).padStart(2, "0")}.aiff`) + GAP) * 1000;
const b = await chromium.launch({ channel: "chrome" });

// Chrome's own screencast: every rendered frame as a JPEG with its timestamp (no extra downloads needed)
async function screencast(page, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async (f) => {
    const name = `${dir}/f${String(frames.length).padStart(5, "0")}.jpg`;
    writeFileSync(name, Buffer.from(f.data, "base64"));
    frames.push({ name, t: f.metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });
  return async () => { await cdp.send("Page.stopScreencast").catch(() => {}); writeFileSync(`${dir}/frames.json`, JSON.stringify(frames)); return frames; };
}

// Scene 1: the feed card (fresh player, so it says "Play")
await fetch(`${U}/api/reset`);
{
  const ctx = await b.newContext({ viewport: { width: 520, height: 320 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto(`${U}/splash.html`);
  await p.waitForTimeout(800);
  const stop = await screencast(p, "video/raw-splash");
  await p.waitForTimeout(scene(1) + 400);
  await stop();
  await ctx.close();
}

// Scenes 2–9: the game
await fetch(`${U}/api/reset`);
const puz = (await (await fetch(`${U}/api/init`)).json()).puzzle;
const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(`${U}/game.html`);
await p.waitForSelector("canvas");
await p.waitForTimeout(800);
const stopGame = await screencast(p, "video/raw-game");
const t0 = Date.now();
const marks = {};
const mark = (i) => (marks[i] = (Date.now() - t0) / 1000);
const hold = async (i, start) => { const left = scene(i) - (Date.now() - start); if (left > 0) await p.waitForTimeout(left); };
const box = await p.locator("canvas").boundingBox();
const toScreen = (angle, dist) => {
  const a = (angle * Math.PI) / 180;
  return { x: box.x + ((puz.emitter.x + Math.cos(a) * dist) / 100) * box.width, y: box.y + ((puz.emitter.y - Math.sin(a) * dist) / 150) * box.height };
};
const nudge = async (times) => { for (let k = 0; k < times; k++) { await p.getByLabel("Nudge left").click(); await p.waitForTimeout(110); } };
const fire = () => p.getByRole("button", { name: /^Fire/ }).click();

let s = Date.now(); mark(2); await hold(2, s);                      // hint on screen
s = Date.now(); mark(3);                                           // drag to aim
let pt = toScreen(80, 50); await p.mouse.move(pt.x, pt.y); await p.mouse.down();
for (const a of [75, 68, 62, 57, 54, 52.5, 51.9]) { pt = toScreen(a, 55); await p.mouse.move(pt.x, pt.y, { steps: 6 }); await p.waitForTimeout(120); }
await p.mouse.up(); await hold(3, s);
s = Date.now(); mark(4); await fire(); await hold(4, s);           // 2/6
s = Date.now(); mark(5); await nudge(11); await p.waitForTimeout(400); await fire(); await hold(5, s);   // 5/6
s = Date.now(); mark(6); await nudge(7); await p.waitForTimeout(300); await fire(); await hold(6, s);    // perfect
await p.waitForSelector("text=Perfect glint", { timeout: 8000 });
s = Date.now(); mark(7); await hold(7, s);                          // result card
s = Date.now(); mark(8); await p.getByRole("button", { name: "Share result" }).hover(); await hold(8, s);
s = Date.now(); mark(9); await p.getByLabel("Close and view the board").click(); await hold(9, s);
mark("end");
const frames = await stopGame();
marks.t0 = t0 / 1000;
await ctx.close();
await b.close();
writeFileSync("video/marks.json", JSON.stringify(marks, null, 1));
console.log(marks, "game frames:", frames.length);
