import type { ReactNode } from "react";
import { usePrefs, type SetStore } from "../hooks";
import { RANGE_IDS, rangeLabel, type RangeId } from "../music/theory";
import { stringName } from "../music/training";
import type { Store } from "../storage/progress";
import { Chip, ChipGroup } from "./ui";

const ALL = [true, true, true, true, true, true];
const LOW = [true, true, false, false, false, false];
const same = (a: boolean[], b: boolean[]) => a.every((v, i) => v === b[i]);

export const PRESETS: { label: string; strings: boolean[]; range: RangeId }[] = [
  { label: "Beginner", strings: LOW, range: "0-5" },
  { label: "Intermediate", strings: ALL, range: "0-12" },
  { label: "Full neck", strings: ALL, range: "0-15" },
];

export function PresetChips({ store, setStore, className = "chip" }: { store: Store; setStore: SetStore; className?: string }) {
  const setPrefs = usePrefs(setStore);
  return (
    <>
      {PRESETS.map((p) => (
        <button key={p.label} type="button" className={className} aria-pressed={same(store.prefs.strings, p.strings) && store.prefs.range === p.range} onClick={() => setPrefs({ strings: p.strings.slice(), range: p.range })}>
          {p.label}
        </button>
      ))}
    </>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <p className="field-label" aria-hidden="true">{label}</p>
      {children}
    </div>
  );
}

export function StringRangeControls({ store, setStore }: { store: Store; setStore: SetStore }) {
  const setPrefs = usePrefs(setStore);
  const shift = store.prefs.halfStepDown ? -1 : 0;
  const { strings } = store.prefs;
  const toggle = (i: number) => {
    const next = strings.slice();
    next[i] = !next[i];
    if (next.some(Boolean)) setPrefs({ strings: next });
  };
  return (
    <>
      <Field label="Strings">
        <ChipGroup label="Strings">
          {strings.map((on, i) => (
            <Chip key={i} on={on} onClick={() => toggle(i)}>{stringName(i, shift)}</Chip>
          ))}
          <Chip on={same(strings, LOW)} onClick={() => setPrefs({ strings: LOW.slice() })}>{shift ? "Low Eb and Ab only" : "Low E and A only"}</Chip>
          <Chip on={same(strings, ALL)} onClick={() => setPrefs({ strings: ALL.slice() })}>All strings</Chip>
        </ChipGroup>
      </Field>
      <Field label="Frets">
        <ChipGroup label="Frets">
          {RANGE_IDS.map((r) => (
            <Chip key={r} on={store.prefs.range === r} onClick={() => setPrefs({ range: r })}>{rangeLabel(r)}</Chip>
          ))}
        </ChipGroup>
      </Field>
    </>
  );
}

export function NeckOptionChips({ store, setStore }: { store: Store; setStore: SetStore }) {
  const setPrefs = usePrefs(setStore);
  return (
    <>
      <Chip on={store.prefs.spelling === "both"} onClick={() => setPrefs({ spelling: store.prefs.spelling === "both" ? "sharps" : "both" })}>Sharps and flats</Chip>
      <Chip on={store.prefs.halfStepDown} onClick={() => setPrefs({ halfStepDown: !store.prefs.halfStepDown })}>Half step down</Chip>
    </>
  );
}
