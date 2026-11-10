import type { ProjectDoc, Word } from './types';

/**
 * Consecutive kept words separated by less than this are played as one
 * uninterrupted segment (natural breaths are preserved). Any deleted word
 * always breaks the segment, so only real edits become cuts.
 */
export const JOIN_GAP = 2.5;

export type Segment = {
  index: number;
  /** source time of the first kept word */
  start: number;
  /** source time of the last kept word's end */
  end: number;
  compStart: number;
  compEnd: number;
  wordIds: string[];
};

export type Scene = {
  id: string;
  label: string;
  index: number;
  words: string[];
  kept: string[];
  compStart: number;
  compEnd: number;
  sourceStart: number;
  sourceEnd: number;
};

export type WordSpan = { start: number; end: number; scene: string };

export type Program = {
  segments: Segment[];
  scenes: Scene[];
  wordComp: Record<string, WordSpan>;
  /** word spans sorted by start, so the active word is a binary search */
  order: { id: string; start: number; end: number }[];
  sceneOf: Record<string, string>;
  duration: number;
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function sceneLabel(index: number): string {
  const base = LETTERS[index % 26];
  const cycle = Math.floor(index / 26);
  return cycle === 0 ? base : `${base}${cycle + 1}`;
}

/**
 * Derive the programme (what actually plays) from the document text.
 * Deleting a word leaves a hole in the source timeline; every hole becomes a cut.
 */
export function buildProgram(
  project: ProjectDoc,
  deleted: Record<string, boolean>,
  splits: string[],
): Program {
  const splitSet = new Set(splits);
  const words = project.words;

  // 1. scene boundaries: a new document scene, an explicit split, or the first word
  const sceneOfPara = new Map(project.paragraphs.map((p) => [p.id, p.sceneId]));
  const sceneBounds: number[] = [];
  let lastGroup = '';
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const group = sceneOfPara.get(w.para) ?? w.para;
    if (i === 0) {
      sceneBounds.push(i);
    } else if (group !== lastGroup || splitSet.has(w.id)) {
      sceneBounds.push(i);
    }
    lastGroup = group;
  }

  const sceneOf: Record<string, string> = {};
  const sceneIds: string[] = sceneBounds.map((_, i) => `sc${i}`);
  for (let s = 0; s < sceneBounds.length; s += 1) {
    const from = sceneBounds[s];
    const to = s + 1 < sceneBounds.length ? sceneBounds[s + 1] : words.length;
    for (let i = from; i < to; i += 1) sceneOf[words[i].id] = sceneIds[s];
  }

  // 2. playback segments over kept words
  const segments: Segment[] = [];
  const wordComp: Record<string, WordSpan> = {};
  let comp = 0;
  let current: Segment | null = null;
  let prevKept: Word | null = null;

  const closeSegment = () => {
    if (!current) return;
    current.compEnd = current.compStart + (current.end - current.start);
    comp = current.compEnd;
    segments.push(current);
    current = null;
  };

  for (const w of words) {
    if (deleted[w.id]) {
      // a removed word is a real cut: close the segment here
      closeSegment();
      prevKept = null;
      continue;
    }
    const joins =
      current !== null &&
      prevKept !== null &&
      w.start - prevKept.end <= JOIN_GAP &&
      w.end > w.start;
    if (!joins) {
      closeSegment();
      current = {
        index: segments.length,
        start: w.start,
        end: w.end,
        compStart: comp,
        compEnd: comp,
        wordIds: [],
      };
    }
    const seg = current as Segment;
    seg.wordIds.push(w.id);
    seg.end = Math.max(seg.end, w.end);
    wordComp[w.id] = {
      start: seg.compStart + (w.start - seg.start),
      end: seg.compStart + (w.end - seg.start),
      scene: sceneOf[w.id] ?? 'sc0',
    };
    prevKept = w;
  }
  closeSegment();
  const duration = comp;

  // 3. scenes with programme-time ranges
  const scenes: Scene[] = sceneBounds.map((from, s) => {
    const to = s + 1 < sceneBounds.length ? sceneBounds[s + 1] : words.length;
    const ids = words.slice(from, to).map((w) => w.id);
    const kept = ids.filter((id) => !deleted[id] && wordComp[id]);
    const first = kept.length ? wordComp[kept[0]] : null;
    const last = kept.length ? wordComp[kept[kept.length - 1]] : null;
    return {
      id: sceneIds[s],
      label: sceneLabel(s),
      index: s,
      words: ids,
      kept,
      compStart: first ? first.start : 0,
      compEnd: last ? last.end : 0,
      sourceStart: words[from].start,
      sourceEnd: words[to - 1].end,
    };
  });

  // scenes that lost all their words collapse onto the previous scene's end
  let runningEnd = 0;
  for (const sc of scenes) {
    if (!sc.kept.length) {
      sc.compStart = runningEnd;
      sc.compEnd = runningEnd;
    } else {
      runningEnd = sc.compEnd;
    }
  }

  const order = Object.entries(wordComp)
    .map(([id, span]) => ({ id, start: span.start, end: span.end }))
    .sort((a, b) => a.start - b.start);
  return { segments, scenes, wordComp, order, sceneOf, duration };
}

export function compToSource(program: Program, t: number): number {
  const segs = program.segments;
  if (!segs.length) return 0;
  if (t <= 0) return segs[0].start;
  for (const s of segs) {
    if (t < s.compEnd) return s.start + Math.max(0, t - s.compStart);
  }
  const last = segs[segs.length - 1];
  return last.end;
}

export function sourceToComp(program: Program, source: number): number {
  const segs = program.segments;
  if (!segs.length) return 0;
  for (const s of segs) {
    if (source < s.start) return s.compStart;
    if (source <= s.end) return s.compStart + (source - s.start);
  }
  return program.duration;
}

/** Segment that owns a programme time. */
export function segmentAt(program: Program, t: number): Segment | null {
  if (!program.segments.length) return null;
  for (const s of program.segments) {
    if (t < s.compEnd) return s;
  }
  return program.segments[program.segments.length - 1];
}

/** Word under a programme time; allocation free so playback can call it per frame. */
export function wordAtComp(program: Program, t: number): string | null {
  const order = program.order;
  if (!order.length) return null;
  let lo = 0;
  let hi = order.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (order[mid].start <= t) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (best < 0) return null;
  const span = order[best];
  return span.id;
}

export function formatTime(seconds: number, withTenths = false): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const base = `${m}:${String(s).padStart(2, '0')}`;
  if (!withTenths) return base;
  return `${base}.${Math.floor((safe % 1) * 10)}`;
}

/** "0:44.2" style used by the transport readout. */
export function formatPrecise(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const tenths = Math.round(safe * 10);
  const m = Math.floor(tenths / 600);
  const rest = tenths % 600;
  const whole = Math.floor(rest / 10);
  return `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${rest % 10}`;
}

export function sceneText(
  project: ProjectDoc,
  texts: Record<string, string>,
  scene: Scene,
  maxWords = 6,
): string {
  const words = scene.kept.length ? scene.kept : scene.words;
  const byId = new Map(project.words.map((w) => [w.id, w]));
  const parts = words
    .slice(0, maxWords)
    .map((id) => texts[id] ?? byId.get(id)?.text ?? '');
  return parts.join(' ') + (words.length > maxWords ? '…' : '');
}
