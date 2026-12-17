# VideoScriptEditor

Edit video by editing its transcript. Select words in the script and delete them — the picture and
the sound follow, because the player and the export skip exactly those ranges. Crop the frame, split
the programme at the playhead, delete a segment, then export a real MP4.

Everything runs in the browser: no backend, no upload, no account. The recording never leaves your
machine, and the export is encoded locally with ffmpeg compiled to WebAssembly.

![The VideoScriptEditor workspace: the editable transcript on the left, the preview with crop controls on the right, and the filmstrip with word chips below](docs/editor.png)

## Features

- **Transcript editing.** Drag to select words (or click one and extend with ⇧←/⇧→), press
  ⌫/Delete to cut them. Cut words stay visible as struck-through text, and can be restored by
  double-clicking them or with **Removed words → Restore all**.
- **Filler removal.** One click finds and cuts every "um", "uh", "like", "you know" and friends as a
  single undoable step.
- **Frame-accurate cuts.** Deleting a word removes only its time range; the remaining audio and video
  are rejoined without drift.
- **Crop.** Pick an aspect ratio (Original, 1:1, 4:5, 9:16, 16:9), drag the frame or its handles, and
  press the check to apply. The crop applies to the preview and to the exported file.
- **Split and delete segments.** Split at the playhead, click a segment in the filmstrip, then delete
  it — the transcript and the timeline stay in sync.
- **Import your own MP4.** Up to 90 minutes; audio is transcribed on-device with Whisper and aligned
  to word-level timestamps, so the highlight follows the voice.
- **Export.** MP4 (H.264/AAC) through ffmpeg.wasm, or WebM through real-time capture as a fallback.
  Output length is exactly the edited programme, never the length of the source.

## Requirements

- **Node.js 20 or 22** — `node -v`
- **pnpm 9 or newer** — `npm install -g pnpm` if you do not have it
- A current browser: Chrome or Edge 110+, Safari 16.4+, Firefox 115+

## Install and run locally

```bash
git clone https://github.com/YanXuHappygela/video-script-editor.git
cd video-script-editor
pnpm install
pnpm dev
```

Open <http://localhost:3000>. The editor opens on a bundled demo recording so you can try it
immediately; use **Upload** to bring in your own MP4.

Production build:

```bash
pnpm build      # type-checks, then writes dist/
pnpm preview    # serves dist/ on http://localhost:3000
```

`dist/` is a plain static folder — `npx serve dist`, nginx, S3 or GitHub Pages all work. There is no
server-side component.

## How to use it

### 1. Start a project

The demo recording loads by default. To edit your own file, press **Upload**, drop an MP4 (up to 90
minutes) and wait for transcription — roughly real time on a laptop, with a live progress estimate
and a Cancel button. The first import downloads the Whisper base English model (about 40 MB) once per
browser profile.

### 2. Edit the script

| To do this | Do that |
| --- | --- |
| Select a word | Click it |
| Select several words | Drag across them, or ⇧← / ⇧→ |
| Select everything | ⌘A / Ctrl+A |
| Cut the selection | ⌫ / Delete |
| Restore a cut word | Double-click it, or **Removed words → Restore all** |
| Cut every filler word | **Remove fillers** |
| Undo / redo | ⌘Z / ⇧⌘Z |

Cut words remain in the document with a strikethrough, so you can always see what was removed and put
it back. The header shows the live result: word count, scene count, runtime and how many words were
cut.

### 3. Move around

Click any word to seek to it. Play with **Space**, step with ←/→ in the text, nudge the playhead 5 s
with ⌥←/⌥→, jump to the ends with Home/End. The scene rail on the right lists every scene with its
duration; click one to jump there.

### 4. Crop

Press **Crop** (or the aspect chip) → choose a ratio → drag the violet frame or its eight handles →
press the check to apply, Esc to cancel. The badge under the preview shows the output size, and the
crop is applied to the export.

### 5. Split and delete segments

Put the playhead where you want a boundary and press **Split** (or `S`). Click a segment in the
filmstrip to select it, then press **Delete segment** (or Delete). Deleting a segment cuts its words
too, so the transcript always matches the video.

### 6. Export

Press **Export**, choose MP4 (precise, ffmpeg.wasm) or WebM (real-time capture), and export. The
dialog reports progress and the browser saves the file. The file's duration equals the edited
programme, not the source recording.

MP4 exports have three encoder modes:

| Mode | x264 settings | Use it when |
| --- | --- | --- |
| Fast | `ultrafast · crf 28` | you want the file now; roughly twice as fast, two to three times larger |
| Balanced (default) | `superfast · crf 26` | the best speed for the file size — smaller *and* faster than the old default |
| High quality | `veryfast · crf 20` | you will re-encode or archive the result |

![Export dialog](docs/export-dialog.png)

