import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fmtNum } from '../lib/date';

// ---------- Stepper ----------

interface StepperProps {
  value: number | null;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  label: string;
  size?: 'md' | 'lg';
  /** Value used when the first ± tap happens on an empty stepper. */
  seed?: number;
  digits?: number;
  /** Lets the user type the number (opens the numeric keypad). */
  typable?: boolean;
  placeholder?: string;
}

export function Stepper({ value, onChange, step, min = 0, max = 99999, unit, label, size = 'md', seed, digits = 1, typable, placeholder = '—' }: StepperProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  const bump = (dir: 1 | -1) => {
    if (value == null) return onChange(clamp(seed ?? min));
    onChange(clamp(value + dir * step));
  };
  const commit = () => {
    const n = parseFloat(draft.replace(',', '.'));
    if (!Number.isNaN(n)) onChange(clamp(n));
    setEditing(false);
  };
  return (
    <div className={`stepper num ${size === 'lg' ? 'stepper-lg' : ''}`} role="group" aria-label={label}>
      <button type="button" aria-label={`Giảm ${label}`} onClick={() => bump(-1)} disabled={value != null && value <= min}>−</button>
      <div className="stepper-val">
        {editing ? (
          <input
            autoFocus inputMode="decimal" aria-label={label} value={draft}
            onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
          />
        ) : typable ? (
          <button type="button" aria-label={`Nhập ${label}`}
            onClick={() => { setDraft(value == null ? '' : String(value)); setEditing(true); }}>
            {value == null ? placeholder : fmtNum(value, digits)}
            {unit && value != null && <span className="meta ml-1">{unit}</span>}
          </button>
        ) : (
          <span aria-live="polite">
            {value == null ? placeholder : fmtNum(value, digits)}
            {unit && value != null && <span className="meta ml-1">{unit}</span>}
          </span>
        )}
      </div>
      <button type="button" aria-label={`Tăng ${label}`} onClick={() => bump(1)} disabled={value != null && value >= max}>+</button>
    </div>
  );
}

// ---------- Ring ----------

export function Ring({ value, goal, size = 132, stroke = 14, children, label }: { value: number; goal: number; size?: number; stroke?: number; children?: ReactNode; label: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(value / goal, 1);
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - p)} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

// ---------- Switch ----------

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="row !min-h-11 !py-1 w-full bg-transparent border-0 text-left cursor-pointer justify-between" onClick={() => onChange(!checked)}>
      <span className="grid">
        <span className="label">{label}</span>
        {hint && <span className="meta">{hint}</span>}
      </span>
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

// ---------- Sheet (native dialog: focus trap, Esc, backdrop) ----------

export function Sheet({ open, onClose, title, children, area }: { open: boolean; onClose: () => void; title: string; children: ReactNode; area?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref} className={`sheet ${area ? `a-${area}` : ''}`} aria-label={title}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      {open && (
        <div className="p-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] grid gap-4 overflow-y-auto max-h-[90dvh]">
          <div className="flex items-center justify-between gap-3">
            <h2>{title}</h2>
            <button type="button" className="btn btn-plain btn-icon" aria-label="Đóng" onClick={onClose}><Icon name="close" size={20} /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

// ---------- Toast ----------

interface ToastMsg { id: number; text: string; area?: string; undo?: () => void }
const ToastCtx = createContext<(t: Omit<ToastMsg, 'id'>) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((t: Omit<ToastMsg, 'id'>) => {
    window.clearTimeout(timer.current);
    setMsg({ ...t, id: Date.now() });
    timer.current = window.setTimeout(() => setMsg(null), t.undo ? 4500 : 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="contents">
        {msg && (
          <div key={msg.id} className="toast" role="status">
            <span className="min-w-0 py-2">{msg.text}</span>
            {msg.undo ? (
              <button type="button" className="btn btn-text !min-h-9" onClick={() => { msg.undo?.(); setMsg(null); }}>Hoàn tác</button>
            ) : <span className="w-2" />}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Long press (chip edit) ----------

export function useLongPress(onLong: () => void, onTap: () => void, ms = 480) {
  const t = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const start = () => {
    fired.current = false;
    t.current = window.setTimeout(() => { fired.current = true; navigator.vibrate?.(10); onLong(); }, ms);
  };
  const cancel = () => window.clearTimeout(t.current);
  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (!fired.current) onTap(); },
  };
}

// ---------- Icons (inline, stroke) ----------

const PATHS: Record<string, string> = {
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  calendar: 'M7 3v3M17 3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  progress: 'M4 19h16M7 16V11M12 16V7M17 16v-3',
  coach: 'M5 18l-1 3 3.5-1.5A8.5 8.5 0 1 0 5 18zM9 11h.01M12 11h.01M15 11h.01',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  play: 'M8 5.5v13l11-6.5-11-6.5z',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  info: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  send: 'M4 12l16-8-6 16-2.5-6.5z',
  chevron: 'M9 6l6 6-6 6',
  dumbbell: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  walk: 'M13 4a1.5 1.5 0 1 0 0 .01M10 21l2-6 3 3v3M9 12l2-4 3 2 3 1M11 8l-2 5',
  cup: 'M6 8h12l-1.5 12h-9zM5 8h14M9 4l1 4M15 4l-1 4',
  leaf: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14zM5 19l7-7',
};

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
