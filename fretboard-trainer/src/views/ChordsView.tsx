import { useEffect, useMemo, useRef, useState } from "react";
import { ChordDiagram } from "../components/ChordDiagram";
import { Fretboard, type Marks } from "../components/Fretboard";
import { Chip, ChipGroup } from "../components/ui";
import { pluck, strum } from "../audio/engine";
import { CHORDS, CHORD_TYPES, chordForName, type ChordType } from "../music/chords";
import { FLATS, SHARPS, pcOf } from "../music/theory";
import type { Store } from "../storage/progress";

export function ChordsView({ store, orientation, focusId }: { store: Store; orientation: "horizontal" | "vertical"; focusId?: string | null }) {
  const [filter, setFilter] = useState<ChordType | "all">("all");
  const [names, setNames] = useState(false);
  const [query, setQuery] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const focused = useMemo(() => (focusId ? chordForName(focusId) : null), [focusId]);
  const [selectedId, setSelectedId] = useState(focused?.id ?? CHORDS[0].id);
  const library = useMemo(() => (focused && !CHORDS.some((chord) => chord.id === focused.id) ? [focused, ...CHORDS] : CHORDS), [focused]);

  const q = query.trim();
  const lookup = useMemo(() => {
    if (!q) return null;
    const found = chordForName(q[0].toUpperCase() + q.slice(1));
    return found && !library.some((c) => c.id === found.id) ? found : null;
  }, [q, library]);
  const [extra, setExtra] = useState(lookup);

  const pool = extra && !library.some((c) => c.id === extra.id) ? [extra, ...library] : library;
  const matches = pool.filter((chord) => (q ? chord.name.toLowerCase().startsWith(q.toLowerCase()) : filter === "all" || chord.type === filter));
  const visible = lookup && !matches.some((c) => c.id === lookup.id) ? [...matches, lookup] : matches;
  const chord = pool.find((item) => item.id === selectedId) ?? CHORDS[0];

  useEffect(() => {
    if (!focused) return;
    setFilter("all");
    setQuery("");
    setSelectedId(focused.id);
  }, [focused]);

  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    const box = list.current;
    if (!el || !box) return;
    if (box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - box.offsetLeft - 12;
    else if (box.scrollHeight > box.clientHeight) box.scrollTop = el.offsetTop - box.offsetTop - 12;
  }, [selectedId]);

  const marks = useMemo(() => {
    const next: Marks = {};
    const spelling = /^([A-G]b|F(?!#)|[CDG](m|7))/.test(chord.name) ? FLATS : SHARPS;
    chord.strings.forEach((string, index) => {
      if (string.fret == null) return;
      const pc = pcOf(index, string.fret);
      next[`${index}-${string.fret}`] = {
        kind: pc === chord.tones[0] ? "root" : "highlight",
        label: names ? spelling[pc] : string.finger ? String(string.finger) : "0",
      };
    });
    return next;
  }, [chord, names]);

  const frets = useMemo(() => {
    const highest = Math.max(5, ...chord.strings.map((string) => string.fret ?? 0));
    const lo = chord.startFret > 4 ? chord.startFret - 1 : 0;
    return Array.from({ length: highest - lo + 1 + (lo ? 1 : 0) }, (_, i) => lo + i);
  }, [chord]);

  const play = (gap: number) => {
    if (store.prefs.sound) strum(chord.strings.map((s) => s.fret), gap);
  };

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Chords</p>
          <h1>Fingerings you can strum</h1>
        </div>
      </div>
      <div className="chord-tools">
        <input className="search" type="search" placeholder="Find any chord, like F#m or Bb5" aria-label="Find a chord" value={query} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
        <ChipGroup label="Chord type" scroll>
          {CHORD_TYPES.map((type) => (
            <Chip key={type.id} on={!q && filter === type.id} onClick={() => {
              setQuery("");
              setFilter(type.id);
              const next = CHORDS.filter((item) => type.id === "all" || item.type === type.id);
              if (!next.some((item) => item.id === selectedId) && next[0]) setSelectedId(next[0].id);
            }}>
              {type.label}
            </Chip>
          ))}
        </ChipGroup>
      </div>
      <div className="chord-layout">
        <div className="chord-list" ref={list} role="group" aria-label="Chords">
          {visible.map((item) => (
            <Chip key={item.id} on={item.id === chord.id} onClick={() => {
              if (!library.some((c) => c.id === item.id)) setExtra(item);
              setSelectedId(item.id);
            }}>{item.name}</Chip>
          ))}
          {!visible.length ? <p className="stats" role="status">No match. Try a name like C#m, Eb7, Bdim, or G5.</p> : null}
        </div>
        <article className="panel chord-detail">
          <div className="chord-hero">
            <ChordDiagram chord={chord} />
            <div>
              <h2>{chord.name}</h2>
              <p className="stats">{chord.startFret === 1 ? "First position" : `Fret ${chord.startFret}`}{chord.barres.length ? " · barre" : ""} · {chord.strings.map((s) => s.fret ?? "x").join("-")}</p>
              <div className="chips chord-actions">
                <button type="button" className="primary" disabled={!store.prefs.sound} onClick={() => play(0.036)}>Strum {chord.name}</button>
                <button type="button" className="quiet" disabled={!store.prefs.sound} onClick={() => play(0.28)}>Arpeggio</button>
              </div>
              {!store.prefs.sound ? <p className="stats">Turn sound on to hear chords.</p> : null}
              <p>{chord.fingering}</p>
              <p><b>Watch for.</b> {chord.mistakes}</p>
              {chord.easier ? <p><b>Easier.</b> {chord.easier}</p> : null}
            </div>
          </div>
          <div className="chips chord-actions">
            <Chip on={!names} onClick={() => setNames(false)}>Fingers</Chip>
            <Chip on={names} onClick={() => setNames(true)}>Notes</Chip>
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
