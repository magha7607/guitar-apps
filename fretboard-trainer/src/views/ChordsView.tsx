import { useEffect, useMemo, useState } from "react";
import { ChordDiagram } from "../components/ChordDiagram";
import { Fretboard } from "../components/Fretboard";
import { pluck } from "../audio/engine";
import { CHORDS, CHORD_TYPES, chordForName, type Chord, type ChordType } from "../music/chords";
import type { Store } from "../storage/progress";

function strum(chord: Chord, sound: boolean) {
  if (!sound) return;
  chord.strings.forEach((string, index) => {
    if (string.fret == null) return;
    window.setTimeout(() => pluck(index, string.fret ?? 0), index * 36);
  });
}

export function ChordsView({ store, orientation, focusId }: { store: Store; orientation: "horizontal" | "vertical"; focusId?: string | null }) {
  const [filter, setFilter] = useState<ChordType | "all">("all");
  const focused = focusId ? chordForName(focusId) : null;
  const [selectedId, setSelectedId] = useState(focused?.id ?? CHORDS[0].id);
  const library = focused && !CHORDS.some((chord) => chord.id === focused.id) ? [focused, ...CHORDS] : CHORDS;
  const visible = library.filter((chord) => filter === "all" || chord.type === filter || chord.id === focused?.id);
  const chord = library.find((item) => item.id === selectedId) ?? visible[0] ?? CHORDS[0];

  useEffect(() => {
    if (!focusId) return;
    const next = chordForName(focusId);
    if (!next) return;
    setFilter("all");
    setSelectedId(next.id);
  }, [focusId]);

  const marks = useMemo(() => {
    const next: Record<string, { kind: "highlight" | "root"; label: string }> = {};
    chord.strings.forEach((string, index) => {
      if (string.fret == null) return;
      next[`${index}-${string.fret}`] = {
        kind: index === chord.strings.findIndex((item) => item.fret != null) ? "root" : "highlight",
        label: string.finger ? String(string.finger) : "0",
      };
    });
    return next;
  }, [chord]);

  const frets = useMemo(() => {
    const highest = Math.max(5, ...chord.strings.map((string) => string.fret ?? 0));
    return Array.from({ length: highest + 1 }, (_, fret) => fret);
  }, [chord]);

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Chords</p>
          <h1>Fingerings you can strum</h1>
        </div>
        <button type="button" className="primary" onClick={() => strum(chord, store.prefs.sound)}>Strum {chord.name}</button>
      </div>
      <div className="chips" role="group" aria-label="Chord type">
        {CHORD_TYPES.map((type) => (
          <button key={type.id} type="button" className="chip" aria-pressed={filter === type.id} onClick={() => {
            setFilter(type.id);
            const next = CHORDS.filter((item) => type.id === "all" || item.type === type.id);
            if (!next.some((item) => item.id === selectedId) && next[0]) setSelectedId(next[0].id);
          }}>
            {type.label}
          </button>
        ))}
      </div>
      <div className="chord-layout">
        <div className="chord-list" role="listbox" aria-label="Chords">
          {visible.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={item.id === chord.id}
              className="chip"
              aria-pressed={item.id === chord.id}
              onClick={() => setSelectedId(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <article className="panel chord-detail">
          <div className="chord-hero">
            <ChordDiagram chord={chord} />
            <div>
              <h2>{chord.name}</h2>
              <p className="stats">Starting fret {chord.startFret}{chord.barres.length ? " · barre" : ""}</p>
              <p>{chord.fingering}</p>
              <p><b>Watch for.</b> {chord.mistakes}</p>
              {chord.easier ? <p><b>Easier.</b> {chord.easier}</p> : null}
            </div>
          </div>
          <div className="neck-shell chord-neck">
            <Fretboard
              orientation={orientation}
              frets={frets}
              spelling={store.prefs.spelling}
              showNotes="none"
              marks={marks}
              dimStrings={chord.strings.map((string) => string.fret != null)}
              onTap={(s, f) => {
                if (store.prefs.sound) pluck(s, f);
              }}
            />
          </div>
        </article>
      </div>
    </div>
  );
}
