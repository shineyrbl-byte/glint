# Devpost submission: Reddit's Game of the Day Hackathon 2026

> ✅ Submitted 28 Nov 2026 · Reddit username u/One_Heat_979 · not a ported game · feedback survey submitted.

## Required links
- **App listing:** https://developers.reddit.com/apps/glint-dailyy
- **Demo post:** https://www.reddit.com/r/glint_dailyy_dev/comments/1y7p7dk/glint_28_saturday_nov_28_hard/
- **Code:** https://github.com/shineyrbl-byte/glint
- **Video:** https://youtu.be/8YDWjDicy8g

## Project name
Glint

## Tagline
One beam of light a day. Bounce it off the mirrors, light every crystal, then see where the whole subreddit aimed.

## About the project

```markdown
## Inspiration
The best daily games give everyone the same small challenge, then let you compare notes afterwards. I wanted a puzzle where the comparing itself is the fun part. Most daily games only show a score distribution. Glint shows **where everyone aimed**.

## What it does
Every day there's a fresh board of mirrors, dark walls and crystals. You aim one beam of light from the bottom of the board and fire. It bounces off the mirrors, stops at walls, and lights every crystal it passes. Light them all and you get a **perfect glint**. You have three shots, and your best one counts.

- **The crowd spectrum.** When you finish, you see a chart of where every player in the subreddit aimed their best shot, laid out like the board, with the perfect angles shown as a gold band. Most people miss by a fraction of a degree, and seeing the whole sub cluster around the answer is the moment people want to talk about.
- **A result card with one clear next step:** your score, streak, the share of players who got a perfect, a score distribution, and **Share result**, an emoji line to paste in the comments:
  `Glint #28 · Hard ✨✨✨✨✨✨ Perfect glint in 3 · 🔥4`
- **Opt-in streak flair** (✨ 4-day glint streak), so regulars show up across the subreddit.
- **Close the card** and the board reveals a perfect path.
- **Fast onboarding:** one contextual hint ("Drag to aim. Mirrors bounce, dark walls stop it"). The aiming guide shows the first leg and a hint of the first bounce, and you can fine-tune by ±0.1°.

## Daily content
- The Devvit **scheduler posts a new Glint every day at 00:01 UTC** ("Glint #28 · Saturday, Nov 28 · Hard"). Installing the app posts today's board right away, and moderators also have a "Post today's Glint" menu item.
- Boards are **generated from the date**, so everyone gets the same puzzle. Each board is built around a real solution path and then filled with decoy mirrors and walls. **Every angle is swept** to confirm a perfect shot exists and to measure how narrow it is.
- **Difficulty follows the week:** Monday is "Gentle" (a ~3° perfect window, 3 crystals) and Sunday is "Fiendish" (~0.7°, 7 crystals, 14 mirrors). Each weekday targets a window size, so the difficulty curve is calibrated rather than random.
- Older posts stay playable as an archive. Streaks only count the day's puzzle.

## How I built it
- **Devvit Web** with React and an HTML canvas for the board (glowing beams, crystals that light as the beam reaches them), starting from Reddit's React template.
- A **shared TypeScript engine** (`src/shared/glint.ts`) does ray–segment reflection, crystal hit tests and seeded board generation. It has unit tests for tracing, solvability across weeks of boards, and weekday calibration.
- **The server re-traces every shot from its angle.** The client only sends an angle, so scores can't be faked. Redis stores shots, streaks and the crowd stats (the score distribution and a 1°-bin spectrum).
- The inline feed card shows today's board, the date, the difficulty and how many people have played, with one Play button that opens the expanded game.

## Challenges
- **Fairness.** Random mirror boards are often unsolvable or trivially easy. Building the solution path first, then adding decoys that never touch it, and measuring the perfect window by sweeping every angle, made every board both solvable and calibrated.
- **Not spoiling the answer.** The crowd spectrum and the perfect path only appear after you finish. The puzzle sent to the client never includes the solution.
- **Mobile precision.** Drag-to-aim is fast but rough, so there are hold-to-repeat ±0.1° nudge buttons for the final adjustment on narrow Sunday windows.

## What's next
- Weekly leaderboards for first-shot perfects.
- Community-made boards: let players submit a board, and feature the best one on Sundays.
- New board pieces (prisms that split the beam, portals) introduced gradually.
```

## Built with
devvit, devvit-web, reddit, react, typescript, html5-canvas, redis, hono, vite, tailwindcss

## AI disclosure (if asked)
I built Glint with Claude Code as a coding assistant for the engine, server, UI and tests. I designed the game and play-tested it. The demo video's voiceover is synthesized, and the video was recorded from the local build with a simulated crowd.
