import { useEffect, useRef, type ReactNode } from "react";
import type { Side } from "../data/sides";
import { CUISINES, PROTEIN_GROUPS, type Cuisine, type ProteinGroup } from "../lib/types";

export function servingsLabel(n: number): string {
  return `${n} ${n === 1 ? "serving" : "servings"}`;
}

export function cuisineLabel(id: Cuisine): string {
  return CUISINES.find((c) => c.id === id)?.label ?? id;
}

export function Chip({ on, onClick, children, className = "chip" }: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button type="button" className={on ? `${className} on` : className} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export function Stepper({ value, onChange, max = 8, compact = false }: { value: number; onChange: (n: number) => void; max?: number; compact?: boolean }) {
  return (
    <div className={compact ? "stepper compact" : "stepper"} role="group" aria-label="Servings">
      <button type="button" className="icon-btn" aria-label="Fewer servings" disabled={value <= 1} onClick={() => onChange(Math.max(1, value - 1))}>−</button>
      <p className="stepper-value" aria-live="polite">{servingsLabel(value)}</p>
      <button type="button" className="icon-btn" aria-label="More servings" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

export function ProteinPicker({ selected, onToggle }: { selected: ProteinGroup[]; onToggle: (id: ProteinGroup) => void }) {
  return (
    <div className="protein-picker">
      <p className="lede">Vegetarian, tofu, and beef are the usual default. Chicken and seafood stay off unless you turn them on.</p>
      <div className="chip-wrap">
        {PROTEIN_GROUPS.map((group) => (
          <Chip key={group.id} on={selected.includes(group.id)} onClick={() => onToggle(group.id)}>{group.label}</Chip>
        ))}
      </div>
      <p className="hint" aria-live="polite">
        {PROTEIN_GROUPS.filter((group) => selected.includes(group.id)).map((group) => group.hint).join(" · ")}
        {selected.length === 1 ? ". Keep at least one protein." : ""}
      </p>
    </div>
  );
}

/** Bottom sheet built on a native modal dialog, which traps focus and closes on Escape. */
export function Sheet({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    document.documentElement.classList.add("locked");
    return () => {
      document.documentElement.classList.remove("locked");
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet-scrim"
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
    >
      {children}
    </dialog>
  );
}

/** Suggests a side and, for a planned night, puts it on the grocery list. */
export function SideTip({ side, added, onToggle }: { side: Side; added: boolean; onToggle?: () => void }) {
  return (
    <div className="side-tip">
      <p><strong>Easy side:</strong> {side.label}.</p>
      {onToggle && (
        <button type="button" className={added ? "chip on" : "chip"} aria-pressed={added} onClick={onToggle}>
          <span aria-hidden="true">{added ? "✓" : "+"}&nbsp;</span>{added ? "On grocery list" : "Add to grocery list"}
        </button>
      )}
    </div>
  );
}
