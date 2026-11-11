# VideoScriptEditor — delivery outcomes

Status: delivered. Evidence from the automated checks in `scripts/`:

- transcript edits: 9-word drag delete → runtime 0:59.5 → 0:56.4 with "9 words cut"; undo restores 189 words.
- playback: source time advanced 7.0 s while composition advanced 7.0 s before a cut, then jumped 8.83 s → 19.17 s
  across a 26-word deletion (cut skipped).
- crop: 9:16 preset → badge and encoder both 406 × 720.
- export MP4 (ffmpeg.wasm): 61.7 s programme → downloaded 61.73 s file, 1852 frames, H.264 + AAC, 3.5 MB.
- export cancel: cancelled WebM run leaves the dialog idle with no file and no partial download.
- build: `tsc --noEmit` clean, `vite build` → 229 kB JS + 23.6 kB CSS; production preview export verified at 480p.

## 1. Workspace shell matches the reference UI
- Top bar with brand mark, project menu, "View" dropdown, undo/redo, lock + "Personal / recording"
  breadcrumb with rename/export menu, collaborator avatars, comment icon and a dark "Export" pill.
- Two-panel editing row: white transcript document on the left (tab row, editable title, word-count
  meta, action row, speaker block, transcript paragraphs), live preview on the right.
- Right edge scene rail lettered A, B, C… with per-scene runtime, active scene highlight and
  struck-through entries for scenes that were fully deleted.
- Bottom timeline dock: transport row (collapse, volume, Record, play, 1×, Split), timecode readout,
  zoom −/+, tool menu, filmstrip/words toggles, time ruler, filmstrip with a "+" tile and the row of
  transcript word chips aligned under the clips, violet playhead.

## 2. Transcript is the editing surface
- Every word is individually addressable: click seeks the preview to that word, dragging selects a
  word range, shift-click extends, ⌘/Ctrl+A selects the whole document.
- Backspace/Delete removes the selected words from the programme; removed words remain visible as
  struck-through ghosts (toggleable) so the cut can be read and restored.
- Clicking a removed word restores it; "Restore all" restores every cut; undo/redo (⌘Z / ⇧⌘Z) covers
  every edit including fillers, splits, deletions and renames.
- Filler words (uh, um, like, you know, I mean, sort of, kind of, basically, actually…) are marked
  with a wavy underline and can be removed in one undoable action ("Remove fillers" with a count).
- Double-clicking a word allows an inline spelling correction without changing its timing.
- Right-click menu on a selection offers cut from video, restore, split scene at playhead, delete
  scene.
- Deleting words immediately shortens the programme runtime shown in the doc meta and transport.

## 3. Preview follows the text edit
- Playback jumps over deleted words: a cut is created at every removed word, while natural pauses
  inside kept speech are preserved.
- Play/pause (Space), ±1 s (←/→), ±5 s (⇧←/→), start/end (Home/End), speed 0.5×–2×, volume, and a
  click-anywhere timeline scrub keep the video and the playhead in sync.
- Preview stage shows the recording with a floating toolbar: Transform, crop frame, zoom menu,
  aspect ratio menu, Effects, Animation, cropped-output toggle and fullscreen.
- Crop frame is a draggable violet rectangle with eight handles over a dimmed surround; moving it or
  its handles updates the crop in percentages, and dragging a corner keeps the chosen aspect ratio.

## 4. Crop, split and delete clips
- Aspect presets Original, 16:9, 9:16, 1:1, 4:5, 4:3 recentre the crop to the largest frame with that
  display ratio; the output resolution (e.g. 405 × 720 for 9:16) is shown live on the stage and in
  the Transform panel.
- Transform panel exposes numeric X/Y/W/H percentages, "show cropped output", "adjust crop frame",
  output size and a reset for crop + effects.
- Effects panel applies brightness, contrast, saturation and grayscale to the preview and to the
  export.
- Split (S or the Split button) cuts the scene under the playhead into two scenes; the rail, the
  filmstrip and the doc cut markers update immediately.
- Deleting a scene (context menu) removes its words from the programme and the scene is shown as
  removed in the rail.

## 5. Export a real local video file
- Export dialog: file name, MP4 · H.264 / WebM · VP9, resolution (match crop / 1080p / 720p / 480p),
  and a summary of runtime, output size, scenes kept, words cut, segments and colour adjustments.
- MP4 path renders in-browser with ffmpeg.wasm: one frame-exact `select` per kept range, crop, scale,
  colour, H.264 + AAC, faststart; the exported runtime matches the programme runtime
  (verified: 61.7 s programme → 61.73 s file, 406 × 720 for a 9:16 crop).
- Progress bar, live encoder log and cancel; the finished file downloads automatically and can be
  re-downloaded from the dialog.
- If the wasm core cannot load, the app falls back to real-time canvas + MediaRecorder capture and
  says so, so export never dead-ends.

## 6. Demo recording and delivery
- Ship one 1600 × 720 narrated demo recording (five slides, ~63 s programme) with word-level
  timings, a poster and a thumbnail sprite so the editor is usable on first open.
