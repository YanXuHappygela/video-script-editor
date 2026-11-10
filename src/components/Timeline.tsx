import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Grid3x3,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SkipForward,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditor } from '../state/store';
import { compToSource, formatPrecise, formatTime } from '../lib/timeline';
import { spriteStyle } from '../lib/thumbs';
import { MenuItem, Popover } from './ui';

type ChipStripProps = {
  spans: Record<string, { start: number; end: number }>;
  labels: Record<string, string>;
  pps: number;
  from: number;
  to: number;
  onSeek: (t: number) => void;
};

/**
 * The chip strip is memoised without the playhead: highlighting the spoken word
 * used to rebuild twelve thousand buttons on every animation frame.
 */
const ChipStrip = memo(function ChipStrip({ spans, labels, pps, from, to, onSeek }: ChipStripProps) {
  return (
    <div className="chips">
      {Object.entries(spans)
        .filter(([, span]) => span.end * pps >= from && span.start * pps <= to)
        .map(([id, span]) => {
          const w = Math.max(2, (span.end - span.start) * pps - 1);
          return (
            <button
              key={id}
              className="chip"
              style={{ position: 'absolute', left: span.start * pps, width: w }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSeek(span.start + 0.005)}
              title={labels[id]}
            >
              {w > 30 ? labels[id] : ''}
            </button>
          );
        })}
    </div>
  );
});

