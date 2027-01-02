import { useState } from "react";
import { setPrefs, useVibration, type Orientation, type SetStore } from "../app/hooks";
import { Chip, ChipGroup, SpellingChip, StringRangeControls } from "../components/Controls";
import { FilterSheet } from "../components/FilterSheet";
import { Fretboard } from "../components/Fretboard";
import { STRING_NAMES, boundsOf, noteLabel, pcOf, rangeLabel } from "../music/theory";
import type { Store } from "../storage/progress";

const SHOW = [["all", "All notes"], ["natural", "Natural notes"], ["none", "Hide notes"]] as const;
const ORIENT = [["horizontal", "Horizontal"], ["vertical", "Vertical"], ["auto", "Auto"]] as const;

export function ExploreView({ store, setStore, orientation, play }: {
  store: Store;
  setStore: SetStore;
  orientation: Orientation;
  play: (s: number, f: number) => void;
}) {
  const [sel, setSel] = useState<{ s: number; f: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [vibe, vibrate] = useVibration();
  const { prefs } = store;

  const controls = (
    <>
      <ChipGroup label="Notes shown" caption>
        {SHOW.map(([v, label]) => (
          <Chip key={v} on={prefs.showNotes === v} onClick={() => setPrefs(setStore, { showNotes: v })}>{label}</Chip>
        ))}
        <SpellingChip store={store} setStore={setStore} />
      </ChipGroup>
      <StringRangeControls store={store} setStore={setStore} />
      <ChipGroup label="Neck layout" caption>
        {ORIENT.map(([v, label]) => (
          <Chip key={v} on={prefs.orientation === v} onClick={() => setPrefs(setStore, { orientation: v })}>{label}</Chip>
        ))}
      </ChipGroup>
    </>
  );

  return (
    <>
      <div className="row head-row">
        <div className="head-text">
          <p className="kicker">Explore</p>
          <h1 aria-live="polite">{sel ? `${STRING_NAMES[sel.s]} string, ${sel.f === 0 ? "open" : `fret ${sel.f}`}: ${noteLabel(pcOf(sel.s, sel.f), prefs.spelling)}` : "Tap a fret to hear its note"}</h1>
        </div>
        <p className="stats">Standard tuning · frets {rangeLabel(prefs.range)}</p>
        <button type="button" className="chip sheet-toggle" aria-haspopup="dialog" aria-expanded={sheet} aria-controls="filter-sheet" onClick={() => setSheet(!sheet)}>Filters</button>
      </div>
      <div className="desktop-controls control-stack">{controls}</div>
      <FilterSheet open={sheet} onApply={() => setSheet(false)}>{controls}</FilterSheet>
      <div className="neck-shell">
        <Fretboard
          orientation={orientation}
          spelling={prefs.spelling}
          showNotes={prefs.showNotes}
          selected={sel}
          highlightPc={sel ? pcOf(sel.s, sel.f) : null}
          activeStrings={prefs.strings}
          range={boundsOf(prefs.range)}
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
