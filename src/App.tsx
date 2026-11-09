import { useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { Transcript } from './components/Transcript';
import { Preview } from './components/Preview';
import { SceneRail } from './components/SceneRail';
import { Timeline } from './components/Timeline';
import { ExportDialog } from './components/ExportDialog';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { project, useEditor } from './state/store';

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
        s.selectRange(0, project.words.length - 1);
        return;
      }
      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        s.openExport();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        if (!s.selection) return;
        e.preventDefault();
        s.removeSelection();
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
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        s.seek(s.playhead - (e.shiftKey ? 5 : 1));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        s.seek(s.playhead + (e.shiftKey ? 5 : 1));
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
      {panel === 'shortcuts' ? <ShortcutsDialog /> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
