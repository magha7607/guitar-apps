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
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const apply = useRef(onApply);
  apply.current = onApply;

  useEffect(() => {
    if (!open) return;
    if (applyRef.current && applyRef.current.offsetParent !== null) applyRef.current.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") apply.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div
      id="filter-sheet"
      className={`sheet ${open ? "open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="filter-sheet-title"
      hidden={!open}
    >
      <div className="sheet-body">
        <h2 id="filter-sheet-title">Filters</h2>
        {children}
      </div>
      <div className="sheet-actions">
        <button ref={applyRef} type="button" className="primary sheet-apply" onClick={onApply}>
          Apply
        </button>
      </div>
    </div>
  );
}
