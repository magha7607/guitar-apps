import { useEffect, useRef, type ReactNode } from "react";

export function FilterSheet({
  open,
  onApply,
  children,
}: {
  open: boolean;
  onApply: () => void;
  children: ReactNode;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const apply = useRef(onApply);
  apply.current = onApply;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const modal = applyRef.current != null && applyRef.current.offsetParent !== null;
    if (modal) applyRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") apply.current();
      if (event.key !== "Tab" || !modal || !sheetRef.current) return;
      const items = Array.from(sheetRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), select, input, a[href]"));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = sheetRef.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (modal && opener?.isConnected) opener.focus();
    };
  }, [open]);

  return (
    <>
      {open ? <div className="sheet-backdrop" aria-hidden="true" onClick={onApply} /> : null}
      <div
        ref={sheetRef}
        id="filter-sheet"
        className={`sheet ${open ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-sheet-title"
        hidden={!open}
      >
        <div className="sheet-body">
          <h2 id="filter-sheet-title">Filters</h2>
          {open ? children : null}
        </div>
        <div className="sheet-actions">
          <button ref={applyRef} type="button" className="primary sheet-apply" onClick={onApply}>
            Apply
          </button>
        </div>
      </div>
    </>
  );
}
