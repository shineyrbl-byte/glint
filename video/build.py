"""Assemble the Glint demo video: screencast frames + voiceover + captions → glint-demo.mp4 (1920×1080)."""
import json
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
GAP = 0.6
FB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
F = "/System/Library/Fonts/Supplemental/Arial.ttf"
font = lambda p, s: ImageFont.truetype(p, s)
dur = lambda f: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
run = lambda args: subprocess.run(args, check=True, capture_output=True)

lines = [l.strip() for l in open("video/lines.txt") if l.strip()]
marks = json.load(open("video/marks.json"))
titles = ["A daily puzzle for Reddit", "How it plays", "Aim", "Shot 1", "Shot 2", "Shot 3",
          "The crowd spectrum", "Share · streak · flair", "The perfect path", "Every day"]


def frames_to_mp4(dirname, out, start_epoch=None, end_offset=None):
    frames = json.load(open(f"{dirname}/frames.json"))
    t_first = frames[0]["t"] if start_epoch is None else start_epoch
    keep = [f for f in frames if f["t"] >= t_first - 1e-3]
    if end_offset is not None:
        keep = [f for f in keep if f["t"] - t_first <= end_offset]
    with open(f"{dirname}/list.txt", "w") as fh:
        for i, f in enumerate(keep):
            nxt = keep[i + 1]["t"] if i + 1 < len(keep) else f["t"] + 0.5
            fh.write(f"file '{f['name'].split('/')[-1]}'\nduration {max(0.001, nxt - f['t']):.4f}\n")
        fh.write(f"file '{keep[-1]['name'].split('/')[-1]}'\n")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", f"{dirname}/list.txt", "-vf", "fps=30,format=yuv420p",
         "-c:v", "libx264", "-crf", "18", out])
    return keep[-1]["t"] - t_first


s1 = dur("video/vo01.aiff") + GAP
game_len = marks["end"] - marks["2"]
outro = dur("video/vo10.aiff") + GAP + 1.0
frames_to_mp4("video/raw-splash", "video/splash.mp4", end_offset=s1)
frames_to_mp4("video/raw-game", "video/game.mp4", start_epoch=marks["t0"] + marks["2"], end_offset=game_len)
G0 = s1                       # game segment starts here
END = G0 + game_len + outro

# scene start times in the final video
starts = [0.0] + [G0 + marks[str(i)] - marks["2"] for i in range(2, 10)] + [G0 + game_len]


def wrap(d, text, f, maxw):
    out, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw:
            cur = t
        else:
            out.append(cur)
            cur = w
    out.append(cur)
    return out


def panel(path, title, caption, outro_card=False, bezel=True):
    c = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(c)
    for y in range(H):  # vertical night gradient
        k = y / H
        d.line([(0, y), (W, y)], fill=(int(11 + 18 * k), int(10 + 14 * k), int(28 + 34 * k)))
    if outro_card:
        for txt, f, y, col in [("GLINT", font(FB, 170), 330, "#fff1b8"), ("One beam of light a day.", font(F, 58), 540, "#d8d2f5"),
                               ("Play on r/glint_dailyy_dev", font(F, 40), 660, "#ffd56a"), ("A new board every day at 00:00 UTC", font(F, 34), 730, "#9d96c8")]:
            d.text(((W - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=col)
        c.save(path)
        return
    # phone bezel on the left (the game video is overlaid inside it)
    if bezel:
        d.rounded_rectangle([170, 22, 170 + 553, 22 + 1036], radius=46, fill="#05040d", outline="#3b3566", width=4)
    else:  # the feed card: a landscape frame like a Reddit post
        d.rounded_rectangle([46, 290, 46 + 728, 290 + 456], radius=22, fill="#05040d", outline="#3b3566", width=4)
    x0 = 820
    d.text((x0, 150), "GLINT", font=font(FB, 64), fill="#fff1b8")
    d.text((x0, 240), title, font=font(FB, 52), fill="#ffd56a")
    fc = font(F, 46)
    for i, l in enumerate(wrap(d, caption, fc, 980)):
        d.text((x0, 360 + i * 64), l, font=fc, fill="#f2eefe")
    d.text((x0, H - 90), "Devvit Web · Reddit Game of the Day Hackathon 2026", font=font(F, 28), fill="#7f78ad")
    c.save(path)


import os
os.makedirs("video/panels", exist_ok=True)
segs, srt = [], []
for i, line in enumerate(lines):
    a = starts[i]
    b = starts[i + 1] if i + 1 < len(starts) else END
    display = line.replace("U.T.C.", "UTC")
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+", display) if p.strip()]
    merged = []
    for p in parts:
        if merged and len(merged[-1]) < 40:
            merged[-1] += " " + p
        else:
            merged.append(p)
    speak = dur(f"video/vo{i + 1:02}.aiff")
    total = sum(len(p) for p in merged)
    t = a
    for j, p in enumerate(merged):
        span = speak * len(p) / total if j < len(merged) - 1 else (b - t)
        path = f"video/panels/{i + 1:02}_{j}.png"
        panel(path, titles[i], p, outro_card=(i == len(lines) - 1), bezel=(i != 0))
        segs.append((path, span))
        srt.append((t, t + span, p))
        t += span

with open("video/panels/list.txt", "w") as fh:
    for p, s in segs:
        fh.write(f"file '{p.split('/')[-1]}'\nduration {s:.3f}\n")
    fh.write(f"file '{segs[-1][0].split('/')[-1]}'\n")


def ts(x):
    ms = int(round(x * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


with open("video/glint-demo.srt", "w") as fh:
    for k, (a, b, p) in enumerate(srt, 1):
        fh.write(f"{k}\n{ts(a)} --> {ts(b)}\n{p}\n\n")

# voiceover: each clip placed at its scene start
inputs, filt = [], []
for i in range(len(lines)):
    inputs += ["-i", f"video/vo{i + 1:02}.aiff"]
    delay = int(round((starts[i] + 0.25) * 1000))
    filt.append(f"[{i}:a]aresample=44100,adelay={delay}|{delay}[a{i}]")
filt.append("".join(f"[a{i}]" for i in range(len(lines))) + f"amix=inputs={len(lines)}:normalize=0,apad,atrim=0:{END:.3f}[aout]")
run(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[aout]", "-ac", "2", "video/voice.wav"])

# composite: panels as the base, splash then game overlaid in the phone, voice on top
run([
    "ffmpeg", "-y",
    "-f", "concat", "-safe", "0", "-i", "video/panels/list.txt",
    "-i", "video/splash.mp4", "-itsoffset", f"{G0:.3f}", "-i", "video/game.mp4", "-i", "video/voice.wav",
    "-filter_complex",
    "[0:v]fps=30,format=yuv420p,tpad=stop_mode=clone:stop_duration=3[bg];"
    "[1:v]scale=720:-2[sp];[2:v]scale=-2:1016[gm];"
    f"[bg][sp]overlay=x=50:y=294:enable='between(t,0,{G0:.3f})'[v1];"
    f"[v1][gm]overlay=x=180+(533-w)/2:y=32:enable='between(t,{G0:.3f},{G0 + game_len:.3f})'[v]",
    "-map", "[v]", "-map", "3:a", "-t", f"{END:.3f}",
    "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
    "video/glint-demo.mp4",
])
print(f"done: {END:.1f}s")
