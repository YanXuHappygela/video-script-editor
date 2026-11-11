import type { Program } from './timeline';
import type { Effects, MediaMeta, Rect } from './types';

export type ExportFormat = 'mp4' | 'webm';

export type ExportRequest = {
  program: Program;
  crop: Rect;
  effects: Effects;
  media: MediaMeta;
  format: ExportFormat;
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

async function exportWithFfmpeg(req: ExportRequest): Promise<Blob> {
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const ffmpeg = new FFmpeg();
  const origin = window.location.origin;

  req.onLog('loading ffmpeg.wasm core (single thread)');
  await ffmpeg.load({
    coreURL: `${origin}/ffmpeg/ffmpeg-core.js`,
    wasmURL: `${origin}/ffmpeg/ffmpeg-core.wasm`,
  });
  if (req.cancelled.value) throw new Error('cancelled');
  req.onLog('core ready');

  const response = await fetch(req.media.src);
  if (!response.ok) throw new Error(`cannot read source video (${response.status})`);
  const source = new Uint8Array(await response.arrayBuffer());
  req.onLog(`source ${(source.byteLength / 1048576).toFixed(1)} MB`);
  await ffmpeg.writeFile('input.mp4', source);

  // Every kept range becomes one term of a select expression, so both streams
  // are cut frame-accurately in a single decode/encode pass.
  const ranges = req.program.segments.filter((seg) => seg.end - seg.start >= 0.02);
  if (!ranges.length) throw new Error('nothing to export');
  const expr = ranges
    .map((seg) => `(gte(t,${seg.start.toFixed(3)})*lt(t,${seg.end.toFixed(3)}))`)
    .join('+');
  req.onLog(`${ranges.length} kept ranges`);

  const probeLines: string[] = [];
  ffmpeg.on('log', ({ message }) => {
    probeLines.push(message);
    req.onLog(message);
  });
  ffmpeg.on('progress', ({ progress }) => {
    if (Number.isFinite(progress)) req.onProgress(Math.min(0.99, Math.max(0.01, progress)), 'encoding');
  });

  // ask the demuxer for the stream header to learn the real frame rate
  try {
    await ffmpeg.exec(['-hide_banner', '-i', 'input.mp4']);
  } catch {
    /* probing exits non-zero: the header is already in the log */
  }
  const rate = pickFps(parseFps(probeLines));
  req.onLog(`frame rate normalised to ${rate} fps`);
  const { chain: vf } = filterChain(req.crop, req.media, req.effects, req.height, rate);
  // Only the picture and the sound are mapped. Screen recorders (Zoom, Teams,
  // GoPro) ship a third `bin_data` timecode track that ffmpeg copies by default;
  // it keeps its original length, so the player shows a file as long as the
  // recording with black silence after the real cut.
  const duration = Math.max(0.04, req.program.duration);
  const args = [
    '-y',
    '-i', 'input.mp4',
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-dn',
    '-sn',
    '-map_metadata', '-1',
    '-map_chapters', '-1',
    '-vf', [`fps=${rate}`, `select='${expr}'`, 'setpts=N/FRAME_RATE/TB', vf].filter(Boolean).join(','),
    '-af', [`aselect='${expr}'`, 'asetpts=N/SR/TB'].join(','),
    '-t', duration.toFixed(3),
  ];
  args.push(
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '20',
    '-tune', 'stillimage',
    '-g', String(rate * 2),
    '-pix_fmt', 'yuv420p',
    '-fps_mode', 'cfr',
    '-r', String(rate),
    '-c:a', 'aac',
    '-b:a', '160k',
    '-movflags', '+faststart',
    '-shortest',
    'out.mp4',
  );

  req.onLog(`video filter: ${vf || '(none)'}`);

  // Cancel has to interrupt a multi-minute wasm encode, and the worker (plus its
  // 32 MB heap) must go away on every exit path.
  let watchdog = 0;
  try {
    watchdog = window.setInterval(() => {
      if (req.cancelled.value) ffmpeg.terminate();
    }, 400);
    try {
      await ffmpeg.exec(args);
    } catch (err) {
      if (req.cancelled.value) throw new Error('cancelled');
      throw err;
    }
    if (req.cancelled.value) throw new Error('cancelled');
    const data = await ffmpeg.readFile('out.mp4');
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    if (bytes.byteLength < 1024) throw new Error('ffmpeg produced an empty file');
    req.onProgress(1, 'done');
    return new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'video/mp4' });
  } finally {
    window.clearInterval(watchdog);
    try {
      ffmpeg.terminate();
    } catch {
      /* already terminated by the watchdog */
    }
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
