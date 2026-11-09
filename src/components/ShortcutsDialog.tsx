import { X } from 'lucide-react';
import { useEditor } from '../state/store';

const ROWS: [string, string][] = [
  ['Play / pause', 'Space'],
  ['Delete selected words', '⌫ / Delete'],
  ['Undo', '⌘Z'],
  ['Redo', '⇧⌘Z'],
  ['Select all words', '⌘A'],
  ['Split scene at playhead', 'S'],
  ['Step back / forward', '← / →'],
  ['Jump 5 seconds', '⇧← / ⇧→'],
  ['Go to start / end', 'Home / End'],
  ['Export video', '⌘E'],
  ['Dismiss selection or panels', 'Esc'],
];

export function ShortcutsDialog() {
  const setPanel = useEditor((s) => s.setPanel);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setPanel('none')}>
      <div className="dialog" style={{ width: 440 }}>
        <div className="dialog-head">
          <div>
            <div className="dialog-title">Keyboard</div>
            <div className="dialog-sub">Everything an edit needs is one keystroke away.</div>
          </div>
          <button className="icon-btn" onClick={() => setPanel('none')} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="dialog-body" style={{ paddingBottom: 20 }}>
          <div className="shortcut-grid">
            {ROWS.map(([label, key]) => (
              <span key={label} style={{ display: 'contents' }}>
                <span>{label}</span>
                <span className="kbd">{key}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
