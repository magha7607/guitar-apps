import { useEffect, useMemo, useState } from "react";
import { useSequence, type Orientation } from "../app/hooks";
import { ChordDiagram } from "../components/ChordDiagram";
import { Chip, ChipGroup, SoundHint } from "../components/Controls";
import { Fretboard, type Marks } from "../components/Fretboard";
import { pluck, stopAllNotes, strumFrets } from "../audio/engine";
import { CHORDS, CHORD_TYPES, chordForName, chordToneName, type ChordType } from "../music/chords";
import { pcOf } from "../music/theory";
import type { Store } from "../storage/progress";

export function ChordsView({ store, orientation, focusId }: { store: Store; orientation: Orientation; focusId?: string | null }) {
  const [filter, setFilter] = useState<ChordType | "all">("all");
  const focused = useMemo(() => (focusId ? chordForName(focusId) : null), [focusId]);
  const [selectedId, setSelectedId] = useState(focused?.id ?? CHORDS[0].id);
  const [showNames, setShowNames] = useState(false);
  const { playing, run, stop } = useSequence();
  const { sound, spelling } = store.prefs;
  const library = focused && !CHORDS.some((chord) => chord.id === focused.id) ? [focused, ...CHORDS] : CHORDS;
  const visible = library.filter((chord) => filter === "all" || chord.type === filter || chord.id === focused?.id);
  const chord = library.find((item) => item.id === selectedId) ?? visible[0] ?? CHORDS[0];

  useEffect(() => {
    if (!focused) return;
    setFilter("all");
    setSelectedId(focused.id);
  }, [focused]);

  const marks = useMemo(() => {
    const next: Marks = {};
    chord.strings.forEach((string, index) => {
      if (string.fret == null) return;
      const pc = pcOf(index, string.fret);
      next[`${index}-${string.fret}`] = {
        kind: pc === chord.tones[0] ? "root" : "highlight",
        label: showNames ? chordToneName(chord, pc) : string.finger ? String(string.finger) : "0",
      };
    });
    return next;
  }, [chord, showNames]);

  const frets = useMemo(() => {
    const all = chord.strings.flatMap((string) => (string.fret == null ? [] : [string.fret]));
    const highest = Math.max(5, ...all);
    // High on the neck, skip the empty frets below the shape.
    const lowest = Math.min(...all);
    const start = lowest >= 5 ? lowest - 1 : 0;
    return Array.from({ length: highest - start + 1 }, (_, i) => start + i);
  }, [chord]);

  const strum = () => {
    if (!sound) return;
    stop();
    stopAllNotes();
    strumFrets(chord.strings.map((string) => string.fret));
  };

  const arpeggiate = () => {
    if (playing) return stop();
    if (!sound) return;
    const notes = chord.strings.flatMap((string, s) => (string.fret == null ? [] : [{ s, f: string.fret }]));
    run("arp", notes.map((note, i) => ({ ms: i * 260, fn: () => pluck(note.s, note.f) })), notes.length * 260 + 400);
  };

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Chords</p>
          <h1>Fingerings you can strum</h1>
        </div>
        <div className="chips">
          <button type="button" className="primary" onClick={strum}>Strum {chord.name}</button>
          <button type="button" className="quiet" onClick={arpeggiate}>{playing ? "Stop" : "Arpeggiate"}</button>
        </div>
      </div>
      <SoundHint on={sound} />
      <ChipGroup label="Chord type" className="chips chip-scroll">
        {CHORD_TYPES.map((type) => (
          <Chip key={type.id} on={filter === type.id} onClick={() => {
            setFilter(type.id);
            const next = CHORDS.filter((item) => type.id === "all" || item.type === type.id);
            if (!next.some((item) => item.id === selectedId) && next[0]) setSelectedId(next[0].id);
          }}>
            {type.label}
          </Chip>
        ))}
      </ChipGroup>
      <div className="chord-layout">
        <ChipGroup label="Chords" className="chord-list">
          {visible.map((item) => (
            <Chip key={item.id} on={item.id === chord.id} onClick={() => { stop(); setSelectedId(item.id); }}>{item.name}</Chip>
          ))}
        </ChipGroup>
        <article className="panel chord-detail">
          <div className="chord-hero">
            <ChordDiagram chord={chord} />
            <div>
              <h2>{chord.name}</h2>
              <p className="stats">Starting fret {chord.startFret}{chord.barres.length ? " · barre" : ""} · Notes {chord.tones.map((pc) => chordToneName(chord, pc)).join(" ")}</p>
              <p>{chord.fingering}</p>
              <p><b>Watch for.</b> {chord.mistakes}</p>
              {chord.easier ? <p><b>Easier.</b> {chord.easier}</p> : null}
            </div>
          </div>
          <ChipGroup label="Labels on the neck" className="chips neck-labels">
            <Chip on={!showNames} onClick={() => setShowNames(false)}>Fingers</Chip>
            <Chip on={showNames} onClick={() => setShowNames(true)}>Note names</Chip>
            <span className="stats">Gold marks the root.</span>
          </ChipGroup>
          <div className="neck-shell chord-neck">
            <Fretboard
              orientation={orientation}
              frets={frets}
              spelling={spelling}
              showNotes="none"
              marks={marks}
              dimStrings={chord.strings.map((string) => string.fret != null)}
              onTap={(s, f) => {
                if (sound) pluck(s, f);
              }}
            />
          </div>
        </article>
      </div>
    </div>
  );
}