Long programmes are also split across CPU cores automatically (see [Export speed](#export-speed)).

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| Play / pause | Space |
| Cut selected words | ⌫ / Delete |
| Delete selected segment | Delete |
| Move the text caret | ← / → |
| Extend the selection | ⇧← / ⇧→ |
| Select all words | ⌘A / Ctrl+A |
| Split segment at playhead | S |
| Nudge the playhead 5 s | ⌥← / ⌥→ |
| Go to start / end | Home / End |
| Apply a crop | Enter |
| Cancel a crop | Esc |
| Undo / redo | ⌘Z / ⇧⌘Z |
| Export video | ⌘E |

## How it works

The document is the source of truth: a list of words with start/end times. Deleting words marks them
as cut, and `src/lib/timeline.ts` derives a *programme* from the kept words — a set of kept ranges,
their cumulative offsets, and the mapping from every word to its position in the programme. The
player seeks across cut ranges, the filmstrip draws the kept ranges, and the exporter turns each kept
range into a `select` term so ffmpeg cuts picture and sound in one pass.

Transcription uses `Xenova/whisper-base.en` (int8) through Transformers.js on ONNX Runtime Web in a
Web Worker, in 30-second windows with 4-second overlap, requesting word-level timestamps.

## Export speed

H.264 export is the slow part of the app, and the bundled ffmpeg.wasm core is built without SIMD or
threads (`libx264` logs `using cpu capabilities: none!`), so a single encoder is pure C on one core.
Two things make it faster.

**The preset.** Measured on a 40-second cut of a 1600x720 30 fps screen recording, same filters:

| Settings | Wall time | File size |
| --- | --- | --- |
| `veryfast · crf 20` (the old default) | 79.8 s | 2.06 MB |
| `superfast · crf 26` (balanced) | 61.7 s | 1.93 MB |
| `ultrafast · crf 28` (fast) | 39.1 s | 5.97 MB |

**The workers.** The programme is cut into up to four contiguous parts of equal length, each encoded
in its own ffmpeg.wasm instance on its own core, then joined with the concat demuxer (stream copy) and
muxed with a single audio pass. Audio is never split: AAC pads every seam to a frame boundary, which
would drift the sound away from the picture. Part frame counts are cumulative, so the joined file has
exactly the frames a single-pass encode would produce.

Measured end to end on a 50-second programme (1600x720, three cuts) on a six-core machine:

| Export | Wall time | File size |
| --- | --- | --- |
| Old default — `veryfast · crf 20`, one worker | 104.6 s | 3.01 MB |
| High quality — same settings, three workers | 44.8 s | 3.00 MB |
| Balanced — `superfast · crf 26`, three workers | 36.2 s | 2.75 MB |
| Fast — `ultrafast · crf 28`, three workers | 24.7 s | 7.28 MB |

So the default is 2.9x faster than before and slightly smaller, while the multi-worker join alone
accounts for 2.3x at unchanged quality. A 71-minute recording is still a long encode — it is a
browser-side wasm encoder — but it is now roughly a third of the wait.

The number of workers follows the machine: one per core, capped at four, and scaled down for large
source files because every worker keeps its own copy of the recording in wasm memory. If anything
goes wrong the export falls back to a single pass automatically; append `?workers=1` to the URL to
force that path.

## Project layout

```
index.html            entry document
src/
  main.tsx            React root
  App.tsx             shell, keyboard shortcuts, dialogs
  components/         TopBar, Transcript, Preview, Timeline, SceneRail, ExportDialog, UploadDialog
  state/store.ts      zustand store: document, edits, history, playback, crop
  lib/timeline.ts     derives the programme (kept ranges, scenes, word → time map)
  lib/exporter.ts     ffmpeg.wasm MP4 export (presets, parallel workers), MediaRecorder fallback
  lib/importVideo.ts  MP4 import, audio decode, Whisper transcription, word alignment
  lib/thumbs.ts       filmstrip thumbnails from the sprite sheet
  styles/app.css      the whole design system
public/
  media/              demo recording, poster, filmstrip sprite
  ffmpeg/             ffmpeg.wasm core used by the exporter
docs/editor.png       screenshot used above
```

## Troubleshooting

- **Port 3000 is taken** — `pnpm dev --port 5173`.
- **Import seems stuck** — the first run downloads the model; watch the dialog's estimate. Close other
  heavy tabs if memory is tight, and note that a 90-minute file takes about as long to transcribe.
- **Export falls back to WebM** — ffmpeg.wasm needs roughly 1 GB of free memory for long recordings.
  The dialog says which encoder produced the file.
- **Export is slower than expected** — try the Fast encoder mode, close other heavy tabs, and check
  the encoder log for `parallel encode: N workers`. Add `?workers=1` to the URL to rule the
  multi-worker path out.
- **Safari** — requires 16.4+; Chrome handles very long recordings more comfortably.
- **Nothing is stored server-side** — reloading the page returns to the demo recording, so export what
  you need before closing the tab.

## Licence

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Yan Xu.

The app code is MIT. Two bundled pieces carry their own terms: the ffmpeg core in
`public/ffmpeg` is a GPLv3 build of FFmpeg (it includes x264, which is what makes H.264 export
possible), so redistributing a build that contains it means honouring the GPL for that binary; the
Whisper weights downloaded on first import are MIT from OpenAI, and Transformers.js is Apache-2.0.

## Notes

- The demo recording and its transcript are generated for this project; replace `public/media/demo.mp4`
  and `src/data/demo.json` to ship a different default project.
- The only network requests are the web font, the Whisper model on first import, and nothing else.
