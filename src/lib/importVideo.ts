import type {
  MediaMeta,
  Paragraph,
  ProjectDoc,
  SceneMeta,
  Speaker,
  Word,
} from './types';

export type ImportStage =
  | 'reading'
  | 'poster'
  | 'filmstrip'
  | 'audio'
  | 'model'
  | 'transcribing'
  | 'done';

export type ImportProgress = {
  stage: ImportStage;
  label: string;
  ratio: number | null;
  detail?: string;
};

const SPRITE_COLS = 10;
const SPRITE_CELL_W = 160;
const MAX_SPRITE_FRAMES = 150;
const MAX_SECONDS = 60 * 90;

export class ImportError extends Error {}

export class ImportCancelled extends Error {
  constructor() {
    super('Import cancelled.');
  }
}

export type ImportOptions = { signal?: AbortSignal };

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new ImportCancelled();
}

function videoElement(): HTMLVideoElement {
  const v = document.createElement('video');
  v.preload = 'auto';
  v.muted = true;
  v.playsInline = true;
  v.crossOrigin = 'anonymous';
  return v;
}

function once(el: HTMLMediaElement, name: string, timeout = 20000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new ImportError(`The video took too long to ${name}.`));
    }, timeout);
    const done = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      el.removeEventListener(name, done);
      el.removeEventListener('error', onError);
    };
    const onError = () => {
      cleanup();
      reject(new ImportError('This file could not be decoded by the browser.'));
    };
    el.addEventListener(name, done, { once: true });
    el.addEventListener('error', onError, { once: true });
  });
}

async function seekTo(video: HTMLVideoElement, t: number) {
  if (Math.abs(video.currentTime - t) < 0.005) return;
  const seeked = once(video, 'seeked');
  video.currentTime = t;
  await seeked;
}

function canvasToUrl(canvas: HTMLCanvasElement, quality = 0.72) {
  return canvas.toDataURL('image/jpeg', quality);
}

async function probe(url: string) {
  const video = videoElement();
  video.src = url;
  await once(video, 'loadedmetadata');
  if (!Number.isFinite(video.duration) || video.duration < 0.5) {
    throw new ImportError('That file has no usable video track.');
  }
  if (video.duration > MAX_SECONDS) {
    throw new ImportError('Please use a recording shorter than 90 minutes.');
  }
  return video;
}

async function makePoster(video: HTMLVideoElement, duration: number) {
  const at = Math.min(Math.max(0.4, duration * 0.08), duration - 0.2);
  await seekTo(video, at);
  const width = Math.min(1280, video.videoWidth || 1280);
  const height = Math.round((width / (video.videoWidth || 16)) * (video.videoHeight || 9));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImportError('Canvas is unavailable in this browser.');
  ctx.drawImage(video, 0, 0, width, height);
  return canvasToUrl(canvas, 0.78);
}

/** 2 fps filmstrip sprite, capped so long recordings still import quickly. */
async function makeSprite(
  video: HTMLVideoElement,
  duration: number,
  onProgress: (ratio: number) => void,
) {
  const fps = Math.min(2, MAX_SPRITE_FRAMES / duration);
  const frames = Math.max(4, Math.round(duration * fps));
  const cellH = Math.max(36, Math.round((SPRITE_CELL_W * (video.videoHeight || 9)) / (video.videoWidth || 16)));
  const rows = Math.ceil(frames / SPRITE_COLS);
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_COLS * SPRITE_CELL_W;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImportError('Canvas is unavailable in this browser.');
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const srcW = video.videoWidth || 16;
  const srcH = video.videoHeight || 9;
  const cellAspect = SPRITE_CELL_W / cellH;
  const srcAspect = srcW / srcH;
  const cropW = srcAspect > cellAspect ? srcH * cellAspect : srcW;
  const cropH = srcAspect > cellAspect ? srcH : srcW / cellAspect;

  for (let i = 0; i < frames; i += 1) {
    const t = Math.min(duration - 0.05, (i + 0.5) / fps);
    await seekTo(video, t);
    const col = i % SPRITE_COLS;
    const row = Math.floor(i / SPRITE_COLS);
    ctx.drawImage(
      video,
      (srcW - cropW) / 2,
      (srcH - cropH) / 2,
      cropW,
      cropH,
      col * SPRITE_CELL_W,
      row * cellH,
      SPRITE_CELL_W,
      cellH,
    );
    onProgress((i + 1) / frames);
  }

  return {
    url: canvasToUrl(canvas, 0.62),
    cols: SPRITE_COLS,
    frames,
    colWidth: SPRITE_CELL_W,
    rowHeight: cellH,
    fps,
  };
}

