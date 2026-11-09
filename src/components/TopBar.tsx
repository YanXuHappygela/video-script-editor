import { useState } from 'react';
import {
  ChevronDown,
  Command,
  Download,
  Upload,
  Home,
  Lock,
  Sparkles,
  MessageCircle,
  Redo2,
  Undo2,
  Menu as MenuIcon,
  Columns3,
  Check,
  Keyboard,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import { useEditor } from '../state/store';
import { MenuItem, Popover } from './ui';

export function TopBar() {
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const past = useEditor((s) => s.past.length);
  const future = useEditor((s) => s.future.length);
  const title = useEditor((s) => s.title);
  const showRemoved = useEditor((s) => s.showRemoved);
  const setShowRemoved = useEditor((s) => s.setShowRemoved);
  const showToast = useEditor((s) => s.showToast);
  const setPanel = useEditor((s) => s.setPanel);
  const setZoom = useEditor((s) => s.setZoom);
  const resetCrop = useEditor((s) => s.resetCrop);
  const reset = useEditor((s) => s.reset);
  const openExport = useEditor((s) => s.openExport);
  const openUpload = useEditor((s) => s.openUpload);
  const duration = useEditor((s) => s.program.duration);

  const [menu, setMenu] = useState<'main' | 'view' | 'title' | null>(null);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-mark">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M15 4v16" stroke="#6c4bf4" strokeWidth="2.4" strokeLinecap="round" />
              <path
                d="M9.5 7.5L5.5 12l4 4.5M16.5 7.5L20.5 12l-4 4.5"
                stroke="#f7f5f1"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="brand-word">vellum</span>
        </div>

        <div className="popover-wrap">
          <button
            className="icon-btn"
            title="Project menu"
            onClick={() => setMenu(menu === 'main' ? null : 'main')}
          >
            <MenuIcon size={17} strokeWidth={1.8} />
          </button>
          <Popover open={menu === 'main'} onClose={() => setMenu(null)} width={236}>
            <div className="menu-label">Project</div>
            <MenuItem icon={<RotateCcw size={14} />} onClick={() => { reset(); setMenu(null); }}>
              Reset to original recording
            </MenuItem>
            <MenuItem icon={<Keyboard size={14} />} onClick={() => { setPanel('shortcuts'); setMenu(null); }}>
              Keyboard shortcuts
            </MenuItem>
            <div className="menu-sep" />
            <MenuItem
              icon={<Home size={14} />}
              onClick={() => { showToast('Projects dashboard is not part of this build'); setMenu(null); }}
            >
              All projects
            </MenuItem>
          </Popover>
        </div>

        <div className="popover-wrap">
          <button
            className="chip-btn"
            onClick={() => setMenu(menu === 'view' ? null : 'view')}
          >
            <Columns3 size={15} strokeWidth={1.8} />
            View
            <ChevronDown size={13} strokeWidth={2} />
          </button>
          <Popover open={menu === 'view'} onClose={() => setMenu(null)} width={252}>
            <div className="menu-label">Workspace</div>
            <MenuItem
              checked={showRemoved}
              onClick={() => setShowRemoved(!showRemoved)}
              icon={<Check size={13} style={{ opacity: 0 }} />}
            >
              Show removed words
            </MenuItem>
            <MenuItem onClick={() => { setZoom(Math.max(16, Math.min(220, 640 / Math.max(1, duration)))); setMenu(null); }}>
              Zoom timeline to fit
            </MenuItem>
            <div className="menu-sep" />
            <MenuItem icon={<RotateCcw size={14} />} onClick={() => { resetCrop(); setMenu(null); showToast('Crop and effects reset'); }}>
              Reset crop &amp; effects
            </MenuItem>
          </Popover>
        </div>

        <button className="icon-btn" onClick={undo} disabled={!past} title="Undo (⌘Z)">
          <Undo2 size={16} strokeWidth={1.9} />
        </button>
        <button className="icon-btn" onClick={redo} disabled={!future} title="Redo (⇧⌘Z)">
          <Redo2 size={16} strokeWidth={1.9} />
        </button>
      </div>

      <div className="topbar-center">
        <Lock size={12} strokeWidth={2} color="#a8a29a" />
        <div className="popover-wrap">
          <button className="crumb" onClick={() => setMenu(menu === 'title' ? null : 'title')}>
            <span className="who">Personal</span>
            <span className="slash">/</span>
            <span className="doc-name">{title}</span>
            <ChevronDown size={13} strokeWidth={2} color="#a8a29a" />
          </button>
          <Popover open={menu === 'title'} onClose={() => setMenu(null)} width={248}>
            <div className="menu-label">Recording</div>
            <MenuItem icon={<Pencil size={14} />} onClick={() => { setMenu(null); showToast('Click the title inside the document to rename'); }}>
              Rename recording
            </MenuItem>
            <MenuItem icon={<Download size={14} />} onClick={() => { setMenu(null); openExport(); }}>
              Export video
            </MenuItem>
            <div className="menu-sep" />
            <MenuItem onClick={() => { setMenu(null); reset(); }}>
              Discard my edits
            </MenuItem>
          </Popover>
        </div>
      </div>

      <div className="topbar-right">
        <button className="icon-btn" title="Magic edit" onClick={() => showToast('Magic edit is not part of this build')}>
          <Sparkles size={16} strokeWidth={1.8} />
        </button>
        <div className="avatars">
          <span className="avatar owner">A</span>
          <span className="avatar ghost" title="Invite collaborators">
            +
          </span>
        </div>
        <button className="icon-btn" title="Comments" onClick={() => showToast('Comments are not part of this build')}>
          <MessageCircle size={16} strokeWidth={1.8} />
        </button>
        <button className="btn-upload" onClick={openUpload} title="Import an MP4 to edit">
          <Upload size={14} strokeWidth={2.1} />
          Upload
        </button>
        <button className="btn-export" onClick={openExport}>
          <Download size={14} strokeWidth={2} />
          Export
        </button>
        <span className="icon-btn" style={{ width: 18, color: 'var(--ink-4)' }} title="⌘E to export">
          <Command size={13} strokeWidth={1.8} />
        </span>
      </div>
    </header>
  );
}
