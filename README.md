# ✨ Glint

**One beam of light a day.**

> ✅ **Submitted to Reddit's Game of the Day Hackathon 2026** on 28 Nov 2026. Judges: play the [example post](https://www.reddit.com/r/glint_dailyy_dev/comments/1y7p7dk/glint_28_saturday_nov_28_hard/) on public r/glint_dailyy_dev. The app is uploaded but intentionally not published until after the hackathon.

A daily puzzle for Reddit, built on Devvit Web. Every day there's a fresh board of mirrors, dark walls and crystals. Aim your one beam, fire, and watch it bounce. Light every crystal to get a *perfect glint*. You have three shots, and your best one counts.

Then comes the fun part: the **crowd spectrum** shows where everyone in the sub aimed. You can see how close the community came to the razor-thin perfect angle, and how many nailed it first try.

**▶ Play: [today's Glint on r/glint_dailyy_dev](https://www.reddit.com/r/glint_dailyy_dev/comments/1y7p7dk/glint_28_saturday_nov_28_hard/)** · **🎬 [Demo video](https://youtu.be/8YDWjDicy8g)** · App: [developers.reddit.com/apps/glint-dailyy](https://developers.reddit.com/apps/glint-dailyy)

[![Watch the demo](https://img.youtube.com/vi/8YDWjDicy8g/hqdefault.jpg)](https://youtu.be/8YDWjDicy8g)

## Gallery
| | |
|---|---|
| ![Cover](docs/gallery/1-cover.png) | ![Gameplay](docs/gallery/2-gameplay.png) |
| ![Perfect path and results](docs/gallery/3-perfect-and-results.png) | ![Crowd spectrum](docs/gallery/4-crowd-spectrum.png) |

![A week of boards](docs/gallery/5-a-week-of-boards.png)

## The daily loop
- **A new board every day**, posted automatically at 00:01 UTC by the Devvit scheduler (`Glint #28 · Saturday, Nov 28 · Hard`).
- **Fair and calibrated.** Boards are generated from the date, and every one is checked by sweeping every aim angle, so a perfect shot always exists. The perfect window narrows through the week: about 3° on Monday ("Gentle") down to about 0.7° on Sunday ("Fiendish"), with more crystals, mirrors and walls each day.
- **Three shots, best counts.** A dashed guide shows the first leg and a hint of the first bounce. The rest is reading the mirrors.
- **One result card:** your score, streak, the share of players who got a perfect, the crowd spectrum, a score distribution, a **Share result** button (an emoji line to paste in the comments) and opt-in **streak flair**.
- **After you finish**, closing the card reveals a perfect path on the board.
- **Old posts stay playable** as an archive. Streaks count today's puzzle only.

```
Glint #28 · Hard
✨✨✨✨✨✨
Perfect glint in 3 · 🔥4
```

## How it works
| Part | File |
|---|---|
| Puzzle engine: beam tracing (reflection, crystals, walls), seeded generation that builds a solution path first and then adds decoys, weekday difficulty | `src/shared/glint.ts` (+ tests) |
| Server (Hono on Devvit): daily post creation, **server-verified shots** (the client sends an angle and the server re-traces it, so scores can't be faked), streaks, crowd stats in Redis, flair | `src/server/` |
| Client (React + canvas): glowing board, drag-to-aim with ±0.1° fine controls, beam animation that lights crystals as it reaches them, result card | `src/client/` |
| Feed card (inline): today's board, date, players so far, Play | `src/client/splash.tsx` |

Reddit features used: scheduled daily posts, Redis, per-post day data, user flair, inline and expanded post views, and a moderator menu action ("Post today's Glint").

## Develop
```bash
npm install
npm run test:unit                    # engine tests: tracing, solvability, weekday calibration
npm run build && node --experimental-strip-types scripts/preview.ts   # local preview with a fake crowd → http://localhost:5199
npm run login                        # devvit login
npm run dev                          # devvit playtest on your test subreddit
npm run deploy                       # devvit upload
```

Built for Reddit's Game of the Day Hackathon 2026 by u/One_Heat_979 (not a port; original game), starting from Reddit's `devvit-template-react`. Developed with Claude Code as a coding assistant.
