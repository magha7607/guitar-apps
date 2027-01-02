import { useState } from "react";
import { FilterSheet } from "../components/FilterSheet";
import { Fretboard } from "../components/Fretboard";
import { Field, NeckOptionChips, StringRangeControls } from "../components/NeckControls";
import { Chip, ChipGroup } from "../components/ui";
import { usePrefs, useVibration, type Orientation, type SetStore } from "../hooks";
import { boundsOf, midiOf } from "../music/theory";
import { fretText, soundingLabel, soundingPc, stringName } from "../music/training";
import type { Store } from "../storage/progress";

export type NeckViewProps = {
  store: Store;
  setStore: SetStore;
  orientation: Orientation;
  play: (s: number, f: number) => void;
  sheet: boolean;
  setSheet: (v: boolean) => void;
};

const SHOW = [["all", "All notes"], ["natural", "Natural notes"], ["none", "Hide notes"]] as const;
const LAYOUTS = [["horizontal", "Horizontal"], ["vertical", "Vertical"], ["auto", "Auto"]] as const;

export function ExploreView({ store, setStore, orientation, play, sheet, setSheet }: NeckViewProps) {
  const setPrefs = usePrefs(setStore);
  const [sel, setSel] = useState<{ s: number; f: number } | null>(null);
  const [vibe, vibrate] = useVibration();
  const shift = store.prefs.halfStepDown ? -1 : 0;
  const pc = sel ? soundingPc(sel.s, sel.f, shift) : null;
  const octave = sel ? Math.floor((midiOf(sel.s, sel.f) + shift) / 12) - 1 : 0;

  const controls = (
    <>
      <Field label="Notes">
        <ChipGroup label="Notes shown">
          {SHOW.map(([v, label]) => (
            <Chip key={v} on={store.prefs.showNotes === v} onClick={() => setPrefs({ showNotes: v })}>{label}</Chip>
          ))}
          <NeckOptionChips store={store} setStore={setStore} />
        </ChipGroup>
      </Field>
      <StringRangeControls store={store} setStore={setStore} />
      <Field label="Layout">
        <ChipGroup label="Neck layout">
          {LAYOUTS.map(([v, label]) => (
            <Chip key={v} on={store.prefs.orientation === v} onClick={() => setPrefs({ orientation: v })}>{label}</Chip>
          ))}
        </ChipGroup>
      </Field>
    </>
  );

  return (
    <>
      <div className="row neck-head">
        <div aria-live="polite">
          <p className="kicker">Explore</p>
          <h1>{sel && pc != null ? `${stringName(sel.s, shift)} string, ${fretText(sel.f)}: ${soundingLabel(pc, store.prefs.spelling, shift)}` : "Tap any fret to see and hear its note."}</h1>
          <p className="stats">{shift ? "Half step down" : "Standard tuning"} · {sel ? `octave ${octave}` : "frets 0 to 15"}</p>
        </div>
        <div className="head-actions dock">
          {sel ? <button type="button" className="quiet" onClick={() => setSel(null)}>Clear</button> : null}
          <button type="button" className="chip sheet-toggle" aria-expanded={sheet} aria-controls="filter-sheet" onClick={() => setSheet(!sheet)}>Filters</button>
        </div>
      </div>
      <div className="desktop-controls">{controls}</div>
      <FilterSheet open={sheet} onApply={() => setSheet(false)}>{controls}</FilterSheet>
      <div className="neck-shell">
        <Fretboard
          orientation={orientation}
          spelling={store.prefs.spelling}
          shift={shift}
          showNotes={store.prefs.showNotes}
          selected={sel}
          highlightPc={pc}
          activeStrings={store.prefs.strings}
          range={boundsOf(store.prefs.range)}
          vibrating={vibe}
          onTap={(s, f) => {
            setSel({ s, f });
            vibrate(s, f);
            play(s, f);
          }}
        />
      </div>
    </>
  );
}
