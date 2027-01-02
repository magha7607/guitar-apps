"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Bar({ value, max, label, tone = "" }: { value: number; max: number; label: string; tone?: string }) {
  const clamped = Math.max(0, Math.min(max, value));
  return (
    <div className={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={clamped}>
      <span style={{ width: `${max ? (clamped / max) * 100 : 0}%` }} />
    </div>
  );
}

/** A modal panel that takes focus and keeps Tab inside it. */
export function Modal({ title, children, onDismiss }: { title: string; children: ReactNode; onDismiss?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => previous?.focus?.();
  }, []);
  return (
    <div className="celebrate">
      <div
        ref={ref}
        className="card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === "Escape" && onDismiss) {
            event.stopPropagation();
            onDismiss();
          }
          if (event.key !== "Tab") return;
          const items = [...(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
          if (!items.length) return;
          const edge = event.shiftKey ? items[0] : items[items.length - 1];
          if (document.activeElement === edge) {
            event.preventDefault();
            (event.shiftKey ? items[items.length - 1] : items[0]).focus();
          }
        }}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function SaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="notice bad" role="alert">
      <span>Your latest progress hasn't saved. Check your connection.</span>
      <button className="ghost compact" onClick={onRetry}>
        Retry save
      </button>
    </div>
  );
}
