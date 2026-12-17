import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Film, Loader2, X } from 'lucide-react';
import { useEditor } from '../state/store';
import { runExport, outputSize } from '../lib/exporter';
import type { ExportFormat, ExportQuality } from '../lib/exporter';
import { formatTime } from '../lib/timeline';

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'videoscripteditor-export';

type Status = 'idle' | 'running' | 'done' | 'error';

const QUALITY_HINT: Record<ExportQuality, string> = {
  fast: 'ultrafast · crf 28 — about twice as fast, larger file',
  balanced: 'superfast · crf 26 — default, fastest for a given file size',
  high: 'veryfast · crf 20 — the old default, smallest file, slowest',
};

export function ExportDialog() {
  const doc = useEditor((s) => s.doc);
  const open = useEditor((s) => s.exportOpen);
  const close = useEditor((s) => s.closeExport);
  const program = useEditor((s) => s.program);
  const crop = useEditor((s) => s.crop);
  const effects = useEditor((s) => s.effects);
  const deleted = useEditor((s) => s.deleted);
  const title = useEditor((s) => s.title);
  const showToast = useEditor((s) => s.showToast);

  const [filename, setFilename] = useState(slug(title));
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [height, setHeight] = useState<number | null>(null);
  const [quality, setQuality] = useState<ExportQuality>('balanced');
  const [status, setStatus] = useState<Status>('idle');
  const [ratio, setRatio] = useState(0);
  const [message, setMessage] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [result, setResult] = useState<{ url: string; ext: string; method: string; bytes: number } | null>(
    null,
  );
  const [error, setError] = useState('');
  const cancelled = useRef({ value: false });
  const autoDownloaded = useRef(false);
  const runId = useRef(0);
  const [cancelling, setCancelling] = useState(false);

  const size = useMemo(() => outputSize(crop, doc.media, height), [crop, height]);
  const cutCount = Object.keys(deleted).length;

  useEffect(() => {
    if (!open) return;
    setStatus('idle');
    setRatio(0);
    setMessage('');
    setLog([]);
    setError('');
    setResult(null);
    autoDownloaded.current = false;
    runId.current += 1;
    cancelled.current = { value: false };
    setCancelling(false);
    setFilename(slug(title));
  }, [open, title]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && status !== 'running') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, status]);

  useEffect(
    () => () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  if (!open) return null;

  const download = (url: string, ext: string, name: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name || 'videoscripteditor-export'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const start = async () => {
    if (status === 'running') return;
    if (!program.segments.length) {
      showToast('There is nothing left to export');
      return;
    }
    const id = runId.current + 1;
    runId.current = id;
    cancelled.current = { value: false };
    setCancelling(false);
    setStatus('running');
    setRatio(0);
    setError('');
    setLog([]);
    setResult(null);
    try {
      const out = await runExport({
        program,
        crop,
        effects,
        media: doc.media,
        format,
        quality,
        height,
        cancelled: cancelled.current,
        onProgress: (r, msg) => {
          setRatio(r);
          setMessage(msg);
        },
        onLog: (line) => setLog((l) => [...l.slice(-120), line]),
      });
      if (id !== runId.current) return;
      const url = URL.createObjectURL(out.blob);
      setResult({ url, ext: out.extension, method: out.method, bytes: out.blob.size });
      setStatus('done');
      setRatio(1);
      if (!autoDownloaded.current) {
        autoDownloaded.current = true;
        download(url, out.extension, filename);
      }
    } catch (err) {
      if (id !== runId.current) return;
      const msg = (err as Error).message || 'export failed';
      setCancelling(false);
      if (msg === 'cancelled' || cancelled.current.value) {
        setStatus('idle');
        setMessage('cancelled');
        setRatio(0);
      } else {
        setError(msg);
        setStatus('error');
      }
    }
  };

  const cancelRun = () => {
    cancelled.current.value = true;
    setCancelling(true);
    setMessage('cancelling…');
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && status !== 'running' && close()}>
      <div className="dialog" role="dialog" aria-label="Export recording">
        <div className="dialog-head">
          <div>
            <div className="dialog-title">Export recording</div>
            <div className="dialog-sub">
              Only what survives the transcript is rendered — cuts, crop and colour are baked in.
            </div>
          </div>
          <button className="icon-btn" onClick={close} disabled={status === 'running'} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <div className="field">
            <span className="field-label">File name</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="text-input"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                style={{ flex: 1 }}
              />
              <span
                className="text-input"
                style={{ display: 'grid', placeItems: 'center', width: 70, color: 'var(--ink-3)' }}
              >
                .{format}
              </span>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Format</span>
            <div className="seg">
              <button
                className={format === 'mp4' ? 'on' : ''}
                onClick={() => setFormat('mp4')}
                disabled={status === 'running'}
              >
                MP4 · H.264
              </button>
              <button
                className={format === 'webm' ? 'on' : ''}
                onClick={() => setFormat('webm')}
                disabled={status === 'running'}
              >
                WebM · VP9
              </button>
            </div>
          </div>

          <div className="field">
            <span className="field-label">Resolution</span>
            <div className="seg">
              <button
                className={height === null ? 'on' : ''}
                onClick={() => setHeight(null)}
                disabled={status === 'running'}
              >
                Match crop
              </button>
              {[1080, 720, 480].map((h) => (
                <button
                  key={h}
                  className={height === h ? 'on' : ''}
                  onClick={() => setHeight(h)}
                  disabled={status === 'running'}
                >
                  {h}p
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Encoder</span>
            <div className="seg">
              {(
                [
                  ['fast', 'Fast'],
                  ['balanced', 'Balanced'],
                  ['high', 'High quality'],
                ] as [ExportQuality, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  className={quality === value ? 'on' : ''}
                  onClick={() => setQuality(value)}
                  disabled={status === 'running' || format === 'webm'}
                  title={QUALITY_HINT[value]}
                >
                  {label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
              {format === 'webm' ? 'WebM capture ignores the encoder setting' : QUALITY_HINT[quality]}
            </span>
          </div>

          <dl className="summary">
            <div>
              <dt>Runtime</dt>
              <dd>{formatTime(program.duration, true)}</dd>
            </div>
            <div>
              <dt>Output</dt>
              <dd>
                {size.width} × {size.height}
              </dd>
            </div>
            <div>
              <dt>Scenes</dt>
              <dd>
                {program.scenes.filter((s) => s.kept.length).length} of {program.scenes.length}
              </dd>
            </div>
            <div>
              <dt>Words cut</dt>
              <dd>{cutCount}</dd>
            </div>
            <div>
              <dt>Segments</dt>
              <dd>{program.segments.length}</dd>
            </div>
            <div>
              <dt>Colour</dt>
              <dd>
                {effects.brightness || effects.contrast || effects.saturation || effects.grayscale
                  ? 'adjusted'
                  : 'original'}
              </dd>
            </div>
          </dl>

          {status === 'running' ? (
            <div className="field">
              <div className="progress">
                <div style={{ width: `${Math.round(ratio * 100)}%` }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--ink-3)' }}>
                <span style={{ textTransform: 'capitalize' }}>{message || 'preparing'}</span>
                <span>{Math.round(ratio * 100)}%</span>
              </div>
              <button
                className="text-btn"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => setShowLog(!showLog)}
              >
                {showLog ? 'Hide' : 'Show'} encoder log
              </button>
              {showLog ? (
                <div className="log">{log.slice(-14).join('\n') || 'waiting for encoder…'}</div>
              ) : null}
            </div>
          ) : null}

          {status === 'done' && result ? (
            <div className="field">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  color: 'var(--ink-2)',
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 99,
                    background: 'var(--violet-50)',
                    color: 'var(--violet-700)',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <Check size={13} strokeWidth={2.6} />
                </span>
                {(result.bytes / 1048576).toFixed(1)} MB rendered with {result.method}
              </div>
              <div className="log" style={{ maxHeight: 52 }}>
                {log.slice(-3).join('\n')}
              </div>
            </div>
          ) : null}

          {status === 'error' ? (
            <div
              style={{
                border: '1px solid #f0d3cd',
                background: '#fdf4f2',
                color: '#8f2f21',
                borderRadius: 9,
                padding: '10px 12px',
                fontSize: 12,
                lineHeight: 1.5,
              }}
            >
              {error}
              <div style={{ marginTop: 6, color: 'var(--ink-3)' }}>
                Try WebM, which uses real-time capture and needs no encoder download.
              </div>
            </div>
          ) : null}
        </div>

        <div className="dialog-foot">
          <Film size={14} color="var(--ink-4)" />
          <span style={{ fontSize: 11.5, color: 'var(--ink-4)' }}>
            {format === 'mp4' ? 'ffmpeg.wasm runs locally in your browser' : 'real-time capture, ~1× runtime'}
          </span>
          <span className="grow" />
          {status === 'running' ? (
            <button className="btn secondary" onClick={cancelRun} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel'}
            </button>
          ) : (
            <button className="btn secondary" onClick={close}>
              Close
            </button>
          )}
          {status === 'done' && result ? (
            <button
              className="btn primary"
              onClick={() => download(result.url, result.ext, filename)}
            >
              <Download size={14} /> Download
            </button>
          ) : (
            <button className="btn primary" onClick={start} disabled={status === 'running' || cancelling}>
              {status === 'running' ? (
                <>
                  <Loader2 size={14} className="spin" /> Exporting
                </>
              ) : (
                <>
                  <Download size={14} /> Export video
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
