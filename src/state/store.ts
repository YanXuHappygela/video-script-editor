import { create } from 'zustand';
import demoJson from '../data/demo.json';
import { buildProgram, wordAtComp } from '../lib/timeline';
import type { Program } from '../lib/timeline';
import { findFillers } from '../lib/fillers';
import type {
  AspectKey,
  Effects,
  MediaMeta,
  Paragraph,
  ProjectDoc,
  Rect,
  SceneMeta,
  Speaker,
  Word,
} from '../lib/types';
import { ASPECT_RATIOS, DEFAULT_EFFECTS } from '../lib/types';

type DemoJson = {
  project: { title: string; media: MediaMeta };
  speakers: Speaker[];
  paragraphs: Paragraph[];
  scenes: SceneMeta[];
  words: Word[];
};

const demo = demoJson as unknown as DemoJson;

export const demoProject: ProjectDoc = {
  title: demo.project.title,
  media: demo.project.media,
  speakers: demo.speakers,
  paragraphs: demo.paragraphs,
  scenes: demo.scenes,
  words: demo.words,
};

export type Snapshot = {
  deleted: Record<string, boolean>;
  texts: Record<string, string>;
  splits: string[];
  title: string;
};

export type Selection = { a: number; b: number };

export type PanelKind = 'none' | 'crop' | 'shortcuts';

type EditorState = {
  title: string;
  deleted: Record<string, boolean>;
  texts: Record<string, string>;
  splits: string[];
  crop: Rect;
  aspect: AspectKey;
  effects: Effects;

  program: Program;
  fillers: Set<string>;

  doc: ProjectDoc;
  uploadOpen: boolean;
  selection: Selection | null;
  anchor: number | null;
  caret: number;
  sceneSel: string | null;
  cropBefore: { rect: Rect; aspect: AspectKey } | null;
  playhead: number;
  playing: boolean;
  rate: number;
  volume: number;
  seekToken: number;
  activeWord: string | null;

  showRemoved: boolean;
  zoom: number;
  cropMode: boolean;
  showCropped: boolean;
  panel: PanelKind;
  exportOpen: boolean;
  toast: string | null;

  past: Snapshot[];
  future: Snapshot[];

  select: (index: number, extend?: boolean) => void;
  selectRange: (a: number, b: number) => void;
  moveCaret: (delta: number, extend?: boolean) => void;
  clearSelection: () => void;
  selectScene: (id: string | null) => void;
  deleteSelectedScene: () => void;
  removeSelection: () => void;
  restoreSelection: () => void;
  restoreWord: (id: string) => void;
  removeFillers: () => void;
  restoreAll: () => void;
  undo: () => void;
  redo: () => void;

  seek: (t: number) => void;
  setPlayhead: (t: number, fromPlayback?: boolean) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  setRate: (r: number) => void;
  setVolume: (v: number) => void;
  splitAtPlayhead: () => void;
  deleteScene: (sceneId: string) => void;
  deleteSelectionScene: () => void;

  setCrop: (rect: Rect) => void;
  setAspect: (aspect: AspectKey) => void;
  resetCrop: () => void;
  setEffects: (effects: Partial<Effects>) => void;
  enterCrop: () => void;
  confirmCrop: () => void;
  cancelCrop: () => void;
  setShowCropped: (on: boolean) => void;

  setShowRemoved: (on: boolean) => void;
  setZoom: (z: number) => void;
  setPanel: (p: PanelKind) => void;
  loadDoc: (doc: ProjectDoc) => void;
  openUpload: () => void;
  closeUpload: () => void;
  openExport: () => void;
  closeExport: () => void;
  showToast: (msg: string) => void;
  rename: (title: string) => void;
  setWordText: (id: string, text: string) => void;
  reset: () => void;
};

const defaultCrop = (): Rect => ({ x: 0, y: 0, w: 1, h: 1 });

const initialFillers = findFillers(demoProject.words);
const initialProgram = buildProgram(demoProject, {}, []);

function snapshot(s: EditorState): Snapshot {
  return {
    deleted: { ...s.deleted },
    texts: { ...s.texts },
    splits: [...s.splits],
    title: s.title,
  };
}

function adaptPlayhead(oldProgram: Program, nextProgram: Program, t: number): number {
  const seg = oldProgram.segments.find((s) => t >= s.compStart && t <= s.compEnd);
  if (!seg) return Math.min(t, nextProgram.duration);
  const source = seg.start + (t - seg.compStart);
  for (const s of nextProgram.segments) {
    if (source >= s.start && source <= s.end) {
      return Math.min(nextProgram.duration, s.compStart + (source - s.start));
    }
  }
  const after = nextProgram.segments.find((s) => s.start > source);
  return after ? after.compStart : nextProgram.duration;
}

