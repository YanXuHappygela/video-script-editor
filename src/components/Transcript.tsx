import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  ChevronsUpDown,
  Eraser,
  Eye,
  EyeOff,
  PencilLine,
  RotateCcw,
  Scissors,
  Trash2,
  Undo2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useEditor } from '../state/store';
import type { Word } from '../lib/types';
import { formatTime } from '../lib/timeline';


type ParaHandlers = {
  down: (e: React.PointerEvent, word: Word, index: number) => void;
  enter: (index: number) => void;
  double: (word: Word) => void;
  ctx: (e: React.MouseEvent, index: number) => void;
};

type ParaProps = {
  words: Word[];
  offset: number;
  prevWord: Word | null;
  selFrom: number;
  selTo: number;
  deleted: Record<string, boolean>;
  fillers: Set<string>;
  texts: Record<string, string>;
  sceneOf: Record<string, string>;
  showRemoved: boolean;
  activeId: string | null;
  editingId: string | null;
  speakerName: string;
  withSpeaker: boolean;
  handlers: ParaHandlers;
  commitEdit: (id: string, value: string) => void;
  cancelEdit: () => void;
};

/**
 * One paragraph is memoised on purpose: a caret change used to re-render every
 * word of a 12 000 word transcript, which cost more than half a second per
 * click. Now only the paragraphs whose selection or active word changed work.
 */
const ParaRow = memo(function ParaRow(p: ParaProps) {
  return (
    <p className="para">
      {p.withSpeaker ? (
        <span className="speaker-row">
          <span className="speaker-block">
            <Video size={14} strokeWidth={1.9} />
          </span>
          <span className="speaker-name">{p.speakerName}</span>
        </span>
      ) : null}
      {p.words.map((word, wIndex) => {
        const index = p.offset + wIndex;
        const removed = !!p.deleted[word.id];
        if (removed && !p.showRemoved) return null;
        const before = wIndex > 0 ? p.words[wIndex - 1] : p.prevWord;
        const sceneBreak =
          before !== null &&
          p.sceneOf[before.id] !== p.sceneOf[word.id] &&
          !(p.deleted[before.id] && !p.showRemoved);
        const isSelected = p.selFrom >= 0 && index >= p.selFrom && index <= p.selTo;
        const classes = ['word'];
        if (removed) classes.push('is-removed');
        if (p.fillers.has(word.id)) classes.push('is-filler');
        if (isSelected) classes.push('is-selected');
        if (p.activeId === word.id && !removed) classes.push('is-active');
        const text = p.texts[word.id] ?? word.text;

        return (
          <span key={word.id}>
            {sceneBreak ? <span className="cut" /> : null}
            {p.editingId === word.id ? (
              <input
                className="word-input"
                autoFocus
                defaultValue={text}
                style={{ width: `${Math.max(3, text.length + 1)}ch` }}
                onBlur={(e) => p.commitEdit(word.id, e.currentTarget.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') p.commitEdit(word.id, e.currentTarget.value);
                  if (e.key === 'Escape') p.cancelEdit();
                }}
              />
            ) : (
              <span
                className={classes.join(' ')}
                title={removed ? 'Removed from the video — double-click to restore' : undefined}
                onPointerDown={(e) => p.handlers.down(e, word, index)}
                onPointerEnter={() => p.handlers.enter(index)}
                onDoubleClick={() => p.handlers.double(word)}
                onContextMenu={(e) => p.handlers.ctx(e, index)}
              >
                {text}
              </span>
            )}
            {wIndex < p.words.length - 1 ? ' ' : ''}
          </span>
        );
      })}
    </p>
  );
});

type CtxState = { x: number; y: number; index: number; sel: { a: number; b: number } } | null;