/** 16 kHz mono samples, decoded by the browser so nothing is uploaded. */
async function decodeAudio(file: File, onProgress: (ratio: number) => void) {
  const buffer = await file.arrayBuffer();
  onProgress(0.25);
  const Ctor: typeof AudioContext =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    onProgress(0.7);
    const channels = decoded.numberOfChannels;
    const mono = new Float32Array(decoded.length);
    for (let c = 0; c < channels; c += 1) {
      const data = decoded.getChannelData(c);
      for (let i = 0; i < data.length; i += 1) mono[i] += data[i] / channels;
    }
    onProgress(1);
    return mono;
  } catch {
    throw new ImportError('The audio track of this file could not be decoded.');
  } finally {
    void ctx.close();
  }
}

type RawWord = { text: string; start: number; end: number };

async function loadPipeline(useProxy: boolean) {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;
  try {
    // run inference in a worker so the editor and the cancel button stay live
    const wasm = env.backends?.onnx?.wasm;
    if (wasm) wasm.proxy = useProxy;
  } catch {
    /* older builds ignore the flag */
  }
  return pipeline('automatic-speech-recognition', 'Xenova/whisper-base.en', {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (p: { status?: string; progress?: number; file?: string }) => {
      if (p.status === 'progress' && typeof p.progress === 'number') {
        modelProgress({ ...p, progress: p.progress / 100 });
      }
    },
  });
}

type Asr = Awaited<ReturnType<typeof loadPipeline>>;
type AsrChunk = { text: string; timestamp: [number, number | null] };
type AsrResult = { chunks?: AsrChunk[] };

let modelProgress: (p: { progress: number; file?: string }) => void = () => {};
let cached: { proxy: boolean; asr: Asr } | null = null;

/**
 * The whisper session (and its worker) holds hundreds of megabytes of wasm
 * memory. A long recording plus a big transcript was enough to push the tab
 * over the renderer limit, so the model is dropped as soon as it is not needed.
 * Weights stay in the HTTP cache, so the next import reloads in seconds.
 */
export async function releaseModel() {
  const asr = cached?.asr;
  cached = null;
  try {
    await (asr as unknown as { dispose?: () => Promise<void> } | undefined)?.dispose?.();
  } catch {
    /* the worker may already be gone */
  }
}

async function getPipeline(useProxy: boolean) {
  if (cached && cached.proxy === useProxy) return cached.asr;
  const asr = await loadPipeline(useProxy);
  cached = { proxy: useProxy, asr };
  return asr;
}

function formatLeft(seconds: number) {
  if (seconds >= 120) return `about ${Math.round(seconds / 60)} min left`;
  return `about ${Math.max(5, Math.round(seconds / 5) * 5)} s left`;
}

