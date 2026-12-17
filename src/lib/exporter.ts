import type { Program } from './timeline';
import type { Effects, MediaMeta, Rect } from './types';

export type ExportFormat = 'mp4' | 'webm';

/**
 * libx264 in wasm has no SIMD and no threads, so the preset is the only real
 * speed lever. Measured on a 40 s cut of a 1600x720 30 fps screen recording:
 * `veryfast · crf20` 80 s / 2.06 MB, `superfast · crf26` 62 s / 1.93 MB,
 * `ultrafast · crf28` 39 s / 5.97 MB.
 */
export type ExportQuality = 'fast' | 'balanced' | 'high';

const ENCODERS: Record<ExportQuality, { preset: string; crf: string }> = {
  fast: { preset: 'ultrafast', crf: '28' },
  balanced: { preset: 'superfast', crf: '26' },
  high: { preset: 'veryfast', crf: '20' },
};

export type ExportRequest = {
  program: Program;
  crop: Rect;
  effects: Effects;
  media: MediaMeta;
  format: ExportFormat;
  /** encoder speed/quality trade-off, defaults to `balanced` */
  quality?: ExportQuality;
  /** target height in px, or null to keep the cropped source size */
  height: number | null;
  onProgress: (ratio: number, message: string) => void;
  onLog: (line: string) => void;
  cancelled: { value: boolean };
};

