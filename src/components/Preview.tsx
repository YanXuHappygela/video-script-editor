import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  ChevronDown,
  Crop,
  Expand,
  Frame,
  Sparkles,
  SlidersHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import { project, useEditor } from '../state/store';
import { segmentAt } from '../lib/timeline';
import type { AspectKey, Effects, Rect } from '../lib/types';
import { ASPECT_RATIOS, DEFAULT_EFFECTS } from '../lib/types';
import { Popover, Switch, useSize } from './ui';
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

function Panel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <aside className="side-panel">
      <div className="side-panel-head">
        <span className="side-panel-title">{title}</span>
        <button className="icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
          <X size={14} strokeWidth={2} />
        </button>
      </div>
      <div className="side-panel-body">{children}</div>
    </aside>
  );
}

export function Preview() {
  const program = useEditor((s) => s.program);
  const playing = useEditor((s) => s.playing);
  const rate = useEditor((s) => s.rate);
  const volume = useEditor((s) => s.volume);
  const seekToken = useEditor((s) => s.seekToken);
  const crop = useEditor((s) => s.crop);
  const aspect = useEditor((s) => s.aspect);
  const effects = useEditor((s) => s.effects);
  const cropMode = useEditor((s) => s.cropMode);
  const showCropped = useEditor((s) => s.showCropped);
  const panel = useEditor((s) => s.panel);

  const setCrop = useEditor((s) => s.setCrop);
  const setAspect = useEditor((s) => s.setAspect);
  const setShowCropped = useEditor((s) => s.setShowCropped);
  const toggleCropMode = useEditor((s) => s.toggleCropMode);
  const setPanel = useEditor((s) => s.setPanel);
  const setEffects = useEditor((s) => s.setEffects);
  const resetCrop = useEditor((s) => s.resetCrop);
  const pause = useEditor((s) => s.pause);
  const showToast = useEditor((s) => s.showToast);

  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const size = useSize(wrapRef);
  const seeking = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<'aspect' | 'zoom' | null>(null);

  const media = project.media;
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
    const target = clamp(seg.start + (st.playhead - seg.compStart), seg.start, Math.max(seg.start, seg.end - 0.008));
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

  const filter = useMemo(
    () =>
      `brightness(${(1 + effects.brightness / 100).toFixed(3)}) contrast(${(
        1 + effects.contrast / 100
      ).toFixed(3)}) saturate(${(1 + effects.saturation / 100).toFixed(3)}) grayscale(${(
        effects.grayscale / 100
      ).toFixed(3)})`,
    [effects],
  );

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
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const cropStyle: React.CSSProperties = {
    left: stageLeft + crop.x * stageW,
    top: stageTop + crop.y * stageH,
    width: crop.w * stageW,
    height: crop.h * stageH,
  };

  const out = outputSize(crop, media, null);
  const outW = out.width;
  const outH = out.height;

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
              style={{
                filter,
                ...(showCropped && !cropMode
                  ? {
                      width: `${100 / crop.w}%`,
                      height: `${100 / crop.h}%`,
                      left: `${(-crop.x / crop.w) * 100}%`,
                      top: `${(-crop.y / crop.h) * 100}%`,
                      objectFit: 'fill' as const,
                    }
                  : {}),
              }}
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
              className={`tool ${panel === 'transform' ? 'on' : ''}`}
              onClick={() => setPanel('transform')}
            >
              <SlidersHorizontal size={13} strokeWidth={2} />
              Transform
            </button>
            <button
              className={`tool icon-only ${cropMode ? 'on' : ''}`}
              title="Crop frame"
              onClick={() => toggleCropMode()}
            >
              <Crop size={14} strokeWidth={1.9} />
            </button>
            <span className="tool-divider" />
            <div className="popover-wrap">
              <button className="tool" onClick={() => setMenu(menu === 'zoom' ? null : 'zoom')}>
                Fit
                <ChevronDown size={12} strokeWidth={2} />
              </button>
              <Popover open={menu === 'zoom'} onClose={() => setMenu(null)} width={190}>
                <div className="menu-label">Preview</div>
                {['Fit', '50%', '100%', '200%'].map((z) => (
                  <button
                    key={z}
                    className="menu-item"
                    onClick={() => {
                      setMenu(null);
                      if (z !== 'Fit') showToast(`Preview zoom ${z} is fixed to fit in this build`);
                    }}
                  >
                    {z} {z === 'Fit' ? <span className="kbd">auto</span> : null}
                  </button>
                ))}
              </Popover>
            </div>
            <div className="popover-wrap">
              <button
                className={`tool ${cropMode ? 'on' : ''}`}
                onClick={() => {
                  toggleCropMode(true);
                  setMenu(menu === 'aspect' ? null : 'aspect');
                }}
              >
                <Aperture size={13} strokeWidth={2} />
                {aspect === 'source' ? 'Original' : aspect}
              </button>
              <Popover open={menu === 'aspect'} onClose={() => setMenu(null)} width={210}>
                <div className="menu-label">Aspect ratio</div>
                {ASPECT_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    className="menu-item"
                    onClick={() => {
                      setAspect(o.key);
                      setMenu(null);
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
            <span className="tool-divider" />
            <button
              className={`tool ${panel === 'effects' ? 'on' : ''}`}
              onClick={() => setPanel('effects')}
            >
              <Wand2 size={13} strokeWidth={2} />
              Effects
            </button>
            <button
              className="tool"
              onClick={() => showToast('Scene animations are not part of this build')}
            >
              <Sparkles size={13} strokeWidth={2} />
              Animation
            </button>
            <span className="tool-divider" />
            <button
              className="tool icon-only"
              title="Show cropped output"
              onClick={() => setShowCropped(!showCropped)}
            >
              <Frame size={13} strokeWidth={2} />
            </button>
            <button
              className="tool icon-only"
              title="Fullscreen preview"
              onClick={() => wrapRef.current?.requestFullscreen?.().catch(() => undefined)}
            >
              <Expand size={13} strokeWidth={2} />
            </button>
          </div>

          <div className="stage-badge">
            {outW}×{outH}
            <span style={{ opacity: 0.5 }}>·</span>
            {program.duration < 0.05 ? 'empty programme' : `${(program.duration).toFixed(1)}s`}
          </div>
        </div>

        {panel === 'transform' ? (
          <Panel title="Transform" onClose={() => setPanel('none')}>
            <div>
              <div className="field-label" style={{ marginBottom: 7 }}>
                Crop
              </div>
              <div className="aspect-grid">
                {ASPECT_OPTIONS.map((o) => (
                  <button
                    key={o.key}
                    className={`aspect-btn ${aspect === o.key ? 'on' : ''}`}
                    onClick={() => setAspect(o.key)}
                  >
                    <span
                      className="aspect-shape"
                      style={{ width: o.w, height: o.h }}
                    />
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

            <Switch
              on={showCropped}
              onChange={(v) => {
                setShowCropped(v);
                if (v) toggleCropMode(false);
              }}
              label="Show cropped output"
            />
            <Switch on={cropMode} onChange={() => toggleCropMode()} label="Adjust crop frame" />

            <div className="ghost-btn" style={{ pointerEvents: 'none', justifyContent: 'space-between', padding: '0 10px' }}>
              <span style={{ color: 'var(--ink-3)' }}>Output</span>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                {outW} × {outH}
              </span>
            </div>

            <button className="ghost-btn" onClick={resetCrop}>
              Reset crop &amp; effects
            </button>
            <p style={{ fontSize: 11.5, lineHeight: 1.55, color: 'var(--ink-3)', margin: 0 }}>
              Drag the violet frame or its handles. The crop is recorded in the exported file.
            </p>
          </Panel>
        ) : null}

        {panel === 'effects' ? (
          <Panel title="Effects" onClose={() => setPanel('none')}>
            {(
              [
                ['Brightness', 'brightness', -50, 50],
                ['Contrast', 'contrast', -50, 80],
                ['Saturation', 'saturation', -100, 100],
                ['Grayscale', 'grayscale', 0, 100],
              ] as const
            ).map(([label, key, min, max]) => (
              <div className="slider-row" key={key}>
                <div className="slider-head">
                  <span>{label}</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ink-3)' }}>
                    {effects[key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={effects[key]}
                  onChange={(e) => setEffects({ [key]: Number(e.target.value) } as Partial<Effects>)}
                />
              </div>
            ))}
            <button
              className="ghost-btn"
              onClick={() => setEffects({ ...DEFAULT_EFFECTS })}
            >
              Reset effects
            </button>
            <p style={{ fontSize: 11.5, lineHeight: 1.55, color: 'var(--ink-3)', margin: 0 }}>
              Colour is baked into the export with ffmpeg's equaliser, so what you see is what you get.
            </p>
          </Panel>
        ) : null}
      </div>
    </section>
  );
}
