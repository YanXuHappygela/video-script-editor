import { X } from 'lucide-react';
import { useEditor } from '../state/store';

const ROWS: [string, string][] = [
  ['Play / pause', 'Space'],
  ['Cut selected words', '⌫ / Delete'],
  ['Delete selected segment', 'Delete'],
  ['Move the text caret', '← / →'],
  ['Extend the selection', '⇧← / ⇧→'],
  ['Select all words', '⌘A'],
  ['Split segment at playhead', 'S'],
  ['Nudge the playhead 5 s', '⌥← / ⌥→'],
  ['Go to start / end', 'Home / End'],
  ['Apply a crop', 'Enter'],
  ['Cancel a crop', 'Esc'],
  ['Undo / redo', '⌘Z / ⇧⌘Z'],
  ['Export video', '⌘E'],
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
