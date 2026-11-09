import { useEffect, useRef, useState } from 'react';
import { FileVideo, Loader2, Upload, X } from 'lucide-react';
import { useEditor } from '../state/store';
import { importVideo } from '../lib/importVideo';
import type { ImportProgress } from '../lib/importVideo';

export function UploadDialog() {
  const open = useEditor((s) => s.uploadOpen);
  const close = useEditor((s) => s.closeUpload);
  const loadDoc = useEditor((s) => s.loadDoc);
  const showToast = useEditor((s) => s.showToast);

  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (!open) {
      setBusy(false);
      setProgress(null);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, close]);

  const run = async (file: File) => {
    setBusy(true);
    setError(null);
    setProgress({ stage: 'reading', label: 'Reading the video', ratio: null });
    try {
      const doc = await importVideo(file, setProgress);
      loadDoc(doc);
      showToast(`Loaded ${doc.title} — ${doc.words.length} words transcribed`);
    } catch (err) {
      setError((err as Error).message || 'The video could not be imported.');
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const pct = progress?.ratio != null ? Math.round(progress.ratio * 100) : null;

  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div className="dialog" style={{ width: 520 }}>
        <div className="dialog-head">
          <div>
            <div className="dialog-title">Import a recording</div>
            <div className="dialog-sub">
              Drop an MP4 and Vellum transcribes it into an editable script.
            </div>
          </div>
          <button className="icon-btn" onClick={close} disabled={busy} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="dialog-body">
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm"
            className="file-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(file);
            }}
          />

          <button
            className={`dropzone ${hover ? 'over' : ''}`}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            onDragOver={(e) => {
              e.preventDefault();
              setHover(true);
            }}
            onDragLeave={() => setHover(false)}
            onDrop={(e) => {
              e.preventDefault();
              setHover(false);
              const file = e.dataTransfer.files?.[0];
              if (file && !busy) void run(file);
            }}
          >
            <span className="dropzone-icon">
              {busy ? <Loader2 size={20} className="spin" /> : <FileVideo size={20} strokeWidth={1.8} />}
            </span>
            <span className="dropzone-title">
              {busy ? progress?.label ?? 'Working…' : 'Choose an MP4 or drop it here'}
            </span>
            <span className="dropzone-sub">
              {busy
                ? 'Keep this tab open — the video never leaves your machine.'
                : 'MP4, MOV or WebM up to 90 minutes. Nothing is uploaded.'}
            </span>
          </button>

          {busy ? (
            <div>
              <div className="progress">
                <div style={{ width: `${pct ?? 12}%` }} />
              </div>
              <div className="progress-meta">
                <span>{progress?.label}</span>
                <span>{pct != null ? `${pct}%` : '…'}</span>
              </div>
              {progress?.detail ? <div className="progress-detail">{progress.detail}</div> : null}
              {progress?.stage === 'model' ? (
                <p className="dialog-note">
                  First import downloads the Whisper speech model (about 45 MB); later imports reuse
                  the cached copy.
                </p>
              ) : null}
            </div>
          ) : null}

          {error ? <div className="dialog-error">{error}</div> : null}

          {!busy ? (
            <p className="dialog-note">
              Transcription runs on-device with Whisper, word by word, so the highlighted word
              follows the voice after every cut. Expect roughly a minute of processing per minute of
              recording — an hour-long call takes a while, so leave the tab open.
            </p>
          ) : null}
        </div>

        <div className="dialog-foot">
          <span className="foot-hint">Replaces the current recording — your edits are not kept.</span>
          <div className="foot-actions">
            <button className="btn secondary" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button className="btn primary" onClick={() => inputRef.current?.click()} disabled={busy}>
              <Upload size={14} strokeWidth={2.2} />
              {busy ? 'Importing…' : 'Choose file'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