export const useEditor = create<EditorState>()((set, get) => {
  /** Push history + recompute the programme after an edit. */
  const commit = (mutate: (draft: Snapshot) => void) => {
    const state = get();
    const before = snapshot(state);
    const draft = snapshot(state);
    mutate(draft);
    const nextProgram = buildProgram(state.doc, draft.deleted, draft.splits);
    const playhead = adaptPlayhead(state.program, nextProgram, state.playhead);
    const fillers = new Set(
      findFillers(get().doc.words.map((w) => ({ ...w, text: draft.texts[w.id] ?? w.text }))),
    );
    set({
      ...draft,
      program: nextProgram,
      fillers,
      past: [...state.past, before].slice(-80),
      future: [],
      playhead,
      activeWord: wordAtComp(nextProgram, playhead),
      seekToken: state.seekToken + 1,
    });
  };

  return {
    doc: demoProject,
    uploadOpen: false,
    title: demoProject.title,
    deleted: {},
    texts: {},
    splits: [],
    crop: defaultCrop(),
    aspect: 'source',
    effects: { ...DEFAULT_EFFECTS },

    program: initialProgram,
    fillers: new Set(initialFillers),

    selection: null,
    anchor: null,

    playhead: 0,
    playing: false,
    rate: 1,
    volume: 1,
    seekToken: 0,
    activeWord: null,

    showRemoved: true,
    zoom: 60,
    caret: 0,
    sceneSel: null,
    cropBefore: null,
    cropMode: false,
    showCropped: false,
    panel: 'none',
    exportOpen: false,
    toast: null,

    past: [],
    future: [],

    select: (index, extend = false) => {
      const st = get();
      const anchor = extend && st.anchor !== null ? st.anchor : index;
      set({
        anchor,
        caret: index,
        sceneSel: null,
        selection: { a: Math.min(anchor, index), b: Math.max(anchor, index) },
      });
    },

    selectRange: (a, b) =>
      set({
        anchor: a,
        caret: b,
        sceneSel: null,
        selection: { a: Math.min(a, b), b: Math.max(a, b) },
      }),

    // keyboard caret: one word per press, exactly like a text editor
    moveCaret: (delta, extend = false) => {
      const st = get();
      const total = get().doc.words.length;
      if (!total) return;
      const base = st.selection ? (delta > 0 ? st.selection.b : st.selection.a) : st.caret;
      const next = Math.max(0, Math.min(total - 1, base + delta));
      st.select(next, extend);
      const span = st.program.wordComp[get().doc.words[next].id];
      if (span) st.seek(span.start + 0.005);
    },

    clearSelection: () => set({ selection: null, anchor: null, sceneSel: null }),

    selectScene: (id) => set({ sceneSel: id, selection: null, anchor: null }),

    deleteSelectedScene: () => {
      const id = get().sceneSel;
      if (!id) return;
      set({ sceneSel: null });
      get().deleteScene(id);
    },

    removeSelection: () => {
      const { selection } = get();
      if (!selection) return;
      const ids = get().doc.words
        .slice(selection.a, selection.b + 1)
        .map((w) => w.id)
        .filter((id) => !get().deleted[id]);
      if (!ids.length) return;
      commit((draft) => {
        for (const id of ids) draft.deleted[id] = true;
      });
      set({ selection: null, anchor: null });
    },

    restoreSelection: () => {
      const { selection } = get();
      if (!selection) return;
      const ids = get().doc.words.slice(selection.a, selection.b + 1).map((w) => w.id);
      commit((draft) => {
        for (const id of ids) delete draft.deleted[id];
      });
      set({ selection: null, anchor: null });
    },

    restoreWord: (id) => {
      if (!get().deleted[id]) return;
      commit((draft) => {
        delete draft.deleted[id];
      });
      get().showToast('Word restored');
    },

    removeFillers: () => {
      const st = get();
      const removable = get().doc.words.filter((w) => st.fillers.has(w.id) && !st.deleted[w.id]);
      if (!removable.length) {
        st.showToast('No filler words left');
        return;
      }
      commit((draft) => {
        for (const w of removable) draft.deleted[w.id] = true;
      });
      set({ selection: null, anchor: null });
      st.showToast(`Removed ${removable.length} filler words`);
    },

    restoreAll: () => {
      commit((draft) => {
        draft.deleted = {};
      });
      set({ selection: null, anchor: null });
    },

    undo: () => {
      const st = get();
      const prev = st.past[st.past.length - 1];
      if (!prev) return;
      const nextProgram = buildProgram(st.doc, prev.deleted, prev.splits);
      set({
        ...prev,
        program: nextProgram,
        playhead: adaptPlayhead(st.program, nextProgram, st.playhead),
        activeWord: wordAtComp(nextProgram, adaptPlayhead(st.program, nextProgram, st.playhead)),
        past: st.past.slice(0, -1),
        future: [snapshot(st), ...st.future].slice(0, 80),
        selection: null,
        anchor: null,
        seekToken: st.seekToken + 1,
      });
    },

    redo: () => {
      const st = get();
      const next = st.future[0];
      if (!next) return;
      const nextProgram = buildProgram(st.doc, next.deleted, next.splits);
      const playhead = adaptPlayhead(st.program, nextProgram, st.playhead);
      set({
        ...next,
        program: nextProgram,
        playhead,
        activeWord: wordAtComp(nextProgram, playhead),
        past: [...st.past, snapshot(st)].slice(-80),
        future: st.future.slice(1),
        selection: null,
        anchor: null,
        seekToken: st.seekToken + 1,
      });
    },

    seek: (t) =>
      set((s) => ({
        playhead: Math.max(0, Math.min(t, s.program.duration)),
        activeWord: wordAtComp(s.program, Math.max(0, Math.min(t, s.program.duration))),
        seekToken: s.seekToken + 1,
      })),

    setPlayhead: (t, fromPlayback = false) =>
      set((s) => {
        const clamped = Math.max(0, Math.min(t, s.program.duration));
        const active = wordAtComp(s.program, clamped);
        if (fromPlayback) {
          return active === s.activeWord ? { playhead: clamped } : { playhead: clamped, activeWord: active };
        }
        return { playhead: clamped, activeWord: active, seekToken: s.seekToken + 1 };
      }),

    play: () => {
      if (!get().program.segments.length) {
        get().showToast('Nothing to play — every word is cut');
        return;
      }
      if (get().playhead >= get().program.duration - 0.02) {
        set({ playhead: 0, seekToken: get().seekToken + 1 });
      }
      set({ playing: true });
    },
    pause: () => set({ playing: false }),
    togglePlay: () => (get().playing ? get().pause() : get().play()),
    setRate: (rate) => set({ rate }),
    setVolume: (volume) => set({ volume }),

    splitAtPlayhead: () => {
      const st = get();
      if (!st.program.segments.length) {
        st.showToast('Nothing to split — every word is cut');
        return;
      }
      const t = st.playhead;
      const keptWord = Object.entries(st.program.wordComp).find(
        ([, span]) => t > span.start + 0.05 && t < span.end - 0.05,
      );
      let target: string | null = keptWord ? keptWord[0] : null;
      if (!target) {
        const nextWord = Object.entries(st.program.wordComp).find(([, span]) => span.start > t);
        target = nextWord ? nextWord[0] : null;
      }
      if (!target) {
        st.showToast('Move the playhead inside a clip to split');
        return;
      }
      const scene = st.program.sceneOf[target];
      const sceneWords = st.program.scenes.find((s) => s.id === scene)?.kept ?? [];
      if (sceneWords[0] === target) {
        st.showToast('The playhead is already at a scene boundary');
        return;
      }
      commit((draft) => {
        if (!draft.splits.includes(target!)) draft.splits = [...draft.splits, target!];
      });
      get().showToast('Scene split');
    },

    deleteScene: (sceneId) => {
      const st = get();
      const scene = st.program.scenes.find((s) => s.id === sceneId);
      if (!scene) return;
      const ids = scene.words.filter((id) => !st.deleted[id]);
      if (!ids.length) {
        st.showToast(`Scene ${scene.label} is already cut`);
        return;
      }
      commit((draft) => {
        for (const id of ids) draft.deleted[id] = true;
      });
      if (get().sceneSel === sceneId) set({ sceneSel: null });
      get().showToast(`Deleted scene ${scene.label}`);
    },

    deleteSelectionScene: () => {
      const st = get();
      if (!st.selection) return;
      const word = get().doc.words[st.selection.a];
      const sceneId = st.program.sceneOf[word.id];
      if (sceneId) st.deleteScene(sceneId);
    },

    setCrop: (rect) => {
      const clamp = (v: number) => Math.max(0, Math.min(1, v));
      const w = Math.min(1, Math.max(0.05, rect.w));
      const h = Math.min(1, Math.max(0.05, rect.h));
      const x = clamp(Math.min(rect.x, 1 - w));
      const y = clamp(Math.min(rect.y, 1 - h));
      set({ crop: { x, y, w, h } });
    },

    setAspect: (aspect) => {
      const ratio = ASPECT_RATIOS[aspect];
      if (!ratio) {
        set({ aspect, crop: defaultCrop() });
        return;
      }
      // largest centred rect with the requested display ratio
      const source = get().doc.media.width / get().doc.media.height;
      let w = 1;
      let h = 1;
      if (ratio > source) {
        h = source / ratio;
      } else {
        w = ratio / source;
      }
      set({
        aspect,
        crop: { x: (1 - w) / 2, y: (1 - h) / 2, w, h },
        showCropped: aspect !== 'source' ? true : get().showCropped,
      });
    },

    resetCrop: () =>
      set({
        crop: defaultCrop(),
        aspect: 'source',
        effects: { ...DEFAULT_EFFECTS },
        showCropped: false,
      }),

    setEffects: (effects) => set((s) => ({ effects: { ...s.effects, ...effects } })),

    // crop is a two-step edit: frame it, then confirm with the check button
    enterCrop: () => {
      const st = get();
      set({
        cropMode: true,
        showCropped: false,
        panel: 'crop',
        cropBefore: { rect: { ...st.crop }, aspect: st.aspect },
      });
    },
    confirmCrop: () => {
      set({ cropMode: false, showCropped: true, cropBefore: null, panel: 'crop' });
      get().showToast('Crop applied — it is used in the preview and the export');
    },
    cancelCrop: () => {
      const st = get();
      if (st.cropBefore) {
        set({ crop: st.cropBefore.rect, aspect: st.cropBefore.aspect });
      }
      set({ cropMode: false, showCropped: false, cropBefore: null });
      get().showToast('Crop cancelled');
    },

    setShowCropped: (on) => set({ showCropped: on }),

    setShowRemoved: (on) => set({ showRemoved: on }),

    setZoom: (z) => set({ zoom: Math.max(16, Math.min(220, z)) }),

    setPanel: (p) => set((s) => ({ panel: s.panel === p ? 'none' : p })),

    loadDoc: (next) => {
      const program = buildProgram(next, {}, []);
      set({
        doc: next,
        title: next.title,
        uploadOpen: false,
        deleted: {},
        texts: {},
        splits: [],
        crop: defaultCrop(),
        aspect: 'source',
        effects: { ...DEFAULT_EFFECTS },
        program,
        fillers: new Set(findFillers(next.words)),
        selection: null,
        anchor: null,
        caret: 0,
        sceneSel: null,
        cropBefore: null,
        playhead: 0,
        playing: false,
        activeWord: null,
        past: [],
        future: [],
        seekToken: get().seekToken + 1,
        showCropped: false,
        cropMode: false,
        panel: 'none',
        zoom: 60,
      });
    },
    openUpload: () => set({ uploadOpen: true, playing: false }),
    closeUpload: () => set({ uploadOpen: false }),
    openExport: () => set({ exportOpen: true, playing: false }),
    closeExport: () => set({ exportOpen: false }),

    showToast: (msg) => {
      set({ toast: msg });
      window.setTimeout(() => {
        if (get().toast === msg) set({ toast: null });
      }, 2600);
    },

    rename: (title) => commit((draft) => {
      draft.title = title || 'Untitled recording';
    }),

    setWordText: (id, text) => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (!clean) return;
      commit((draft) => {
        draft.texts[id] = clean;
      });
    },

    reset: () => {
      const fresh = buildProgram(get().doc, {}, []);
      set({
        title: get().doc.title,
        deleted: {},
        texts: {},
        splits: [],
        crop: defaultCrop(),
        aspect: 'source',
        effects: { ...DEFAULT_EFFECTS },
        program: fresh,
        fillers: new Set(initialFillers),
        selection: null,
        anchor: null,
        caret: 0,
        sceneSel: null,
        cropBefore: null,
        playhead: 0,
        playing: false,
        activeWord: null,
        past: [],
        future: [],
        seekToken: get().seekToken + 1,
        showCropped: false,
        cropMode: false,
        panel: 'none',
      });
      get().showToast('Project reset to the original recording');
    },
  };
});

export function wordText(id: string, fallback: string): string {
  return useEditor.getState().texts[id] ?? fallback;
}