- TypeScript project builds cleanly (`tsc --noEmit` + `vite build`), static output, checkpointed and
  published.

## Revision round 2

- text cursor selection: drag over 13 words selected 13, cut them (runtime 1:03.0 → 0:57.7);
  Shift+ArrowRight x3 selected 4, a plain Arrow collapsed to 1.
- crop: enter, 9:16 preset, check button applied (stage switched to the cropped 406×720 frame,
  toast confirmed); Esc during a second crop restored the applied frame.
- segments: clicking clip B selected it and showed `Delete segment B`; Delete removed its 51 words
  (1:03.0 → 0:48.9) and the emptied clip left the strip.

## Revision round 3

- upload demo.mp4 through the dialog: 188 words, 12 paragraphs, 6 scenes, transcript matches the
  spoken script ("I was going to do this presentation about the GPU workflow…"), last word at 66.8 s
  so the whole recording is covered; blob source readable for export (7.2 MB).
- first import downloads the 45 MB model (~10 s on the test machine), a 69 s recording transcribes
  in about 45 s.
- deleting 26 words produced segments [[0.72,3.10],[14.10,67.24]] and playback jumped source
  2.66 s → 14.57 s while the programme advanced 1.92 s → 2.84 s, so cuts are still skipped.

## Revision round 4

- dialog reads "up to 90 minutes"; a 91 minute file is refused with "Please use a recording shorter
  than 90 minutes." before any decoding or model work, and the 13.7 s custom file still imports
  (45 words, 13.4 s programme).

## Revision round 5

- reproduced with a 5 minute clip: 12 windows x ~19 s = 224 s, and the tab stopped answering polls
  (180 s protocol timeouts) for the whole run, with the bar stuck at 0%.
- after the fix: worker inference, max poll lag 846 ms, progress 1% -> 10% within two windows,
  "window 2 of 12 · 0:19 elapsed · about 4 min left", Stop import ends the run and the demo document
  is unchanged.
- production build verified with the same 5 minute file (window 1 in 19.1 s, no main-thread fallback).

## Revision round 6

- VFR reproduction: 12 s Zoom-style clip (r_frame_rate 30, average 21.2 fps). Old chain exported it at
  8.0 s instead of 11.24 s; the new chain gives 11.27 s, CFR 30 fps, 338 frames, uniform 33 ms spacing.
- static-slide stability after the fix: mean frame-to-frame difference 0.098/255 (max 0.39) on the
  cropped export, and 0.112 (max 0.35) for the full demo export at 406x720.
- full demo export through the UI: programme 66.52 s, file 66.53 s, 1996 frames, 9:16 crop, 49 s encode.

## Revision round 7

- stress: 13 020 word / 109 minute synthetic transcript, "Remove fillers" removes 1 571 words in one
  undoable step; 1 381 segments and 1 380 cut marks render, playhead plays, undo/redo round trip
  works, no page errors.
- chips mounted: 13 020 before -> 64-132 after windowing; scrolling keeps them aligned under clips.
- forced render error shows the recovery card ("The editor hit a problem") instead of a blank tab.
- regression: cut skipping still works from t=0 (source +23.65 s while composition +11.90 s).

## Revision round 8

- reproduction: the supplied 71 min recording loaded with a 12 763 word transcript — click to paint
  568 ms, playback 8 fps with 120-150 ms long tasks, drag selection effectively unusable.
- after: click 23-34 ms, seek 33 ms (was 509 ms), playback 60 fps with zero long tasks, heap 45 → 51 MB
  over 8 s of playback (was 45 → 163 MB), real drag over 26 words in 482 ms.
- end to end with a 90 s excerpt of the same recording: imported in 91 s (136 words, 13 paragraphs),
  drag selected 11 words, Backspace cut them, meta "125 words · 8 scenes · 1:18.9 runtime".
- seeks at 120/900/1800/2300 s land exactly (93-337 ms) and the decoded frames are clean.

## Revision round 9

- root cause: the recording's third `bin_data` track (4254 s) was copied into the export, so the file kept
  the original length and showed black silence after the cut.
- fix: map only `0:v:0` and `0:a:0?`, `-dn -sn`, no metadata or chapters, `-t` at the programme
  duration plus `-shortest`.
- verified: 130.27 s programme → 130.261 s file with two streams (earlier: 130.292 s file carrying a
  3954.52 s data track); 6.18 s cropped 1:1 programme → 720x720, 6.180 s; demo 50.4 s → 50.400 s;
  final frame of the excerpt is real content, not black.

## Revision round 10

- removed controls that only raised a placeholder toast: collaborator avatars and "+", comment bubble,
  magic edit, ⌘E hint, "All projects", "Rename recording", the "Scenes" tab, the document speaker and
  collapse icons, "Add speaker", Record, and the "+" media tile (with its gutter).
- renamed Vellum to VideoScriptEditor in the window title and description, the wordmark, package name,
  route manifest, upload copy and default export filename.
- verified: typecheck clean, no unused imports, timeline starts flush with the panel and the 00:00
  label clears the playhead.
