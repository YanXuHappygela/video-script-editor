# VideoScriptEditor — transcript-first video editor

## What we are building

A browser video editor that looks and behaves like the attached reference: a transcript
document on the left, a live preview with a crop frame on the right, a filmstrip timeline at the
bottom. The transcript **is** the edit: deleting words removes that audio/video from the program,
so the preview and the export jump over the deleted speech.

Everything runs client-side (no backend): a static Vite/React app deployed as static output.

## Reference design (from the screenshot)

The user supplied a UI reference, so that style is reused rather than invented.

- **Design movement**: editorial "document as editor" — a paper-like workspace that borrows the
  calm of a writing app (Descript / Google Docs) instead of a dark NLE.
- **Core principles**: (1) the transcript is the primary surface, everything else is secondary
  chrome; (2) one accent colour — electric violet — marks every "edit state" (playhead, crop frame,
  selection, filler words); (3) hairline borders and soft white panels, never heavy chrome;
  (4) numbers and timecodes use tabular figures so the timeline feels instrument-like.
- **Colour philosophy**: warm paper greys (#F5F4F1 canvas, #FFFFFF panels, #E7E4DE hairlines) keep
  long reading sessions low-strain; near-black ink (#1B1A18) for text; a single violet (#6C4BF4) as
  the "this is editable" signal; Export is a near-black pill so the one irreversible action reads
  as deliberate.
- **Layout paradigm**: a workspace with a fixed top bar, a two-column editing row (document 54% /
  preview 46%) that collapses, and a full-width timeline dock pinned to the bottom. A slim scene
  rail (A, B, C…) sits on the far right edge, like margin tabs.
- **Signature elements**: the strikethrough "ghost" of removed words; the wavy filler underline;
  the violet crop rectangle with corner handles floating over a letterboxed video.
- **Interaction philosophy**: destructive edits are one keystroke and always reversible (undo);
  hover reveals intent (word play, scene letter); nothing modal except export.
- **Animation**: 120–180 ms ease-out for panels and popovers, no bounce; playhead moves on rAF,
  never CSS-transitioned; deleted words collapse with a 160 ms width/opacity transition.
- **Typography**: Inter (UI 12–13 px, transcript 19 px/1.85), tabular numerals for timecodes;
  transcript measure capped near 62 characters for readability.
- **Brand essence**: "the transcript is the timeline" — for people who would rather edit words than
  waveforms. Precise, calm, tactile.
- **Voice**: plain, verb-first, no exclamation marks. "Delete a sentence, the video follows."
  "14 scenes, 3 of them trimmed."
- **Wordmark**: `VideoScriptEditor` in tightly-tracked Inter SemiBold next to a mark of two vertical
  cut marks splitting a rounded square.
- **Signature colour**: violet #6C4BF4.

## Product behaviour

### Transcript editing (primary)
- Words are the model. Each word carries source start/end, paragraph, speaker, deleted flag,
  filler flag.
- Click a word → playhead jumps there. Drag across words → word-level selection with a visible
  violet highlight. Shift-click extends. ⌘/Ctrl+A selects the whole document.
- Delete / Backspace marks the selection deleted. Removed words stay visible (toggleable) with a
  strikethrough + 35% opacity so the edit is legible and reversible.
- ⌘/Ctrl+Z undo, ⇧⌘Z redo (history of word/marker/crop/effect state).
- Double-click a word → inline text correction (spelling fixes without touching timing).
- Filler words (uh, um, like, you know, i mean, sort of, basically…) are detected and marked with a
  wavy underline; "Remove fillers" removes every one in a single undoable action; "Restore all"
  brings back every removed word.
- Context menu on a selection: remove, restore, split scene here, delete scene.

### Playback engine
- The program is derived: consecutive kept words join into segments when they are adjacent in the
  kept sequence and separated by less than 50 ms; every deleted gap and every split point starts a
  new segment. Segments have composition times, so duration shrinks as text is deleted.
- Playback uses the native `<video>` element. A rAF loop drives composition time, seeks when the
  playhead crosses a segment boundary, and pauses at the program end. Deleted speech is never heard.
- Transport: play/pause (Space), step 1 frame (←/→ when paused? use ±1 s), speed 0.5–2×, volume,
  Split (S) at playhead, skip to start/end, Record button (documented as not available).

### Preview + crop
- 16:9 stage with the video letterboxed inside; a violet crop rectangle with 8 handles, dimmed
  surroundings (`mask`), and drag-to-move. Aspect presets 16:9, 9:16, 1:1, 4:5, 4:3 recentre the
  rect. Crop is stored in normalized source coordinates so it survives resizing.
- Floating toolbar over the stage: Transform, crop, zoom (fit/percentage), Effects, Animation,
  aspect ratio, fullscreen. Effects = brightness / contrast / saturation / grayscale applied to the
  stage via CSS filter and to the export via ffmpeg `eq`/`hue`.
- Right rail: lettered scene tabs (A…N) that seek and highlight the active scene.

### Timeline dock
- Transport row: expand, volume, Record, play, speed, Split; right side: zoom −/+ (px/second,
  shown as %), pointer tool, transcript-strip toggle, scene-grid toggle.
- Ruler with second ticks that adapts to zoom; playhead spans ruler, filmstrip and word chips.
- Filmstrip: one clip block per scene sized by duration, thumbnails sampled from a pre-generated
  sprite; scene name and duration on hover; selection outline on the active scene.
- Word chips row: every kept word as a lavender chip in time order under the filmstrip, clicking
  seeks, clicking a deleted gap is impossible (it does not exist in the program).
- "+" tile at the head of the filmstrip → Import (documented as unavailable in the demo build, so
  the tile is a labelled "no media" affordance instead of a dead button).

### Export
- Dialog with filename, resolution (match program / 720p / 480p), format (MP4 H.264 primary,
  WebM VP9 fallback), a summary line (duration, scenes, cuts, crop), progress bar and log tail.
- MP4 path: `@ffmpeg/ffmpeg` 0.12 single-thread core served from `/ffmpeg/`. Segments are written
  to a concat list with `inpoint`/`outpoint`, re-encoded with libx264 + AAC, then crop/scale/eq are
  applied; the result downloads via a blob URL.
- If the wasm core cannot load, the app automatically falls back to a real-time canvas +
  MediaRecorder capture of the same program (VP9/WebM), and says so in the dialog.

## Demo media

The reference shows a Google Meet recording of a GPU lecture. We ship one generated recording so
the editor is usable immediately: five 1600×720 slides rendered from HTML, narrated with TTS, cut
together with a slow Ken Burns move, ~45 s, H.264 with frequent keyframes (fast seeking). Word
timings are derived from the per-paragraph audio durations and distributed by syllable weight.
Assets: `public/media/demo.mp4`, `public/media/demo-poster.jpg`, `public/media/filmstrip.jpg`
(thumb sprite), `src/data/demo.json` (words/paragraphs/scenes).

## Project structure

```
index.html, vite.config.ts, tsconfig.json, package.json
public/            manus-routes.json, media/*, ffmpeg/* (wasm core)
src/main.tsx
src/App.tsx                  layout + keyboard map + global dialogs
src/state/store.ts           zustand store: project, selection, transport, history, ui
src/lib/timeline.ts          segment/program derivation, comp↔source mapping, scene groups
src/lib/fillers.ts           filler lexicon + detection
src/lib/thumbs.ts            sprite frame lookup helpers
src/lib/exporter.ts          ffmpeg.wasm pipeline + MediaRecorder fallback
src/data/demo.json           generated transcript + media metadata
src/components/TopBar.tsx
src/components/Transcript.tsx        document panel, selection, inline edit, context menu
src/components/Preview.tsx           stage, crop overlay, floating toolbar
src/components/SceneRail.tsx
src/components/Timeline.tsx          transport, ruler, filmstrip, word chips, playhead
src/components/ExportDialog.tsx
src/components/panels/*.tsx          Transform / Effects / View popovers
src/styles/*.css                     tokens, layout, components
```

## Build and deploy

Static build (`pnpm build` → `dist`), preview on the configured port, publication through the
declared static `build` config. No server, database or auth.

## Implementation notes (final)

- **Cut model.** `buildProgram()` walks every word in order. A deleted word closes the current
  playback segment, so only real edits become cuts; kept words up to 0.6 s apart stay inside one
  segment, which preserves natural breaths. The programme duration is the sum of segment lengths,
  and every word keeps a composition-time span (`wordComp`) used by the chips, the seek logic and
  the active-word highlight.
- **Preview playback.** `<video>` time drives the composition clock inside a rAF loop: when the
  element reaches the end of the current segment the next segment's `start` is written to
  `currentTime`, which is what makes deleted words disappear from playback.
- **Export.** The kept ranges become one `select='(gte(t,a)*lt(t,b))+…'` expression shared by
  `-vf` and `-af`, followed by `setpts=N/FRAME_RATE/TB` (and the crop/scale/eq chain) and
  `aselect` + `asetpts=N/SR/TB`. A single decode/encode pass therefore cuts frame-accurately for
  any number of segments; a 61.7 s programme exported to a 61.73 s file. ffmpeg.wasm
  (single-thread core in `public/ffmpeg`) runs with `-preset ultrafast`, and a canvas +
  MediaRecorder path is the fallback if the wasm core cannot load.
- **Demo media.** `media/make_slides.py` renders five 1600×720 slides from Inter, the narration was
  generated per paragraph, and `media/build_media.py` composes the MP4 (slide stills + narration +
  sub-titles burned as nothing) and emits `src/data/demo.json` with word-level timings, a 2 fps
  thumbnail sprite and the poster.

## Revision: text-cursor editing, crop confirm, segment delete

- **Selection model.** Words are a text surface: the pointer is an I-beam, a press sets the caret
  and a drag (or Shift-click, or Shift+Arrow) extends the range from the anchor, so any number of
  words can be selected and cut at once. Arrows walk the caret word by word and seek the preview,
  Alt+Arrow nudges the playhead 5 s. Store `caret` tracks the insertion point.
- **Crop-only preview toolbar.** Effects, animation, zoom and the transform panel are gone; the
  toolbar offers Crop, the aspect presets and, while framing, `Apply crop` (check) + cancel.
  `enterCrop()` snapshots the current rect, `confirmCrop()` locks the crop into the preview and the
  export, `cancelCrop()` restores the snapshot. Enter applies, Esc cancels. The crop panel keeps the
  numeric fields, output size and reset.
- **Segment selection.** Clicking a filmstrip clip selects it (`sceneSel`), highlights it in violet
  and reveals `Delete segment X` in the transport; Delete/Backspace removes the segment's words.
  Selecting words clears the segment selection and vice versa.

## Revision: MP4 import and on-device transcription

- **Import.** The top bar's Upload button (or a drop on the dialog) takes an MP4/MOV/WebM up to
  45 minutes. `src/lib/importVideo.ts` probes the file, renders a poster and a 2 fps filmstrip
  sprite, decodes the audio to 16 kHz mono through `AudioContext`, transcribes it and returns a
  complete `ProjectDoc`. The blob URL is the media source, so nothing leaves the browser.
- **Transcription.** Whisper base.en (`Xenova/whisper-base.en`, q8, WASM via transformers.js) runs
  in 30 s windows with 4 s overlap; word timestamps are offset per window and de-duplicated at the
  seams. Windows are used because the pipeline's own long-form chunking dropped the tail of a 69 s
  clip (words stopped at 56 s instead of 67 s).
- **Timing.** The demo transcript was re-timed against the model's word timestamps by sequence
  alignment, keeping its "uh"/"like" fillers, so the shipped recording is in sync too. The
  transcription of the demo recording matches the real speech onset measured with `silencedetect`
  within 0.3 s.
- **Document swap.** The store now holds `doc`; `loadDoc()` rebuilds the programme, fillers and
  history for the new recording. `JOIN_GAP` went from 0.6 s to 2.5 s so real pauses inside a
  recording are preserved instead of being trimmed as if they were edits.

## Revision: 90 minute ceiling

- `MAX_SECONDS` in `importVideo.ts` is 90 minutes; the dialog states the new ceiling and warns that
  processing runs at roughly real time, so an hour-long recording needs patience.
- The transcription window loop now reports an estimate ("about 3 min left") computed from the
  windows already finished, which matters once imports run for tens of minutes.

## Revision: long recordings no longer freeze

- Measured cause: each 30 s window of Whisper base.en takes ~19 s on this machine, and ONNX ran on
  the main thread, so a 47 minute file blocked the tab for the whole transcription — indistinguishable
  from a hang. Progress sat at 0% because the ratio only advanced between windows.
- `env.backends.onnx.wasm.proxy = true` moves inference into a worker; the editor, the spinner and the
  cancel button stay live (measured worst-case round trip 846 ms instead of a 180 s stall).
- `importVideo` accepts an `AbortSignal`; the dialog owns an `AbortController`, "Stop import" aborts
  between windows, and the previous recording is left untouched.
- Progress reports window, elapsed clock and remaining estimate from the measured window time, so a
  long recording shows "window 3 of 12 · 0:37 elapsed · about 3 min left" instead of 0%.
- If the worker cannot start in a given browser the first call falls back to the main thread silently.

## Revision: export stability

- Root cause found on a variable-frame-rate clip (Zoom-style screen recordings, which also explains
  the `GMT..._Recording_1600x720` title): `setpts=N/FRAME_RATE/TB` assumed a constant rate, so a
  7.9 s span exported as 5.6 s. Video ran ~28% ahead of its own audio, and the player compensated by
  repeating and skipping frames — the "vibration" on a static slide.
- The chain now normalises first: `fps=<rate>,select=...,setpts=N/FRAME_RATE/TB,crop,scale,setsar=1`
  with `-fps_mode cfr -r <rate>`. The rate comes from the demuxer header, preferring `tbr` (the
  nominal grid) over `fps` (an average on VFR files) and snapping to 24/25/30/50/60, with 30 for
  slide decks recorded below 20 fps.
- Encode moved from `ultrafast crf 22` (no deblocking, visible flicker on flat gradients) to
  `veryfast crf 20 -tune stillimage -g 2s`, and the crop origin/size are now even and clamped so
  4:2:0 chroma stays aligned. Lanczos for the upscale, `setsar=1` on the output.
- Canvas fallback rounds its source rectangle, so a fractional crop no longer resamples per frame.

## Revision: surviving a long transcript

- A 90 minute import plus thousands of words could take the renderer down. Three defences:
  1. `releaseModel()` disposes the whisper session and its worker as soon as transcription ends;
     the weights stay in the HTTP cache, so the next import reloads in seconds (verified: two
     consecutive imports of the same file, 22 s then 19 s).
  2. The transcript chips in the timeline are windowed: only chips inside the scroll viewport plus
     a 600 px margin are mounted, quantised to 400 px so playback auto-scroll does not re-render.
     A 13 000 word document now mounts ~100 chips instead of 13 020.
  3. An `ErrorBoundary` replaces a dead page with a card that names the failure and offers reload.
- Stress evidence: 13 020 words, 1 571 fillers removed in one step -> 1 381 segments, 1 380 cut
  marks, page alive, heap 139 MB (was 13 020 mounted chips before the windowing).

## Revision: editing a feature-length transcript

Reproduced with the supplied 71 minute Zoom recording (1600x720, 25 fps, 108 MB). Every click in the
transcript cost ~570 ms and every playback frame ~130 ms, so the editor felt corrupted and could be
killed by the browser. Causes, all fixed:

1. `openContext` was recreated on every render, which invalidated the memo on every paragraph: a caret
   move rebuilt all 12 763 word spans. Wrapped in `useCallback`; paragraphs are now `ParaRow` memos
   keyed on primitives, so a click re-renders one paragraph. Click cost 568 ms → 23 ms.
2. `wordAtComp` allocated `Object.entries` over the whole transcript on every call, i.e. once per
   animation frame. `Program.order` keeps a sorted array and the lookup is a binary search.
3. The filmstrip built one thumbnail per 66 px across the whole programme: 8 000 nodes for 71 minutes.
   Cells are clipped to the visible scroll window, and the ruler ticks are memoised.
   Playback on a 12 000 word document went from 8 fps with 150 ms stalls to 60 fps with none.
4. The chip strip is a memo component and the spoken word is a single overlay element instead of a
   class on twelve thousand buttons.

## Revision: the export is as long as the cut

The supplied Zoom recording contains three streams: audio, video and a `bin_data` timecode track
that lasts the whole 4254 s. `ffmpeg` maps that data stream by default, so it survived into the
export with its original length: players then reported a file as long as the recording, playing the
real cut first and black silence for the remainder. The export now maps `0:v:0` and `0:a:0?` only,
drops data/subtitle streams and metadata, and caps the output at the programme duration with
`-t` and `-shortest`.

Evidence (3 minute excerpt of the same recording, 51 words cut, programme 130.27 s):
before the fix the file had a `bin_data` stream of 3954.52 s; after it holds exactly two streams and
runs 130.261 s, with a real final frame. The cropped 1:1 export of a 6.18 s programme is 720x720 and
6.180 s.

## Revision: only working controls

Every control that opened a placeholder toast was removed rather than left in place: the collaborator
avatars and comment bubble, the magic-edit button, the ⌘E hint, the "All projects" and "Rename
recording" menu items, the "Scenes" tab, the document's speaker/collapse icons, the "Add speaker"
button, the Record button and the "+" media tile in the timeline gutter (the gutter itself is gone, so
the filmstrip now starts at the panel edge). The project is named VideoScriptEditor in the window
title, the wordmark, the package, the route manifest and the default export filename.
