import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { shareOrCopy } from "../lib/download";
import type { SharePayload } from "../lib/share";
import { servingsLabel } from "../lib/types";

export interface Notify {
  (message: string, action?: { label: string; run: () => void }): void;
}

export const NotifyContext = createContext<Notify>(() => undefined);
export const useNotify = () => useContext(NotifyContext);

const ICONS = {
  share: "M12 15V4m0 0L8 8m4-4 4 4M7 11H6a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1",
  plus: "M12 5v14M5 12h14",
  pin: "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  star: "M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7z",
  arrow: "M5 12h12M13 6l6 6-6 6",
  back: "M19 12H7m4-6-6 6 6 6",
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4 4",
  check: "M5 12.5l4.5 4.5L19 7.5",
  lock: "M8 11V8a4 4 0 0 1 8 0v3M6 11h12v9H6z",
  swap: "M7 7h12l-3-3M17 17H5l3 3",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  play: "M8 5l11 7-11 7z",
  calendar: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4",
  tonight: "M4 12h16a8 8 0 0 1-16 0zM9 8c0-1.5 1-1.5 1-3M14 8c0-1.5 1-1.5 1-3",
  week: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4",
  shop: "M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1",
  recipes: "M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM9 8h5M9 12h5",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
} as const;

export function Icon({ name, size = 18, filled = false }: { name: keyof typeof ICONS; size?: number; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" className="icon">
      <path d={ICONS[name]} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Chip({ on, onClick, children, label }: { on: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button type="button" className={on ? "chip on" : "chip"} aria-pressed={on} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

export function Stepper({ value, onChange, max = 8, compact = false }: { value: number; onChange: (n: number) => void; max?: number; compact?: boolean }) {
  return (
    <div className={compact ? "stepper compact" : "stepper"} role="group" aria-label="Servings">
      <button type="button" className="icon-btn" aria-label="Fewer servings" disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
      <p className="stepper-value" aria-live="polite">{servingsLabel(value)}</p>
      <button type="button" className="icon-btn" aria-label="More servings" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

export function ShareButton({ payload, label = "Share", ariaLabel }: { payload: () => SharePayload; label?: string; ariaLabel?: string }) {
  const notify = useNotify();
  const [manual, setManual] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="ghost share-btn"
        aria-label={ariaLabel}
        onClick={async () => {
          const data = payload();
          const result = await shareOrCopy(data, data.url);
          if (result === "copied") notify("Link copied");
          if (result === "failed") setManual(data.url);
        }}
      >
        <Icon name="share" />
        {label}
      </button>
      {manual ? (
        <Sheet titleId="manual-copy-title" onClose={() => setManual(null)}>
          <SheetHeader onClose={() => setManual(null)}><h2 id="manual-copy-title">Copy this link</h2></SheetHeader>
          <label className="field">Link
            <textarea readOnly rows={4} value={manual} onFocus={(e) => e.currentTarget.select()} />
          </label>
        </Sheet>
      ) : null}
    </>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, summary, [tabindex="0"]';

/** Bottom sheet dialog: traps focus, closes on Escape or a tap outside, restores focus. */
export function Sheet({ titleId, onClose, children, onSubmit }: { titleId: string; onClose: () => void; children: ReactNode; onSubmit?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const app = document.getElementById("root");
    const node = ref.current;
    node?.focus({ preventScroll: true });
    document.documentElement.classList.add("sheet-open");
    app?.setAttribute("inert", "");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !node.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("sheet-open");
      app?.removeAttribute("inert");
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div className="sheet-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="sheet-handle" aria-hidden="true" />
        {onSubmit ? (
          <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate>{children}</form>
        ) : children}
      </div>
    </div>,
    document.body,
  );
}

export function SheetHeader({ eyebrow, onClose, children }: { eyebrow?: string; onClose: () => void; children?: ReactNode }) {
  return (
    <div className="sheet-top">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : children}
      <button type="button" className="text-btn" onClick={onClose}>Close</button>
    </div>
  );
}

export function EmptyCard({ eyebrow, title, children, action, onAction }: { eyebrow?: string; title: string; children: ReactNode; action: string; onAction: () => void }) {
  return (
    <section className="hero-card onboard">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2>{title}</h2>
      <p className="lede">{children}</p>
      <button type="button" className="solid" onClick={onAction}>{action}</button>
    </section>
  );
}