export function Timeline() {
  const doc = useEditor((s) => s.doc);
  const program = useEditor((s) => s.program);
  const zoom = useEditor((s) => s.zoom);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const rate = useEditor((s) => s.rate);
  const volume = useEditor((s) => s.volume);
  const texts = useEditor((s) => s.texts);
  const activeWord = useEditor((s) => s.activeWord);

  const togglePlay = useEditor((s) => s.togglePlay);
  const seek = useEditor((s) => s.seek);
  const setZoom = useEditor((s) => s.setZoom);
  const setRate = useEditor((s) => s.setRate);
  const setVolume = useEditor((s) => s.setVolume);
  const splitAtPlayhead = useEditor((s) => s.splitAtPlayhead);
  const sceneSel = useEditor((s) => s.sceneSel);
  const selectScene = useEditor((s) => s.selectScene);
  const deleteSelectedScene = useEditor((s) => s.deleteSelectedScene);
  const showToast = useEditor((s) => s.showToast);

  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef(false);

  const [compact, setCompact] = useState(false);
  const [showWords, setShowWords] = useState(true);
  const [showFilm, setShowFilm] = useState(true);
  const [menu, setMenu] = useState<'speed' | 'volume' | 'tool' | null>(null);
  // only the chips inside the viewport are mounted: a 90 minute transcript has
  // more than ten thousand of them and they used to all render at once
  const [window_, setWindow_] = useState({ from: 0, to: 2400 });

  const labels = useMemo(() => {
    const out: Record<string, string> = {};
    for (const w of doc.words) out[w.id] = texts[w.id] ?? w.text;
    return out;
  }, [doc, texts]);

  const pps = zoom;
  const duration = Math.max(program.duration, 1);
  const canvasWidth = Math.max(560, duration * pps + 24);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      // quantised so a smooth auto-scroll during playback does not re-render
      const from = Math.floor(Math.max(0, el.scrollLeft - 600) / 400) * 400;
      const to = Math.ceil((el.scrollLeft + el.clientWidth + 600) / 400) * 400;
      setWindow_((prev) => (prev.from === from && prev.to === to ? prev : { from, to }));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !playing) return;
    const x = playhead * pps;
    if (x < el.scrollLeft + 30) el.scrollLeft = Math.max(0, x - 30);
    else if (x > el.scrollLeft + el.clientWidth - 70) el.scrollLeft = x - el.clientWidth + 70;
  }, [playhead, playing, pps]);

  // scrub handlers stay stable so memoised children do not rebuild every frame
  const scrubRef = useRef({ pps, duration: program.duration });
  scrubRef.current = { pps, duration: program.duration };

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const t = (clientX - rect.left) / scrubRef.current.pps;
      seek(Math.max(0, Math.min(t, scrubRef.current.duration)));
    },
    [seek],
  );

  const startScrub = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      scrubbing.current = true;
      seekFromClientX(e.clientX);
      const move = (ev: PointerEvent) => {
        if (scrubbing.current) seekFromClientX(ev.clientX);
      };
      const up = () => {
        scrubbing.current = false;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [seekFromClientX],
  );

  const step = pps >= 90 ? 1 : pps >= 45 ? 2 : pps >= 22 ? 5 : 10;
  const ruler = useMemo(() => {
    const nodes: React.ReactNode[] = [];
    for (let t = 0; t <= duration + step; t += step) {
      const major = t % (step * 2) === 0;
      nodes.push(
        <span key={t}>
          <span className={`ruler-tick ${major ? 'major' : ''}`} style={{ left: t * pps }} />
          {major ? (
            <span className="ruler-label" style={{ left: t * pps }}>
              {formatTime(t)}
            </span>
          ) : null}
        </span>,
      );
    }
    return nodes;
  }, [duration, pps, step]);

  const activeSceneId =
    program.scenes.find((s) => playhead >= s.compStart && playhead < s.compEnd)?.id ??
    program.scenes[program.scenes.length - 1]?.id;

  const activeSpan = activeWord ? program.wordComp[activeWord] ?? null : null;

  return (
    <footer className="dock" style={compact ? { height: 46 } : undefined}>
      <div className="transport">
        <button
          className="icon-btn"
          title={compact ? 'Expand timeline' : 'Collapse timeline'}
          onClick={() => setCompact(!compact)}
        >
          {compact ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        </button>

        <div className="popover-wrap">
          <button
            className="icon-btn"
            title="Volume"
            onClick={() => setMenu(menu === 'volume' ? null : 'volume')}
          >
            {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <Popover open={menu === 'volume'} onClose={() => setMenu(null)} vertical="up" width={190}>
            <div style={{ padding: '8px 10px' }}>
              <div className="slider-head" style={{ marginBottom: 4 }}>
                <span>Volume</span>
                <span>{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
              />
            </div>
          </Popover>
        </div>

        <button className="rec-btn" onClick={() => showToast('Recording is not available in this demo')}>
          <span className="rec-dot" />
          Record
        </button>

        <button className="play-btn" onClick={togglePlay} title="Play / pause (Space)">
          {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        </button>

        <button className="icon-btn" title="Back 1s" onClick={() => seek(playhead - 1)}>
          <SkipBack size={15} />
        </button>

        <div className="popover-wrap">
          <button className="speed-btn" onClick={() => setMenu(menu === 'speed' ? null : 'speed')}>
            {rate}×
          </button>
          <Popover open={menu === 'speed'} onClose={() => setMenu(null)} vertical="up" width={150}>
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
              <MenuItem key={r} onClick={() => { setRate(r); setMenu(null); }} checked={rate === r}>
                {r}×
              </MenuItem>
            ))}
          </Popover>
        </div>

        <button className="chip-btn" onClick={splitAtPlayhead} title="Split at playhead (S)">
          <Scissors size={14} strokeWidth={1.9} />
          Split
        </button>

        {sceneSel ? (
          <button
            className="chip-btn danger"
            onClick={deleteSelectedScene}
            title="Delete the selected segment (Delete)"
          >
            <Trash2 size={14} strokeWidth={1.9} />
            Delete segment {program.scenes.find((s) => s.id === sceneSel)?.label ?? ''}
          </button>
        ) : null}

        <span className="readout">
          <span className="now">{formatPrecise(playhead)}</span>
          <span>/</span>
          <span>{formatPrecise(program.duration)}</span>
        </span>

        <span className="grow" />

        <button className="icon-btn" title="Forward 1s" onClick={() => seek(playhead + 1)}>
          <SkipForward size={15} />
        </button>

        <div className="zoom-group">
          <button className="icon-btn" title="Zoom out" onClick={() => setZoom(pps - 10)}>
            <ZoomOut size={15} />
          </button>
          <span className="zoom-value">{Math.round((pps / 48) * 100)}%</span>
          <button className="icon-btn" title="Zoom in" onClick={() => setZoom(pps + 10)}>
            <ZoomIn size={15} />
          </button>
        </div>

        <div className="popover-wrap">
          <button
            className="chip-btn"
            onClick={() => setMenu(menu === 'tool' ? null : 'tool')}
            title="Timeline tool"
          >
            <MousePointer2 size={14} strokeWidth={1.9} />
            <ChevronDown size={12} strokeWidth={2} />
          </button>
          <Popover open={menu === 'tool'} onClose={() => setMenu(null)} vertical="up" align="right" width={190}>
            <div className="menu-label">Tool</div>
            <MenuItem icon={<MousePointer2 size={13} />} checked onClick={() => setMenu(null)}>
              Select
            </MenuItem>
            <MenuItem
              icon={<Scissors size={13} />}
              shortcut="S"
              onClick={() => {
                splitAtPlayhead();
                setMenu(null);
              }}
            >
              Split at playhead
            </MenuItem>
          </Popover>
        </div>

        <div className="view-toggle">
          <button
            className={showFilm ? 'on' : ''}
            title="Filmstrip"
            onClick={() => setShowFilm(!showFilm)}
          >
            <Grid3x3 size={14} strokeWidth={1.9} />
          </button>
          <button
            className={showWords ? 'on' : ''}
            title="Transcript chips"
            onClick={() => setShowWords(!showWords)}
          >
            <Type size={14} strokeWidth={1.9} />
          </button>
        </div>
      </div>

      {compact ? null : (
        <div className="timeline-main">
          <div className="tl-gutter">
            <button
              className="add-tile"
              title="Add media (not available in this demo)"
              onClick={() => showToast('This demo ships one recording — media import is disabled')}
            >
              <Plus size={16} strokeWidth={1.8} />
            </button>
          </div>

          <div className="tl-scroll" ref={scrollRef}>
            <div className="tl-canvas" ref={canvasRef} style={{ width: canvasWidth }}>
              <div className="ruler" onPointerDown={startScrub}>
                {ruler}
              </div>

              {showFilm ? (
                <div className="track" onPointerDown={startScrub}>
                  {program.scenes.map((scene) => {
                    const w = (scene.compEnd - scene.compStart) * pps;
                    if (w < 1.5) return null;
                    // only the cells inside the viewport are mounted: a 70 minute
                    // recording at 125 px/s would otherwise build 8000 thumbnails
                    const left = scene.compStart * pps;
                    const from = Math.max(left, window_.from);
                    const to = Math.min(left + w, window_.to);
                    if (to <= from) return null;
                    const cells = Math.max(1, Math.round((to - from) / 66));
                    return (
                      <div
                        key={scene.id}
                        className={`clip ${scene.id === activeSceneId ? 'active' : ''} ${
                          scene.id === sceneSel ? 'selected' : ''
                        }`}
                        style={{ left: scene.compStart * pps, width: w }}
                        title={`Segment ${scene.label} · ${(
                          scene.compEnd - scene.compStart
                        ).toFixed(1)}s${scene.id === sceneSel ? ' — selected, press Delete' : ''}`}
                        onPointerDown={(e) => {
                          selectScene(scene.id);
                          startScrub(e);
                        }}
                      >
                        <div className="clip-strip">
                          {Array.from({ length: cells }).map((_, k) => {
                            const px = from + (k + 0.5) * 66;
                            const t = px / pps;
                            const src = compToSource(program, t);
                            return (
                              <span
                                key={k}
                                className="thumb"
                                style={{
                                  ...spriteStyle(doc.media, src, 66, 61),
                                  marginLeft: k === 0 ? from - left : undefined,
                                }}
                              />
                            );
                          })}
                        </div>
                        <span className="clip-name">
                          {scene.label} · {(scene.compEnd - scene.compStart).toFixed(1)}s
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {showFilm
                ? program.segments.slice(1).map((seg) => (
                    <span
                      key={`cut-${seg.index}`}
                      className="cut-mark"
                      style={{ left: seg.compStart * pps }}
                      title="Cut — the video jumps here"
                    />
                  ))
                : null}

              {showWords ? (
                <ChipStrip
                  spans={program.wordComp}
                  labels={labels}
                  pps={pps}
                  from={window_.from}
                  to={window_.to}
                  onSeek={seek}
                />
              ) : null}

              {showWords && activeSpan ? (
                <span
                  className="chip-cursor"
                  style={{
                    left: activeSpan.start * pps,
                    width: Math.max(2, (activeSpan.end - activeSpan.start) * pps - 1),
                  }}
                />
              ) : null}

              <div className="playhead" style={{ left: playhead * pps }} />
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