function formatClock(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function transcribe(
  audio: Float32Array,
  onProgress: (p: ImportProgress) => void,
  signal?: AbortSignal,
): Promise<RawWord[]> {
  checkCancelled(signal);
  modelProgress = (p) =>
    onProgress({
      stage: 'model',
      label: 'Downloading the speech model',
      ratio: p.progress,
      detail: p.file,
    });
  onProgress({ stage: 'model', label: 'Downloading the speech model', ratio: 0 });

  let proxied = true;
  let asr = await getPipeline(true).catch(() => {
    proxied = false;
    return getPipeline(false);
  });

  const sampleRate = 16000;
  const total = audio.length / sampleRate;
  const window = 30;
  const overlap = 4;
  const step = window - overlap;
  const pieces: { offset: number; last: number }[] = [];
  for (let t = 0; t < total; t += step) {
    pieces.push({ offset: t, last: Math.min(total, t + window) });
    if (t + window >= total) break;
  }

  const words: RawWord[] = [];
  const seen = new Set<string>();
  const began = performance.now();
  let perWindow = 0;

  for (let i = 0; i < pieces.length; i += 1) {
    checkCancelled(signal);
    const { offset, last } = pieces[i];
    const spent = (performance.now() - began) / 1000;
    const left = perWindow ? perWindow * (pieces.length - i) : null;
    const detail = [
      `window ${i + 1} of ${pieces.length}`,
      `${formatClock(spent)} elapsed`,
      left
        ? formatLeft(left)
        : pieces.length > 6
          ? `about ${Math.max(1, Math.round((total * 0.72) / 60))} min for this recording`
          : null,
    ]
      .filter(Boolean)
      .join(' · ');
    onProgress({
      stage: 'transcribing',
      label: 'Transcribing the audio',
      ratio: (i + 0.15) / pieces.length,
      detail,
    });

    const slice = audio.subarray(
      Math.floor(offset * sampleRate),
      Math.floor(last * sampleRate),
    );

    const run = async (engine: Asr) =>
      (await engine(slice, { return_timestamps: 'word' })) as AsrResult;

    const windowBegan = performance.now();
    let out: AsrResult;
    try {
      out = await run(asr);
    } catch (err) {
      if (proxied) {
        // the worker could not start in this browser: fall back to the main thread
        proxied = false;
        asr = await getPipeline(false);
        out = await run(asr);
      } else {
        throw err;
      }
    }
    perWindow = (performance.now() - windowBegan) / 1000;
    console.info(
      `[VideoScriptEditor] window ${i + 1}/${pieces.length} (${(last - offset).toFixed(1)}s) in ${Math.round(
        perWindow * 1000,
      )}ms${proxied ? '' : ' [main thread]'}`,
    );
    checkCancelled(signal);

    for (const chunk of out.chunks ?? []) {
      const text = chunk.text.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const local = chunk.timestamp?.[0];
      if (typeof local !== 'number' || !Number.isFinite(local)) continue;
      const start_ = offset + local;
      const end_ = offset + (chunk.timestamp?.[1] ?? local + 0.24);
      // windows overlap: drop a repeat of the same word at the same place
      const key = `${text.toLowerCase()}|${start_.toFixed(1)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (words.length && start_ < words[words.length - 1].start - 0.2) continue;
      words.push({ text, start: start_, end: Math.max(end_, start_ + 0.12) });
    }
    onProgress({
      stage: 'transcribing',
      label: 'Transcribing the audio',
      ratio: (i + 1) / pieces.length,
      detail: `window ${i + 1} of ${pieces.length}`,
    });
  }

  checkCancelled(signal);
  if (!words.length) {
    throw new ImportError('No speech was detected in this recording.');
  }
  return words;
}

function buildDoc(title: string, media: MediaMeta, raw: RawWord[]): ProjectDoc {
  const speakers: Speaker[] = [{ id: 'speaker-1', name: 'Speaker 1', initial: 'S' }];
  const words: Word[] = [];
  const paragraphs: Paragraph[] = [];
  const scenes: SceneMeta[] = [];

  const endsSentence = (t: string) => /[.?!]["')\]]?$/.test(t);

  // 1. words + paragraphs: break on pauses, sentence ends or long runs
  let para: Word[] = [];
  let prevEnd = -1;
  const flush = (gapAfter: number) => {
    if (!para.length) return;
    const id = `p${paragraphs.length + 1}`;
    paragraphs.push({ id, speaker: 'speaker-1', sceneId: '' });
    for (const w of para) w.para = id;
    (paragraphs[paragraphs.length - 1] as Paragraph & { gapAfter?: number }).gapAfter = gapAfter;
    para = [];
  };

  for (const item of raw) {
    const gap = prevEnd >= 0 ? item.start - prevEnd : 0;
    if (
      para.length &&
      (gap > 1.2 ||
        (para.length >= 6 && endsSentence(para[para.length - 1].text)) ||
        para.length >= 48)
    ) {
      flush(gap);
    }
    const word: Word = {
      id: `w${words.length}`,
      text: item.text,
      start: item.start,
      end: item.end,
      para: '',
    };
    words.push(word);
    para.push(word);
    prevEnd = item.end;
  }
  flush(0);

  // 2. scenes: about 12 s each, or at a long pause between paragraphs
  const label = (i: number) => {
    const letter = String.fromCharCode(65 + (i % 26));
    return i < 26 ? letter : `${letter}${Math.floor(i / 26)}`;
  };
  let acc = 0;
  let sceneIndex = 0;
  scenes.push({ id: 's1', label: label(0) });
  for (const p of paragraphs) {
    const words_ = words.filter((w) => w.para === p.id);
    if (!words_.length) continue;
    const dur = words_[words_.length - 1].end - words_[0].start;
    const gapAfter = (p as Paragraph & { gapAfter?: number }).gapAfter ?? 0;
    if (acc > 0 && (acc + dur > 14 || gapAfter > 6)) {
      sceneIndex += 1;
      scenes.push({ id: `s${sceneIndex + 1}`, label: label(sceneIndex) });
      acc = 0;
    }
    p.sceneId = scenes[scenes.length - 1].id;
    acc += dur + Math.min(gapAfter, 1);
  }

  return {
    title,
    media,
    speakers,
    paragraphs: paragraphs.map(({ id, speaker, sceneId }) => ({ id, speaker, sceneId })),
    scenes,
    words,
  };
}

export async function importVideo(
  file: File,
  onProgress: (p: ImportProgress) => void,
  options: ImportOptions = {},
): Promise<ProjectDoc> {
  const { signal } = options;
  checkCancelled(signal);
  if (!/^video\//.test(file.type) && !/\.(mp4|m4v|mov|webm)$/i.test(file.name)) {
    throw new ImportError('Please choose an MP4 (or MOV/WebM) video file.');
  }

  onProgress({ stage: 'reading', label: 'Reading the video', ratio: null });
  const url = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  try {
    video = await probe(url);
    const duration = video.duration;
    const width = video.videoWidth;
    const height = video.videoHeight;

    onProgress({ stage: 'poster', label: 'Building the preview frame', ratio: null });
    const poster = await makePoster(video, duration);

    onProgress({ stage: 'filmstrip', label: 'Rendering the filmstrip', ratio: 0 });
    const sprite = await makeSprite(video, duration, (ratio) =>
      onProgress({ stage: 'filmstrip', label: 'Rendering the filmstrip', ratio }),
    );

    onProgress({ stage: 'audio', label: 'Extracting the audio', ratio: 0 });
    const audio = await decodeAudio(file, (ratio) =>
      onProgress({ stage: 'audio', label: 'Extracting the audio', ratio }),
    );

    let raw;
    try {
      raw = await transcribe(audio, onProgress, signal);
    } finally {
      await releaseModel();
    }

    const media: MediaMeta = {
      src: url,
      poster,
      sprite: sprite.url,
      spriteCols: sprite.cols,
      spriteFrames: sprite.frames,
      spriteColWidth: sprite.colWidth,
      spriteRowHeight: sprite.rowHeight,
      spriteFps: sprite.fps,
      width,
      height,
      fps: 30,
      duration,
    };

    const title = file.name.replace(/\.[^.]+$/, '') || 'Untitled recording';
    onProgress({ stage: 'done', label: 'Preparing the transcript', ratio: 1 });
    return buildDoc(title, media, raw);
  } catch (err) {
    URL.revokeObjectURL(url);
    if (err instanceof ImportError) throw err;
    throw new ImportError((err as Error).message || 'The video could not be imported.');
  } finally {
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
  }
}