export type ExportResult = {
  blob: Blob;
  extension: string;
  method: string;
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function outputSize(crop: Rect, media: MediaMeta, height: number | null) {
  const rawW = crop.w * media.width;
  const rawH = crop.h * media.height;
  if (!height) return { width: even(rawW), height: even(rawH) };
  const w = (rawW / rawH) * height;
  return { width: even(w), height: even(height) };
}

function filterChain(
  crop: Rect,
  media: MediaMeta,
  effects: Effects,
  height: number | null,
  rate: number,
) {
  // chroma is subsampled: odd origins and sizes make 4:2:0 shifts visible
  const x = Math.max(0, Math.floor((crop.x * media.width) / 2) * 2);
  const y = Math.max(0, Math.floor((crop.y * media.height) / 2) * 2);
  const w = Math.min(media.width - x, even(crop.w * media.width));
  const h = Math.min(media.height - y, even(crop.h * media.height));
  const parts: string[] = [];
  if (!(crop.x === 0 && crop.y === 0 && crop.w === 1 && crop.h === 1)) {
    parts.push(`crop=${w}:${h}:${x}:${y}`);
  }
  if (height) parts.push(`scale=-2:${even(height)}:flags=lanczos`);
  const b = effects.brightness / 100;
  const c = 1 + effects.contrast / 100;
  const s = Math.max(0, 1 + effects.saturation / 100);
  if (Math.abs(b) > 0.001 || Math.abs(c - 1) > 0.001 || Math.abs(s - 1) > 0.001) {
    parts.push(`eq=brightness=${b.toFixed(3)}:contrast=${c.toFixed(3)}:saturation=${s.toFixed(3)}`);
  }
  if (effects.grayscale > 0.5) {
    parts.push(`hue=s=${Math.max(0, 1 - effects.grayscale / 100).toFixed(3)}`);
  }
  parts.push(`setsar=1`);
  return { chain: parts.join(','), rate };
}

/**
 * Screen recordings are usually variable frame rate, and `setpts=N/FRAME_RATE/TB`
 * assumes a constant one: a 7.9 s clip exported as 5.6 s. Normalising to a fixed
 * grid first keeps the cut in real time and stops the player repeating frames.
 */
function pickFps(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 30;
  if (raw < 20) return 30;
  if (raw > 55) return 60;
  if (raw >= 45) return 50;
  if (raw >= 27) return 30;
  if (raw >= 23) return 24;
  return 25;
}

function parseFps(lines: string[]): number {
  for (const line of lines) {
    if (!/Video:/.test(line)) continue;
    // `tbr` is the nominal grid a screen recorder stamps frames on, while `fps`
    // on a variable-rate file is only the average (often 20-22 for 30 fps grids)
    const tbr = /([\d.]+)\s*tbr/.exec(line);
    if (tbr) {
      const value = Number.parseFloat(tbr[1]);
      if (Number.isFinite(value) && value >= 1 && value <= 240) return value;
    }
    const fps = /([\d.]+)\s*fps/.exec(line);
    if (fps) return Number.parseFloat(fps[1]);
  }
  return 30;
}

/* ------------------------------------------------------------------ ffmpeg */

type Ffmpeg = import('@ffmpeg/ffmpeg').FFmpeg;
type Range = { start: number; end: number };

type EncodeContext = {
  ranges: Range[];
  expr: string;
  vf: string;
  rate: number;
  duration: number;
  hasAudio: boolean;
  encoder: { preset: string; crf: string };
  source: Uint8Array;
};

const CORE = () => {
  const origin = window.location.origin;
  return {
    coreURL: `${origin}/ffmpeg/ffmpeg-core.js`,
    wasmURL: `${origin}/ffmpeg/ffmpeg-core.wasm`,
  };
};

async function loadCore(): Promise<Ffmpeg> {
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const instance = new FFmpeg();
  await instance.load(CORE());
  return instance;
}

const selectExpr = (ranges: Range[]) =>
  ranges.map((r) => `(gte(t,${r.start.toFixed(3)})*lt(t,${r.end.toFixed(3)}))`).join('+');

const videoFilter = (ctx: EncodeContext, expr: string) =>
  [`fps=${ctx.rate}`, `select='${expr}'`, 'setpts=N/FRAME_RATE/TB', ctx.vf].filter(Boolean).join(',');

const audioFilter = (expr: string) => [`aselect='${expr}'`, 'asetpts=N/SR/TB'].join(',');

const x264 = (ctx: EncodeContext) => [
  '-c:v', 'libx264',
  '-preset', ctx.encoder.preset,
  '-crf', ctx.encoder.crf,
  '-g', String(ctx.rate * 2),
  '-pix_fmt', 'yuv420p',
  '-fps_mode', 'cfr',
  '-r', String(ctx.rate),
];

function sequentialArgs(ctx: EncodeContext) {
  // Only the picture and the sound are mapped. Screen recorders (Zoom, Teams,
  // GoPro) ship a third `bin_data` timecode track that ffmpeg copies by default;
  // it keeps its original length, so the player shows a file as long as the
  // recording with black silence after the real cut.
  return [
    '-y',
    '-i', 'input.mp4',
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-dn',
    '-sn',
    '-map_metadata', '-1',
    '-map_chapters', '-1',
    '-vf', videoFilter(ctx, ctx.expr),
    '-af', audioFilter(ctx.expr),
    '-t', ctx.duration.toFixed(3),
    ...x264(ctx),
    '-c:a', 'aac',
    '-b:a', '160k',
    '-movflags', '+faststart',
    '-shortest',
    'out.mp4',
  ];
}

function partArgs(ctx: EncodeContext, expr: string, frames: number, out: string) {
  return [
    '-y',
    '-i', 'input.mp4',
    '-map', '0:v:0',
    '-dn',
    '-sn',
    '-map_metadata', '-1',
    '-vf', videoFilter(ctx, expr),
    '-an',
    // cumulative frame counts keep the joined file exactly as long as a
    // single-pass encode; per-part rounding would add a frame at every seam
    '-frames:v', String(frames),
    ...x264(ctx),
    out,
  ];
}

function audioArgs(ctx: EncodeContext) {
  return [
    '-y',
    '-i', 'input.mp4',
    '-map', '0:a:0',
    '-vn',
    '-dn',
    '-sn',
    '-af', audioFilter(ctx.expr),
    '-t', ctx.duration.toFixed(3),
    '-c:a', 'aac',
    '-b:a', '160k',
    'audio.m4a',
  ];
}

const asBytes = (data: string | Uint8Array) =>
  typeof data === 'string' ? new TextEncoder().encode(data) : data;

/**
 * One wasm encoder runs on a single core, so a long cut is split into a few
 * contiguous groups of kept ranges, encoded at the same time in separate
 * workers, then stitched with the concat demuxer (stream copy) and muxed with a
 * single audio pass. Audio is never split: AAC pads every seam to a frame
 * boundary, which would drift the sound away from the picture.
 */
function planWorkers(ctx: EncodeContext) {
  // `?workers=1` forces the single-pass path: useful when a machine misbehaves
  const forced = Number(new URLSearchParams(window.location.search).get('workers') ?? '');
  if (Number.isFinite(forced) && forced >= 1) return Math.min(8, Math.floor(forced));
  if (ctx.ranges.length < 2) return 1;
  const cores = navigator.hardwareConcurrency || 4;
  const byCores = Math.max(1, Math.min(4, cores - 1));
  const byDuration = Math.floor(ctx.duration / 12);
  const mb = ctx.source.byteLength / 1048576;
  // every worker keeps its own copy of the source in wasm memory
  const byMemory = mb <= 64 ? 4 : mb <= 140 ? 3 : mb <= 260 ? 2 : 1;
  return Math.max(1, Math.min(byCores, byDuration, byMemory, ctx.ranges.length));
}

/**
 * Cuts the kept timeline into `count` contiguous parts of roughly equal length.
 * A single long kept range is split too: with four cuts the surviving middle
 * often lasts most of the recording, and whole-range groups would leave every
 * worker but one idle.
 */
function splitParts(ranges: Range[], count: number) {
  const total = ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
  const target = total / count;
  const parts: { ranges: Range[]; duration: number; lastEnd: number }[] = [];
  let current: Range[] = [];
  let acc = 0;
  let lastEnd = 0;

  const close = () => {
    if (!current.length) return;
    parts.push({ ranges: current, duration: acc, lastEnd });
    current = [];
    acc = 0;
  };

  for (const range of ranges) {
    let start = range.start;
    while (start < range.end - 1e-6) {
      const partsLeft = count - parts.length - 1;
      const room = target - acc;
      const left = range.end - start;
      if (partsLeft > 0 && left > room + 1e-6) {
        // split this range exactly where the part budget runs out
        const boundary = Number((start + room).toFixed(3));
        if (boundary > start + 0.01) {
          current.push({ start, end: boundary });
          acc += boundary - start;
          lastEnd = boundary;
          close();
          start = boundary;
          continue;
        }
      }
      current.push({ start, end: range.end });
      acc += range.end - start;
      lastEnd = range.end;
      start = range.end;
    }
  }
  close();
  return parts;
}

async function encodeParallel(
  req: ExportRequest,
  main: Ffmpeg,
  ctx: EncodeContext,
  count: number,
): Promise<Uint8Array> {
  const groups = splitParts(ctx.ranges, count);
  let elapsed = 0;
  const frameCounts = groups.map((g) => {
    const start = Math.round(elapsed * ctx.rate);
    elapsed += g.duration;
    return Math.max(1, Math.round(elapsed * ctx.rate) - start);
  });
  const workers: Ffmpeg[] = [main];
  const extra: Ffmpeg[] = [];
  try {
    for (let i = 1; i < groups.length; i += 1) {
      const worker = await loadCore();
      extra.push(worker);
      workers.push(worker);
    }
    // written one at a time: a slice per worker at once would multiply the
    // source in JS memory before it even reaches the wasm heaps
    for (const worker of workers) {
      await worker.writeFile('input.mp4', ctx.source.slice());
    }

    const progress = groups.map(() => 0);
    const maxEnd = Math.max(...ctx.ranges.map((r) => r.end));
    const report = () => {
      const done = groups.reduce((sum, g, i) => sum + g.duration * progress[i], 0);
      req.onProgress(0.02 + 0.78 * Math.min(1, done / ctx.duration), `encoding ${groups.length} parts`);
    };
    workers.forEach((worker, i) => {
      worker.on('progress', ({ progress: raw }) => {
        if (!Number.isFinite(raw)) return;
        // each worker decodes from the start of the file up to its own last
        // range, so its ratio is normalised by that span
        const span = Math.max(0.1, groups[i].lastEnd / Math.max(0.1, maxEnd));
        progress[i] = Math.min(1, Math.max(0, raw / span));
        report();
      });
    });
    req.onLog(`parallel encode: ${groups.length} workers, ${groups.map((g) => g.duration.toFixed(1)).join(' + ')} s`);

    // the audio pass is a tenth of the video time but still minutes on a long
    // recording: give it its own core when one is spare
    const cores = navigator.hardwareConcurrency || 4;
    const overlapAudio = ctx.hasAudio && cores >= groups.length + 2;
    let audioWorker: Ffmpeg | null = null;
    if (overlapAudio) {
      audioWorker = await loadCore();
      extra.push(audioWorker);
      await audioWorker.writeFile('input.mp4', ctx.source.slice());
    }

    let cancelled = false;
    const all = audioWorker ? [...workers, audioWorker] : workers;
    const watchdog = window.setInterval(() => {
      if (!req.cancelled.value) return;
      cancelled = true;
      all.forEach((w) => {
        try {
          w.terminate();
        } catch {
          /* already gone */
        }
      });
    }, 400);
    try {
      const audioJob = audioWorker ? audioWorker.exec(audioArgs(ctx)) : Promise.resolve();
      await Promise.all([
        ...workers.map((worker, i) =>
          worker.exec(partArgs(ctx, selectExpr(groups[i].ranges), frameCounts[i], `part${i}.mp4`)),
        ),
        audioJob,
      ]);
    } finally {
      window.clearInterval(watchdog);
    }
    if (cancelled || req.cancelled.value) throw new Error('cancelled');
    progress.fill(1);
    report();

    // every worker owns a private MEMFS, so the parts have to be copied into
    // the instance that joins them — one at a time to keep memory flat
    for (let i = 1; i < groups.length; i += 1) {
      if (req.cancelled.value) throw new Error('cancelled');
      const data = asBytes(await workers[i].readFile(`part${i}.mp4`));
      if (data.byteLength < 512) throw new Error(`part ${i + 1} is empty`);
      await main.writeFile(`part${i}.mp4`, data);
      try {
        workers[i].terminate();
      } catch {
        /* already gone */
      }
    }

    if (ctx.hasAudio && !audioWorker) {
      req.onProgress(0.82, 'cutting audio');
      await main.exec(audioArgs(ctx));
    }

    if (audioWorker) {
      const data = asBytes(await audioWorker.readFile('audio.m4a'));
      await main.writeFile('audio.m4a', data);
      try {
        audioWorker.terminate();
      } catch {
        /* already gone */
      }
    }
    req.onProgress(0.88, 'joining parts');
    const list = groups.map((_, i) => `file 'part${i}.mp4'`).join('\n');
    await main.writeFile('list.txt', new TextEncoder().encode(`${list}\n`));
    await main.exec(['-y', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', 'video.mp4']);

    req.onProgress(0.93, 'muxing');
    const mux = ['-y', '-i', 'video.mp4'];
    if (ctx.hasAudio) mux.push('-i', 'audio.m4a', '-map', '0:v:0', '-map', '1:a:0');
    else mux.push('-map', '0:v:0');
    // `-t` keeps the join frame-exact: concat rounds each part up to its last
    // frame, so three parts can overshoot the programme by two frames
    mux.push(
      '-c', 'copy',
      '-movflags', '+faststart',
      '-shortest',
      '-t', ctx.duration.toFixed(3),
      'out.mp4',
    );
    await main.exec(mux);

    const bytes = asBytes(await main.readFile('out.mp4'));
    if (bytes.byteLength < 1024) throw new Error('ffmpeg produced an empty file');
    req.onLog(`parallel output ${(bytes.byteLength / 1048576).toFixed(1)} MB`);
    return bytes;
  } finally {
    extra.forEach((w) => {
      try {
        w.terminate();
      } catch {
        /* already gone */
      }
    });
  }
}

async function encodeSequential(req: ExportRequest, ffmpeg: Ffmpeg, ctx: EncodeContext): Promise<Uint8Array> {
  const watchdog = window.setInterval(() => {
    if (req.cancelled.value) ffmpeg.terminate();
  }, 400);
  try {
    ffmpeg.on('progress', ({ progress }) => {
      if (Number.isFinite(progress)) {
        req.onProgress(Math.min(0.99, Math.max(0.01, progress)), 'encoding');
      }
    });
    try {
      await ffmpeg.exec(sequentialArgs(ctx));
    } catch (err) {
      if (req.cancelled.value) throw new Error('cancelled');
      throw err;
    }
    if (req.cancelled.value) throw new Error('cancelled');
    const bytes = asBytes(await ffmpeg.readFile('out.mp4'));
    if (bytes.byteLength < 1024) throw new Error('ffmpeg produced an empty file');
    return bytes;
  } finally {
    window.clearInterval(watchdog);
  }
}

async function exportWithFfmpeg(req: ExportRequest): Promise<Blob> {
  req.onLog('loading ffmpeg.wasm core (single thread)');
  const main = await loadCore();
  if (req.cancelled.value) throw new Error('cancelled');
  req.onLog('core ready');

  const cleanup: Ffmpeg[] = [main];
  try {
    const response = await fetch(req.media.src);
    if (!response.ok) throw new Error(`cannot read source video (${response.status})`);
    const source = new Uint8Array(await response.arrayBuffer());
    req.onLog(`source ${(source.byteLength / 1048576).toFixed(1)} MB`);
    await main.writeFile('input.mp4', source.slice());

    // Every kept range becomes one term of a select expression, so both streams
    // are cut frame-accurately in a single decode/encode pass.
    const ranges: Range[] = req.program.segments
      .filter((seg) => seg.end - seg.start >= 0.02)
      .map((seg) => ({ start: seg.start, end: seg.end }));
    if (!ranges.length) throw new Error('nothing to export');
    req.onLog(`${ranges.length} kept ranges`);

    const probeLines: string[] = [];
    main.on('log', ({ message }) => {
      probeLines.push(message);
      req.onLog(message);
    });
    // ask the demuxer for the stream header to learn the real frame rate
    try {
      await main.exec(['-hide_banner', '-i', 'input.mp4']);
    } catch {
      /* probing exits non-zero: the header is already in the log */
    }
    const rate = pickFps(parseFps(probeLines));
    const hasAudio = probeLines.some((line) => /Stream #\d+:\d+.*: Audio:/.test(line));
    req.onLog(`frame rate normalised to ${rate} fps${hasAudio ? '' : ' · no audio stream'}`);
    const { chain: vf } = filterChain(req.crop, req.media, req.effects, req.height, rate);

    const ctx: EncodeContext = {
      ranges,
      expr: selectExpr(ranges),
      vf,
      rate,
      duration: Math.max(0.04, req.program.duration),
      hasAudio,
      encoder: ENCODERS[req.quality ?? 'balanced'],
      source,
    };
    req.onLog(`video filter: ${vf || '(none)'} · x264 ${ctx.encoder.preset} crf${ctx.encoder.crf}`);

    const workers = planWorkers(ctx);
    if (workers >= 2) {
      try {
        const bytes = await encodeParallel(req, main, ctx, workers);
        req.onProgress(1, 'done');
        return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'video/mp4' });
      } catch (err) {
        if (req.cancelled.value) throw err;
        req.onLog(`parallel encode failed (${(err as Error).message}) — retrying on one worker`);
        // a failed worker can leave the instance unusable: start clean
        try {
          main.terminate();
        } catch {
          /* already gone */
        }
        const fresh = await loadCore();
        cleanup.push(fresh);
        await fresh.writeFile('input.mp4', source.slice());
        const bytes = await encodeSequential(req, fresh, ctx);
        req.onProgress(1, 'done');
        return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'video/mp4' });
      }
    }

    const bytes = await encodeSequential(req, main, ctx);
    req.onProgress(1, 'done');
    return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'video/mp4' });
  } finally {
    cleanup.forEach((instance) => {
      try {
        instance.terminate();
      } catch {
        /* already terminated */
      }
    });
  }
}