export function Transcript() {
  const doc = useEditor((s) => s.doc);
  const texts = useEditor((s) => s.texts);
  const deleted = useEditor((s) => s.deleted);
  const selection = useEditor((s) => s.selection);
  const activeWord = useEditor((s) => s.activeWord);
  const showRemoved = useEditor((s) => s.showRemoved);
  const fillers = useEditor((s) => s.fillers);
  const program = useEditor((s) => s.program);
  const title = useEditor((s) => s.title);

  const select = useEditor((s) => s.select);
  const selectRange = useEditor((s) => s.selectRange);
  const clearSelection = useEditor((s) => s.clearSelection);
  const removeSelection = useEditor((s) => s.removeSelection);
  const restoreSelection = useEditor((s) => s.restoreSelection);
  const restoreWord = useEditor((s) => s.restoreWord);
  const removeFillers = useEditor((s) => s.removeFillers);
  const restoreAll = useEditor((s) => s.restoreAll);
  const setShowRemoved = useEditor((s) => s.setShowRemoved);
  const setWordText = useEditor((s) => s.setWordText);
  const rename = useEditor((s) => s.rename);
  const seek = useEditor((s) => s.seek);
  const splitAtPlayhead = useEditor((s) => s.splitAtPlayhead);
  const showToast = useEditor((s) => s.showToast);

  const [editing, setEditing] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ctx, setCtx] = useState<CtxState>(null);
  const [titleDraft, setTitleDraft] = useState(title);

  useEffect(() => setTitleDraft(title), [title]);

  const paragraphs = useMemo(() => {
    const groups: { id: string; speaker: string; words: Word[]; startIndex: number }[] = [];
    let current: (typeof groups)[number] | null = null;
    doc.words.forEach((w, i) => {
      if (!current || current.id !== w.para) {
        const para = doc.paragraphs.find((p) => p.id === w.para);
        current = { id: w.para, speaker: para?.speaker ?? 'speaker-1', words: [], startIndex: i };
        groups.push(current);
      }
      current.words.push(w);
    });
    return groups;
  }, [doc]);

  useEffect(() => {
    if (!dragging) return;
    const up = () => setDragging(false);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
    };
  }, [dragging]);

  useEffect(() => {
    if (!ctx) return;
    const close = () => setCtx(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctx]);

  const deletedCount = Object.keys(deleted).length;
  const keptCount = doc.words.length - deletedCount;
  const remainingFillers = doc.words.filter((w) => fillers.has(w.id) && !deleted[w.id]).length;
  const speakerName =
    doc.speakers.find((s) => s.id === doc.paragraphs[0]?.speaker)?.name ?? 'Speaker 1';



  const commitTitle = () => {
    if (titleDraft.trim() !== title) rename(titleDraft.trim());
  };

  const openContext = useCallback((e: React.MouseEvent, index: number) => {
    e.preventDefault();
    const sel = useEditor.getState().selection;
    if (!sel || index < sel.a || index > sel.b) {
      select(index);
    }
    const range = useEditor.getState().selection ?? { a: index, b: index };
    setCtx({ x: e.clientX, y: e.clientY, index, sel: range });
  }, [select]);

  const indexById = useMemo(
    () => new Map(doc.words.map((w, i) => [w.id, i])),
    [doc],
  );
  const activeIndex = activeWord ? (indexById.get(activeWord) ?? -1) : -1;
  const editIndex = editing ? (indexById.get(editing) ?? -1) : -1;

  // handlers are stable so memoised paragraphs never re-render just because the
  // parent did; they read the live state from a ref instead
  const live = useRef({ deleted, program, dragging });
  live.current = { deleted, program, dragging };

  const commitEdit = useCallback(
    (id: string, value: string) => {
      setWordText(id, value);
      setEditing(null);
    },
    [setWordText],
  );
  const cancelEdit = useCallback(() => setEditing(null), []);

  const handlers = useMemo<ParaHandlers>(
    () => ({
      down: (e, word, index) => {
        if (e.button === 2) return;
        e.preventDefault();
        select(index, e.shiftKey);
        setDragging(true);
        if (e.shiftKey) return;
        if (live.current.deleted[word.id]) return;
        const span = live.current.program.wordComp[word.id];
        if (span) seek(span.start + 0.005);
      },
      enter: (index) => {
        if (!live.current.dragging) return;
        select(index, true);
      },
      double: (word) => {
        if (live.current.deleted[word.id]) restoreWord(word.id);
        else setEditing(word.id);
      },
      ctx: (e, index) => openContext(e, index),
    }),
    [select, seek, restoreWord, openContext],
  );

  const ctxWord = ctx ? doc.words[ctx.index] : null;
  const ctxScene = ctxWord ? program.scenes.find((s) => s.id === program.sceneOf[ctxWord.id]) : null;
  const ctxSelection = ctx?.sel ?? null;
  const ctxCount = ctxSelection ? ctxSelection.b - ctxSelection.a + 1 : 1;
  const ctxRemoved = ctxSelection
    ? doc.words.slice(ctxSelection.a, ctxSelection.b + 1).every((w) => deleted[w.id])
    : false;

  return (
    <section className="pane pane-doc">
      <div className="doc-head">
        <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <button className="doc-tab active">
            <PencilLine size={13} strokeWidth={1.9} />
            Write
          </button>
          <button
            className="doc-tab"
            onClick={() => showToast('The script view is not part of this build')}
          >
            <Captions size={13} strokeWidth={1.9} />
            Scenes
          </button>
        </div>
        <div className="doc-head-actions">
          <button
            className="icon-btn"
            title="Add speaker"
            onClick={() => showToast('This recording has one speaker')}
          >
            <UserPlus size={15} strokeWidth={1.8} />
          </button>
          <button
            className="icon-btn"
            title="Collapse document"
            onClick={() => showToast('Layout lock is on')}
          >
            <ChevronsUpDown size={15} strokeWidth={1.8} />
          </button>
        </div>
      </div>

      <div className="doc-scroll" onPointerUp={() => setDragging(false)}>
        <input
          className="doc-title"
          value={titleDraft}
          spellCheck={false}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={commitTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          aria-label="Recording title"
        />

        <div className="doc-meta">
          <span>{keptCount} {keptCount === 1 ? 'word' : 'words'}</span>
          <span className="dot-sep" />
          <span>{program.scenes.length} {program.scenes.length === 1 ? 'scene' : 'scenes'}</span>
          <span className="dot-sep" />
          <span>{formatTime(program.duration, true)} runtime</span>
          {deletedCount > 0 ? (
            <>
              <span className="dot-sep" />
              <span style={{ color: 'var(--violet-700)' }}>{deletedCount} words cut</span>
            </>
          ) : null}
        </div>

        <div className="doc-actions">
          <button
            className="text-btn"
            onClick={() => showToast('Speakers cannot be added in this demo')}
          >
            <UserPlus size={13} strokeWidth={1.9} />
            Add speaker
          </button>
          <button
            className="text-btn danger"
            onClick={removeFillers}
            title="Remove every detected filler word in one undoable step"
          >
            <Eraser size={13} strokeWidth={1.9} />
            Remove fillers
            <span className="count">{remainingFillers}</span>
          </button>
          <button
            className={`text-btn ${showRemoved ? 'on' : ''}`}
            onClick={() => setShowRemoved(!showRemoved)}
            title="Removed words stay in the document so the cut is visible"
          >
            {showRemoved ? <Eye size={13} strokeWidth={1.9} /> : <EyeOff size={13} strokeWidth={1.9} />}
            Removed words
          </button>
          {deletedCount > 0 ? (
            <button className="text-btn" onClick={restoreAll}>
              <RotateCcw size={13} strokeWidth={1.9} />
              Restore all
            </button>
          ) : null}
        </div>

        <div className="doc-body">
          {paragraphs.map((para, pIndex) => {
            const from = para.startIndex;
            const to = from + para.words.length - 1;
            const overlaps = selection !== null && selection.b >= from && selection.a <= to;
            const activeHere =
              activeIndex >= from && activeIndex <= to ? (activeWord ?? null) : null;
            const editHere = editIndex >= from && editIndex <= to ? editing : null;
            return (
              <ParaRow
                key={para.id}
                words={para.words}
                offset={from}
                prevWord={from > 0 ? doc.words[from - 1] : null}
                selFrom={overlaps ? Math.max(from, selection.a) : -1}
                selTo={overlaps ? Math.min(to, selection.b) : -1}
                deleted={deleted}
                fillers={fillers}
                texts={texts}
                sceneOf={program.sceneOf}
                showRemoved={showRemoved}
                activeId={activeHere}
                editingId={editHere}
                speakerName={speakerName}
                withSpeaker={pIndex === 0}
                handlers={handlers}
                commitEdit={commitEdit}
                cancelEdit={cancelEdit}
              />
            );
          })}

          {keptCount === 0 ? (
            <div className="doc-empty">
              Every word is cut, so the programme is empty.
              <br />
              <button className="text-btn" style={{ marginTop: 8 }} onClick={restoreAll}>
                <Undo2 size={13} /> Restore all words
              </button>
            </div>
          ) : null}

          <div className="doc-end">
            <span>End of transcript</span>
            <span className="hint">
              <span className="kbd">⌫</span> deletes a selection
            </span>
          </div>
        </div>
      </div>

      {ctx && ctxWord ? (
        <div
          className="ctx-menu"
          style={{
            left: Math.min(ctx.x, window.innerWidth - 230),
            top: Math.min(ctx.y, window.innerHeight - 220),
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="menu-label">
            {ctxCount} word{ctxCount > 1 ? 's' : ''} · scene {ctxScene?.label ?? '—'}
          </div>
          {ctxRemoved ? (
            <button
              className="menu-item"
              onClick={() => {
                if (ctxSelection) selectRange(ctxSelection.a, ctxSelection.b);
                restoreSelection();
                setCtx(null);
              }}
            >
              <Undo2 size={14} /> Restore selection
            </button>
          ) : (
            <button
              className="menu-item"
              onClick={() => {
                if (ctxSelection) selectRange(ctxSelection.a, ctxSelection.b);
                removeSelection();
                setCtx(null);
              }}
            >
              <Trash2 size={14} /> Cut from video
              <span className="kbd">⌫</span>
            </button>
          )}
          <button
            className="menu-item"
            onClick={() => {
              clearSelection();
              splitAtPlayhead();
              setCtx(null);
            }}
          >
            <Scissors size={14} /> Split scene at playhead
            <span className="kbd">S</span>
          </button>
          <div className="menu-sep" />
          <button
            className="menu-item danger"
            onClick={() => {
              if (ctxScene) useEditor.getState().deleteScene(ctxScene.id);
              setCtx(null);
            }}
          >
            <Trash2 size={14} /> Delete scene {ctxScene?.label}
          </button>
        </div>
      ) : null}
    </section>
  );
}
