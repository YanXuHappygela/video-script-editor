#!/usr/bin/env python3
"""Compose the demo recording (video + audio + filmstrip sprite + transcript JSON)."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
AUDIO = ROOT / "audio"
SLIDES = ROOT / "slides"
WORK = ROOT / "work"
PUBLIC = PROJECT / "public" / "media"
W, H, FPS = 1600, 720, 30

PARAGRAPHS = [
    "I was going to do this, uh, presentation about the GPU workflow. Mostly is that, uh, the presentation is coming from, that, there was a lot of technical jargon when I was, uh, getting to hear this field.",
    "And, like, you know, you don't understand why the things exist and why I got to memorize this technical word. So I figure it's actually better to build a mental model first about the hardware. Then you understand the hardware size, and then you will understand why the software is different.",
    "So unlike the typical CPU programming, there's two key hierarchy that we got to understand, there's a memory hierarchy and there's a thread hierarchy. The memory hierarchy is about the hardware side, and the thread is the programming side.",
    "The memory hierarchy goes registers, shared memory, L2 cache, then global memory. Each level is smaller and faster, so the whole job is to keep reusing whatever is already in the registers.",
    "Threads are grouped into warps of 32, warps into blocks, and blocks into a grid. Get those two hierarchies right, and most GPU performance problems stop looking like magic.",
]

LEAD = 0.9
GAP = 0.55
TAIL = 1.4
PAUSE_COMMA = 0.10
PAUSE_STOP = 0.20


def run(args, **kw):
    subprocess.run(args, check=True, capture_output=True, **kw)


def duration(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    return float(out)


def build_audio(durs):
    """Concatenate narration with breath gaps; return paragraph start times."""
    WORK.mkdir(exist_ok=True)
    timeline = []
    pieces = []
    cursor = LEAD
    for i, d in enumerate(durs):
        silence = LEAD if i == 0 else GAP
        s = WORK / f"sil{i}.wav"
        run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"anullsrc=r=24000:cl=mono",
             "-t", f"{silence:.3f}", "-c:a", "pcm_s16le", str(s)])
        pieces.append(s)
        pieces.append(AUDIO / f"p{i + 1}.wav")
        cursor += silence
        timeline.append(round(cursor, 3))
        cursor += d
    tail = WORK / "sil_tail.wav"
    run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
         "-t", f"{TAIL:.3f}", "-c:a", "pcm_s16le", str(tail)])
    pieces.append(tail)

    listing = WORK / "audio_list.txt"
    listing.write_text("".join(f"file '{p}'\n" for p in pieces))
    out = WORK / "narration.wav"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing),
         "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(out)])
    return out, timeline, cursor + TAIL


def build_video(audio_path, starts, durs, total):
    """One slow zoom per slide, hard cuts on paragraph boundaries."""
    clips = []
    for i, d in enumerate(durs):
        start = starts[i] - (LEAD if i == 0 else GAP)
        dur = d + (LEAD if i == 0 else GAP) + (TAIL if i == len(durs) - 1 else 0)
        out = WORK / f"clip{i + 1}.mp4"
        direction = 1 if i % 2 == 0 else -1
        z = (
            f"zoompan=z='min(max(1.0+{0.00035 * direction}*on,1.0),1.09)'"
            f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={W}x{H}:fps={FPS}"
        )
        run([
            "ffmpeg", "-y", "-loop", "1", "-framerate", "30", "-t", f"{dur:.3f}", "-i", str(SLIDES / f"s{i + 1}.png"),
            "-vf", f"{z},format=yuv420p", "-r", str(FPS),
            "-c:v", "libx264", "-preset", "medium", "-crf", "20",
            "-g", "15", "-keyint_min", "15", "-sc_threshold", "0", str(out),
        ])
        clips.append((out, dur))
        print(f"clip {i + 1}: {dur:.2f}s")

    listing = WORK / "video_list.txt"
    listing.write_text("".join(f"file '{c}'\n" for c, _ in clips))
    silent = WORK / "video_only.mp4"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(listing),
         "-c", "copy", str(silent)])

    final = PUBLIC / "demo.mp4"
    run(["ffmpeg", "-y", "-i", str(silent), "-i", str(audio_path),
         "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", str(final)])
    return final


def build_poster_and_sprite():
    run(["ffmpeg", "-y", "-ss", "2.4", "-i", str(PUBLIC / "demo.mp4"), "-frames:v", "1",
         "-q:v", "3", str(PUBLIC / "demo-poster.jpg")])
    run(["ffmpeg", "-y", "-i", str(PUBLIC / "demo.mp4"), "-vf",
         "fps=2,scale=160:72,tile=10x14", "-frames:v", "1", "-q:v", "4",
         str(PUBLIC / "filmstrip.jpg")])


def word_timings(text, start, dur):
    tokens = [t for t in text.split() if t]
    core = [re.sub(r"[^A-Za-z0-9]", "", t) for t in tokens]
    pauses = []
    for t in tokens:
        if t.endswith((",", ";", ":")):
            pauses.append(PAUSE_COMMA)
        elif t.endswith((".", "!", "?")):
            pauses.append(PAUSE_STOP)
        else:
            pauses.append(0.0)
    weights = [max(1.0, len(c)) + 0.6 for c in core]
    speak = max(0.2, dur - sum(pauses) - 0.12)
    scale = speak / sum(weights)
    words = []
    cursor = start + 0.06
    for i, token in enumerate(tokens):
        d = weights[i] * scale
        words.append({
            "text": token,
            "start": round(cursor, 3),
            "end": round(cursor + d, 3),

        })
        cursor += d + pauses[i]
    return words


def build_transcript(starts, durs):
    words = []
    paragraphs = []
    scenes = []
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    wid = 0
    for i, text in enumerate(PARAGRAPHS):
        pid = f"p{i + 1}"
        sid = f"s{i + 1}"
        paragraphs.append({"id": pid, "speaker": "speaker-1", "sceneId": sid})
        scenes.append({"id": sid, "label": letters[i]})
        for w in word_timings(text, starts[i], durs[i]):
            words.append({
                "id": f"w{wid}",
                "text": w["text"],
                "start": w["start"],
                "end": w["end"],
                "para": pid,
            })
            wid += 1

    data = {
        "project": {
            "title": "GMT20261106-195021_Recording_1600x720",
            "media": {
                "src": "/media/demo.mp4",
                "poster": "/media/demo-poster.jpg",
                "sprite": "/media/filmstrip.jpg",
                "spriteCols": 10,
                "spriteFrames": 140,
                "spriteColWidth": 160,
                "spriteRowHeight": 72,
                "width": W,
                "height": H,
                "fps": FPS,
            },
        },
        "speakers": [{"id": "speaker-1", "name": "Speaker 1", "initial": "S"}],
        "paragraphs": paragraphs,
        "scenes": scenes,
        "words": words,
    }
    target = PROJECT / "src" / "data" / "demo.json"
    target.write_text(json.dumps(data, indent=1))
    return data


def main():
    PUBLIC.mkdir(parents=True, exist_ok=True)
    durs = [duration(AUDIO / f"p{i + 1}.wav") for i in range(len(PARAGRAPHS))]
    audio, starts, total = build_audio(durs)
    print("starts", starts, "total", total)
    final = build_video(audio, starts, durs, total)
    build_poster_and_sprite()
    data = build_transcript(starts, durs)
    print("wrote", final, "words", len(data["words"]))


if __name__ == "__main__":
    main()
