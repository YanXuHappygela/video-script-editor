import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { Transcript } from './components/Transcript';
import { Preview } from './components/Preview';
import { SceneRail } from './components/SceneRail';
import { Timeline } from './components/Timeline';
import { ExportDialog } from './components/ExportDialog';
import { UploadDialog } from './components/UploadDialog';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { useEditor } from './state/store';

function useKeyboard() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const s = useEditor.getState();
      if (s.exportOpen) return;
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        s.selectRange(0, s.doc.words.length - 1);
        return;
      }
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        s.openExport();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (s.selection) {
          e.preventDefault();
          s.removeSelection();
          return;
        }
        if (s.sceneSel) {
          e.preventDefault();
          s.deleteSelectedScene();
        }
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        s.togglePlay();
        return;
      }
      if (e.key.toLowerCase() === 's' && !mod) {
        e.preventDefault();
        s.splitAtPlayhead();
        return;
      }
      // arrows walk the text caret, exactly like editing a document;
      // Alt+arrow nudges the playhead instead
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        if (e.altKey) s.seek(s.playhead + dir * 5);
        else s.moveCaret(dir, e.shiftKey);
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        s.seek(0);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        s.seek(s.program.duration);
        return;
      }
      if (e.key === 'Escape') {
        if (s.cropMode) {
          e.preventDefault();
          s.cancelCrop();
          return;
        }
        s.clearSelection();
        if (s.panel !== 'none') s.setPanel('none');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}

export default function App() {
  useKeyboard();
  const toast = useEditor((s) => s.toast);
  const panel = useEditor((s) => s.panel);

  return (
    <div className="app">
      <TopBar />
      <main className="workspace">
        <Transcript />
        <Preview />
        <SceneRail />
      </main>
      <Timeline />
      <ExportDialog />
      <UploadDialog />
      {panel === 'shortcuts' ? <ShortcutsDialog /> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
