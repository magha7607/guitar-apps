import { useEffect, useRef, type ReactNode } from "react";

export function FilterSheet({
  open,
  onApply,
  children,
  id = "filter-sheet",
  title = "Filters",
  done = "Apply",
}: {
  open: boolean;
  onApply: () => void;
  children: ReactNode;
  id?: string;
  title?: string;
  done?: string;
}) {
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const apply = useRef(onApply);
  apply.current = onApply;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const visible = Boolean(applyRef.current && applyRef.current.offsetParent !== null);
    if (visible) applyRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") apply.current();
      if (event.key !== "Tab" || !visible || !sheetRef.current) return;
      const items = [...sheetRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), select, input, a[href]")];
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (visible && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <>
      {open ? <div className="sheet-backdrop" onClick={onApply} aria-hidden="true" /> : null}
      <div
        ref={sheetRef}
        id={id}
        className={`sheet ${open ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        hidden={!open}
      >
        <div className="sheet-body">
          <h2 id={`${id}-title`}>{title}</h2>
          {children}
        </div>
        <div className="sheet-actions">
          <button ref={applyRef} type="button" className="primary sheet-apply" onClick={onApply}>
            {done}
          </button>
        </div>
      </div>
    </>
  );
}