/* ------------------------------------------------------- MediaRecorder path */

function waitEvent(el: HTMLMediaElement, name: string, timeout = 8000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`timed out waiting for ${name}`));
    }, timeout);
    const cleanup = () => {
      window.clearTimeout(timer);
      el.removeEventListener(name, onDone);
    };
    const onDone = () => {
      cleanup();
      resolve();
    };
    el.addEventListener(name, onDone, { once: true });
  });
}

async function exportWithRecorder(req: ExportRequest): Promise<Blob> {
  const size = outputSize(req.crop, req.media, req.height);
  const video = document.createElement('video');
  video.src = req.media.src;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.muted = false;
  video.volume = 0;
  await waitEvent(video, 'loadeddata');

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas is unavailable');

  const stream = canvas.captureStream(30);
  const AudioCtor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtor();
  const source = audioCtx.createMediaElementSource(video);
  const destination = audioCtx.createMediaStreamDestination();
  source.connect(destination);
  destination.stream.getAudioTracks().forEach((t) => stream.addTrack(t));

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const filter = `brightness(${1 + req.effects.brightness / 100}) contrast(${
    1 + req.effects.contrast / 100
  }) saturate(${1 + req.effects.saturation / 100}) grayscale(${req.effects.grayscale / 100})`;

  const draw = () => {
    ctx.filter = filter;
    const sx = Math.max(0, Math.round(req.crop.x * video.videoWidth));
    const sy = Math.max(0, Math.round(req.crop.y * video.videoHeight));
    const sw = Math.max(2, Math.min(video.videoWidth - sx, Math.round(req.crop.w * video.videoWidth)));
    const sh = Math.max(2, Math.min(video.videoHeight - sy, Math.round(req.crop.h * video.videoHeight)));
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  };

  const segments = req.program.segments;

  const seekTo = async (t: number) => {
    if (Math.abs(video.currentTime - t) < 0.01) return;
    const seeked = waitEvent(video, 'seeked');
    video.currentTime = t;
    await seeked;
  };

  const release = async () => {
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* already stopped */
    }
    try {
      await audioCtx.close();
    } catch {
      /* already closed */
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
  };

  try {
    // a suspended context yields a silent audio track, and starting the recorder
    // before the first frame paints a black opening
    await audioCtx.resume().catch(() => undefined);
    await seekTo(segments[0]?.start ?? 0);
    draw();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    recorder.start(250);

    for (let i = 0; i < segments.length; i += 1) {
      if (req.cancelled.value) break;
      const seg = segments[i];
      req.onProgress((i / segments.length) * 0.98, `capturing segment ${i + 1}/${segments.length}`);
      await seekTo(seg.start);
      try {
        await video.play();
      } catch {
        /* autoplay can be refused for offscreen media */
      }
      await new Promise<void>((resolve) => {
        const loop = () => {
          if (req.cancelled.value || video.currentTime >= seg.end - 0.02 || video.ended) {
            video.pause();
            resolve();
            return;
          }
          draw();
          requestAnimationFrame(loop);
        };
        loop();
      });
    }
    if (req.cancelled.value) throw new Error('cancelled');
    video.pause();
    recorder.stop();
    await stopped;
    req.onProgress(1, 'done');
    return new Blob(chunks, { type: 'video/webm' });
  } finally {
    await release();
  }
}

/* ------------------------------------------------------------------ public */

export async function runExport(req: ExportRequest): Promise<ExportResult> {
  if (req.format === 'webm') {
    const blob = await exportWithRecorder(req);
    return { blob, extension: 'webm', method: 'canvas + MediaRecorder (VP9)' };
  }
  try {
    const blob = await exportWithFfmpeg(req);
    return { blob, extension: 'mp4', method: 'ffmpeg.wasm · H.264 / AAC' };
  } catch (err) {
    if (req.cancelled.value) throw err;
    // keep the reason in the console so a fallback is never silent
    console.warn('[VideoScriptEditor] ffmpeg export failed:', err);
    req.onLog(`ffmpeg failed: ${(err as Error).message}`);
    req.onLog('falling back to real-time capture (WebM)');
    req.onProgress(0, 'fallback capture');
    const blob = await exportWithRecorder(req);
    return { blob, extension: 'webm', method: 'canvas + MediaRecorder fallback (VP9)' };
  }
}
