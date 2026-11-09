import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';

export function useSize(ref: RefObject<HTMLElement>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export function Popover({
  open,
  onClose,
  children,
  align = 'left',
  vertical = 'down',
  width,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: 'left' | 'right';
  vertical?: 'down' | 'up';
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      ref={ref}
      className={`popover ${align === 'right' ? 'right' : ''} ${vertical === 'up' ? 'up' : ''}`}
      style={width ? { minWidth: width } : undefined}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  shortcut,
  onClick,
  danger,
  checked,
  disabled,
}: {
  icon?: ReactNode;
  children: ReactNode;
  shortcut?: string;
  onClick?: () => void;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`menu-item ${danger ? 'danger' : ''}`}
      onClick={onClick}
      disabled={disabled}
      style={disabled ? { opacity: 0.45, cursor: 'default' } : undefined}
    >
      {icon}
      <span>{children}</span>
      {shortcut ? <span className="kbd">{shortcut}</span> : null}
      {checked ? (
        <svg className="check" width="13" height="13" viewBox="0 0 24 24" fill="none">
          <path
            d="M20 6L9 17l-5-5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className="kbd">{children}</span>;
}

export function Switch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button type="button" className="switch-row" onClick={() => onChange(!on)}>
      <span>{label}</span>
      <span className={`switch ${on ? 'on' : ''}`} />
    </button>
  );
}
