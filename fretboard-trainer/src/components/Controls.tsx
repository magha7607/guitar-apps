import type { ReactNode } from "react";
import { setPrefs, toggleMetronome, useBeat, useMetroRunning, type SetStore } from "../app/hooks";
import { RANGE_IDS, STRING_NAMES, rangeLabel } from "../music/theory";
import type { Store } from "../storage/progress";
import { MetronomeMark } from "./MetronomeMark";

export function Chip({ on, onClick, children, className = "chip", label }: { on?: boolean; onClick: () => void; children: ReactNode; className?: string; label?: string }) {
  return (
    <button type="button" className={className} aria-pressed={on} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

export function ChipGroup({ label, children, className = "chips", caption }: { label: string; children: ReactNode; className?: string; caption?: boolean }) {
  return (
    <div className={className} role="group" aria-label={label} data-caption={caption ? label : undefined}>
      {children}
    </div>
  );
}

export const ALL_STRINGS = [true, true, true, true, true, true];
export const LOW_STRINGS = [true, true, false, false, false, false];
export const sameStrings = (a: boolean[], b: boolean[]) => a.every((v, i) => v === b[i]);

export function StringRangeControls({ store, setStore }: { store: Store; setStore: SetStore }) {
  const { strings, range } = store.prefs;
  const toggleString = (i: number) => {
    const next = strings.slice();
    next[i] = !next[i];
    if (next.some(Boolean)) setPrefs(setStore, { strings: next });
  };
  return (
    <>
      <ChipGroup label="Strings" caption>
        {STRING_NAMES.map((nm, i) => (
          <Chip key={nm} on={strings[i]} onClick={() => toggleString(i)}>{nm}</Chip>
        ))}
      </ChipGroup>
      <ChipGroup label="String presets">
        <Chip on={sameStrings(strings, LOW_STRINGS)} onClick={() => setPrefs(setStore, { strings: [...LOW_STRINGS] })}>Low E and A only</Chip>
        <Chip on={sameStrings(strings, ALL_STRINGS)} onClick={() => setPrefs(setStore, { strings: [...ALL_STRINGS] })}>All strings</Chip>
      </ChipGroup>
      <ChipGroup label="Frets" caption>
        {RANGE_IDS.map((r) => (
          <Chip key={r} on={range === r} onClick={() => setPrefs(setStore, { range: r })}>{rangeLabel(r)}</Chip>
        ))}
      </ChipGroup>
    </>
  );
}

export function SpellingChip({ store, setStore }: { store: Store; setStore: SetStore }) {
  const both = store.prefs.spelling === "both";
  return <Chip on={both} onClick={() => setPrefs(setStore, { spelling: both ? "sharps" : "both" })}>Sharps and flats</Chip>;
}

export function MetroButton({ className = "primary", play = "Play with metronome", stop = "Stop metronome", before }: { className?: string; play?: string; stop?: string; before?: () => void }) {
  const running = useMetroRunning();
  return (
    <button type="button" className={className} onClick={() => { before?.(); toggleMetronome(); }}>
      <MetronomeMark label={running ? stop : play} />
    </button>
  );
}

export function BeatText() {
  const beat = useBeat();
  const running = useMetroRunning();
  return <>{running ? `Beat ${beat || 1}.` : "Metronome stopped."}</>;
}

export function TabBlock({ text, label, className = "tab-block" }: { text: string; label: string; className?: string }) {
  return <pre className={className} tabIndex={0} role="group" aria-label={label}>{text}</pre>;
}

export function SoundHint({ on }: { on: boolean }) {
  return on ? null : <p className="stats sound-hint">Sound is off. Turn it on in the header to hear playback.</p>;
}
