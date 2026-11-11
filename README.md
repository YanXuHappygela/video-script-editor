# VideoScriptEditor

A transcript-first video editor. The transcript *is* the timeline: select words and delete them and
the picture and sound follow, because the player and the export skip the cut ranges. You can also
crop the frame, split the programme at the playhead, delete a segment, import your own MP4 (it is
transcribed on your machine) and export a real MP4 file.

Everything runs in the browser. There is no backend, no upload and no account: the video never leaves
the machine, and the export is produced locally with ffmpeg compiled to WebAssembly.

## Requirements

- **Node.js 20 or 22** (`node -v`)
- **pnpm 9 or newer** (`npm install -g pnpm` if you do not have it)
- A current browser: Chrome or Edge 110+, Safari 16.4+, Firefox 115+

## Run it

```bash
pnpm install
pnpm dev
```

Open <http://localhost:3000>. The app opens on a demo recording so you can try editing immediately;
use **Upload** to bring in your own MP4 (up to 90 minutes).

## Build a production copy

```bash
pnpm build      # type-checks, then writes dist/
pnpm preview    # serves dist/ on http://localhost:3000
```

`dist/` is a plain static folder — any static host works (`npx serve dist`, nginx, S3, GitHub Pages).

## What happens on first use

- **Transcription** downloads the Whisper base English model (about 40 MB) from the Hugging Face CDN
  once per browser profile, then caches it. It runs in a Web Worker, so the interface stays
  responsive; roughly one minute of audio takes about a minute to transcribe on a laptop. The dialog
  shows an estimate and can be cancelled.
- **Export** loads `public/ffmpeg/ffmpeg-core.wasm` (31 MB, already in the repository) — no CDN call.
  A 10 minute recording takes a couple of minutes to encode; the dialog reports progress.
- The only network requests are the font (Google Fonts), the Whisper model on first import, and
  nothing else.

## Project layout

```
index.html            entry document
src/
  main.tsx            React root
  App.tsx             shell, keyboard shortcuts, dialogs
  components/         TopBar, Transcript, Preview, Timeline, SceneRail, ExportDialog, UploadDialog
  state/store.ts      zustand store: document, edits, history, playback, crop
  lib/timeline.ts     derives the programme (kept ranges, scenes, word → time map)
  lib/exporter.ts     ffmpeg.wasm MP4 export, MediaRecorder fallback
  lib/importVideo.ts  MP4 import, audio decode, Whisper transcription, word alignment
  lib/thumbs.ts       filmstrip thumbnails from the sprite sheet
  styles/app.css      whole design system
public/
  media/              demo recording, poster, filmstrip sprite
  ffmpeg/             ffmpeg.wasm core used by the exporter
```

## Notes

- Colours, type and spacing live in `src/styles/app.css`; the layout is a three-row shell (top bar,
  document + preview, timeline dock).
- The demo recording is a short lecture deck, generated for this project; replace
  `public/media/demo.mp4` and `src/data/demo.json` to ship a different default project.
- If port 3000 is taken, run `pnpm dev --port 5173` (the export and transcription do not care about
  the port).
- Very long recordings (over an hour) are supported, but the browser tab needs enough memory for the
  decode; close other heavy tabs if the import dialog stalls.
