import { useEffect, useRef, useState } from 'react';
import { Aperture, Check, ChevronDown, Crop, X } from 'lucide-react';
import { useEditor } from '../state/store';
import { segmentAt } from '../lib/timeline';
import type { AspectKey, Rect } from '../lib/types';
import { ASPECT_RATIOS } from '../lib/types';
import { Popover, useSize } from './ui';
import { outputSize } from '../lib/exporter';

const ASPECT_OPTIONS: { key: AspectKey; label: string; w: number; h: number }[] = [
  { key: 'source', label: 'Original', w: 26, h: 12 },
  { key: '16:9', label: '16:9', w: 24, h: 14 },
  { key: '9:16', label: '9:16', w: 12, h: 20 },
  { key: '1:1', label: '1:1', w: 17, h: 17 },
  { key: '4:5', label: '4:5', w: 15, h: 19 },
  { key: '4:3', label: '4:3', w: 22, h: 16 },
];

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function Preview() {
  const doc = useEditor((s) => s.doc);
  const program = useEditor((s) => s.program);
  const playing = useEditor((s) => s.playing);
  const rate = useEditor((s) => s.rate);
  const volume = useEditor((s) => s.volume);
  const seekToken = useEditor((s) => s.seekToken);
  const crop = useEditor((s) => s.crop);
  const aspect = useEditor((s) => s.aspect);
  const cropMode = useEditor((s) => s.cropMode);
  const showCropped = useEditor((s) => s.showCropped);
  const panel = useEditor((s) => s.panel);

  const setCrop = useEditor((s) => s.setCrop);
  const setAspect = useEditor((s) => s.setAspect);
  const enterCrop = useEditor((s) => s.enterCrop);
  const confirmCrop = useEditor((s) => s.confirmCrop);
  const cancelCrop = useEditor((s) => s.cancelCrop);
  const setPanel = useEditor((s) => s.setPanel);
  const resetCrop = useEditor((s) => s.resetCrop);
  const pause = useEditor((s) => s.pause);
  const showToast = useEditor((s) => s.showToast);

  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const size = useSize(wrapRef);
  const seeking = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState(false);

  const media = doc.media;
  const mediaAspect = media.width / media.height;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.playbackRate = rate;
  }, [volume, rate]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onSeeked = () => {
      seeking.current = false;
    };
    const onEnded = () => pause();
    v.addEventListener('seeked', onSeeked);
    v.addEventListener('ended', onEnded);
    return () => {
      v.removeEventListener('seeked', onSeeked);
      v.removeEventListener('ended', onEnded);
    };
  }, [pause]);

  // jump to the requested composition time
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const st = useEditor.getState();
    const seg = segmentAt(st.program, st.playhead);
    if (!seg) return;
    const target = clamp(
      seg.start + (st.playhead - seg.compStart),
      seg.start,
      Math.max(seg.start, seg.end - 0.008),
    );
    if (Math.abs(v.currentTime - target) > 0.04) {
      seeking.current = true;
      v.currentTime = target;
    }
  }, [seekToken]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => undefined);
    } else {
      v.pause();
    }
  }, [playing]);

  // Enter confirms the crop, Escape drops it
  useEffect(() => {
    if (!cropMode) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmCrop();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelCrop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cropMode, confirmCrop, cancelCrop]);

  // playback clock: video time drives composition time, cuts are skipped on the fly
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const st = useEditor.getState();
      const v = videoRef.current;
      if (!v || !st.playing || seeking.current) return;
      const cur = segmentAt(st.program, st.playhead);
      if (!cur) return;

      if (v.currentTime >= cur.end - 0.012) {
        const next = st.program.segments[cur.index + 1];
        if (next) {
          seeking.current = true;
          v.currentTime = next.start + 0.001;
          const p = v.play();
          if (p && typeof p.catch === 'function') p.catch(() => undefined);
          st.setPlayhead(next.compStart, true);
        } else {
          st.pause();
          st.setPlayhead(st.program.duration, true);
        }
        return;
      }
      if (v.currentTime < cur.start - 0.03) {
        seeking.current = true;
        v.currentTime = cur.start;
        return;
      }
      st.setPlayhead(cur.compStart + (v.currentTime - cur.start), true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pad = 16;
  const availW = Math.max(120, size.w - pad * 2);
  const availH = Math.max(90, size.h - pad * 2);
  const cropDisplayAspect = (crop.w * media.width) / (crop.h * media.height);
  const activeAspect = showCropped && !cropMode ? cropDisplayAspect : mediaAspect;
  let stageW = availW;
  let stageH = stageW / activeAspect;
  if (stageH > availH) {
    stageH = availH;
    stageW = stageH * activeAspect;
  }
  const stageLeft = pad + (availW - stageW) / 2;
  const stageTop = pad + (availH - stageH) / 2;

  const startDrag = (e: React.PointerEvent, mode: string) => {
    e.preventDefault();
    e.stopPropagation();
    const rect: Rect = { ...crop };
    const startX = e.clientX;
    const startY = e.clientY;
    const ratio = aspect === 'source' ? null : ASPECT_RATIOS[aspect];
    setDragging(true);

    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / stageW;
      const dy = (ev.clientY - startY) / stageH;
      let { x, y, w, h } = rect;
      if (mode === 'move') {
        x = clamp(rect.x + dx, 0, 1 - rect.w);
        y = clamp(rect.y + dy, 0, 1 - rect.h);
      } else {
        if (mode.includes('w')) {
          const nx = clamp(rect.x + dx, 0, rect.x + rect.w - 0.06);
          w = rect.w + (rect.x - nx);
          x = nx;
        }
        if (mode.includes('e')) w = clamp(rect.w + dx, 0.06, 1 - rect.x);
        if (mode.includes('n')) {
          const ny = clamp(rect.y + dy, 0, rect.y + rect.h - 0.06);
          h = rect.h + (rect.y - ny);
          y = ny;
        }
        if (mode.includes('s')) h = clamp(rect.h + dy, 0.06, 1 - rect.y);

        if (ratio && mode.length === 2) {
          h = (w * mediaAspect) / ratio;
          if (h > 1) {
            h = 1;
            w = (h * ratio) / mediaAspect;
          }
          if (mode.includes('n')) y = rect.y + rect.h - h;
          if (mode.includes('w')) x = rect.x + rect.w - w;
          x = clamp(x, 0, 1 - w);
          y = clamp(y, 0, 1 - h);
        }
      }
      setCrop({ x, y, w, h });
    };

    const up = () => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const cropStyle: React.CSSProperties = {
    left: stageLeft + crop.x * stageW,
    top: stageTop + crop.y * stageH,
    width: crop.w * stageW,
    height: crop.h * stageH,
  };

  const out = outputSize(crop, media, null);
  const aspectLabel = aspect === 'source' ? 'Original' : aspect;

  return (
    <section className="pane pane-preview">
      <div className="preview-body">
        <div className="stage-wrap" ref={wrapRef}>
          <div
            className={`stage ${showCropped && !cropMode ? 'cropped' : ''}`}
            style={{
              left: stageLeft,
              top: stageTop,
              width: stageW,
              height: stageH,
              position: 'absolute',
            }}
          >
            <video
              ref={videoRef}
              src={media.src}
              poster={media.poster}
              preload="auto"
              playsInline
              style={
                showCropped && !cropMode
                  ? {
                      width: `${100 / crop.w}%`,
                      height: `${100 / crop.h}%`,
                      left: `${(-crop.x / crop.w) * 100}%`,
                      top: `${(-crop.y / crop.h) * 100}%`,
                      objectFit: 'fill' as const,
                    }
                  : undefined
              }
            />
          </div>

          {cropMode ? (
            <div
              className={`crop-box ${dragging ? 'dragging' : ''}`}
              style={cropStyle}
              onPointerDown={(e) => startDrag(e, 'move')}
            >
              {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => (
                <span
                  key={h}
                  className="crop-handle"
                  data-h={h}
                  onPointerDown={(e) => startDrag(e, h)}
                />
              ))}
            </div>
          ) : null}

          <div className="preview-toolbar">
            <button
              className={`tool ${cropMode ? 'on' : ''}`}
              onClick={() => (cropMode ? setPanel('crop') : enterCrop())}
            >
              <Crop size={14} strokeWidth={1.9} />
              Crop
            </button>
            <div className="popover-wrap">
              <button
                className="tool"
                onClick={() => {
                  if (!cropMode) enterCrop();
                  setMenu(!menu);
                }}
              >
                <Aperture size={13} strokeWidth={2} />
                {aspectLabel}
                <ChevronDown size={12} strokeWidth={2} />
              </button>
              <Popover open={menu} onClose={() => setMenu(false)} width={210}>
                <div className="menu-label">Aspect ratio</div>
                {ASPECT_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    className="menu-item"
                    onClick={() => {
                      setAspect(o.key);
                      setMenu(false);
                    }}
                  >
                    <span
                      className="aspect-shape"
                      style={{ width: o.w, height: o.h, background: 'var(--violet)' }}
                    />
                    {o.label}
                    {aspect === o.key ? <span className="kbd">on</span> : null}
                  </button>
                ))}
              </Popover>
            </div>

            {cropMode ? (
              <>
                <span className="tool-divider" />
                <button className="tool confirm" onClick={confirmCrop} title="Apply crop (Enter)">
                  <Check size={14} strokeWidth={2.4} />
                  Apply crop
                </button>
                <button className="tool icon-only" onClick={cancelCrop} title="Cancel crop (Esc)">
                  <X size={14} strokeWidth={2} />
                </button>
              </>
            ) : (
              <>
                <span className="tool-divider" />
                <span className={`tool static ${showCropped ? '' : 'muted'}`}>
                  {showCropped ? `Cropped ${out.width}×${out.height}` : 'Full frame'}
                </span>
              </>
            )}
          </div>

          <div className="stage-badge">
            {out.width}×{out.height}
            <span style={{ opacity: 0.5 }}>·</span>
            {program.duration < 0.05 ? 'empty programme' : `${program.duration.toFixed(1)}s`}
          </div>
        </div>

        {panel === 'crop' ? (
          <aside className="side-panel">
            <div className="side-panel-head">
              <span className="side-panel-title">Crop</span>
              <button className="icon-btn" onClick={() => setPanel('none')} aria-label="Close crop">
                <X size={14} strokeWidth={2} />
              </button>
            </div>
            <div className="side-panel-body">
              {cropMode ? (
                <p className="panel-hint">
                  Drag the violet frame or its eight handles, then press the check to apply the
                  crop. Enter applies it, Esc drops it.
                </p>
              ) : (
                <p className="panel-hint">
                  {showCropped
                    ? 'This crop is applied to the preview and to the exported file.'
                    : 'The full frame is shown. Start a crop to frame a section.'}
                </p>
              )}

              <div>
                <div className="field-label" style={{ marginBottom: 7 }}>
                  Aspect ratio
                </div>
                <div className="aspect-grid">
                  {ASPECT_OPTIONS.map((o) => (
                    <button
                      key={o.key}
                      className={`aspect-btn ${aspect === o.key ? 'on' : ''}`}
                      onClick={() => {
                        if (!cropMode) enterCrop();
                        setAspect(o.key);
                      }}
                    >
                      <span className="aspect-shape" style={{ width: o.w, height: o.h }} />
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="field-label" style={{ marginBottom: 7 }}>
                  Frame (% of source)
                </div>
                <div className="field-row">
                  {(
                    [
                      ['X', 'x'],
                      ['Y', 'y'],
                      ['W', 'w'],
                      ['H', 'h'],
                    ] as const
                  ).map(([label, key]) => (
                    <label className="num-field" key={key}>
                      <span style={{ width: 10 }}>{label}</span>
                      <input
                        type="number"
                        value={Math.round(crop[key] * 100)}
                        min={0}
                        max={100}
                        onChange={(e) =>
                          setCrop({ ...crop, [key]: clamp(Number(e.target.value) / 100, 0, 1) })
                        }
                      />
                      <span>%</span>
                    </label>
                  ))}
                </div>
              </div>

              <div
                className="ghost-btn"
                style={{ pointerEvents: 'none', justifyContent: 'space-between', padding: '0 10px' }}
              >
                <span style={{ color: 'var(--ink-3)' }}>Output</span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {out.width} × {out.height}
                </span>
              </div>

              {cropMode ? (
                <div className="panel-actions">
                  <button className="btn secondary" onClick={cancelCrop}>
                    Cancel
                  </button>
                  <button className="btn primary" onClick={confirmCrop}>
                    <Check size={14} strokeWidth={2.4} />
                    Apply crop
                  </button>
                </div>
              ) : (
                <button className="ghost-btn" onClick={enterCrop}>
                  <Crop size={13} strokeWidth={1.9} />
                  {showCropped ? 'Edit crop' : 'Start crop'}
                </button>
              )}

              <button
                className="ghost-btn"
                onClick={() => {
                  resetCrop();
                  showToast('Crop reset to the full frame');
                }}
              >
                Reset crop
              </button>
            </div>
          </aside>
        ) : null}
      </div>
    </section>
  );
}
