import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Fretboard } from "../components/Fretboard";
import { MetronomeMark } from "../components/MetronomeMark";
import { pluck } from "../audio/engine";
import { metronome } from "../audio/metronome";
import {
  PRACTICE_BPMS,
  ascendingNotes,
  keyById,
  keysFor,
  licksFor,
  noteName,
  positionsFor,
  relativeMajor,
  relativeMinor,
  renderTab,
  scaleNoteNames,
  type ScaleKind,
  type ScaleLick,
} from "../music/pentatonic";
import type { Store } from "../storage/progress";

const KINDS: { id: ScaleKind; label: string }[] = [
  { id: "minor", label: "Minor pentatonic" },
  { id: "major", label: "Major pentatonic" },
  { id: "blues", label: "Blues scale" },
];

export function PentatonicView({
  store,
  setStore,
  orientation,
  running,
  onToggleMetro,
}: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  orientation: "horizontal" | "vertical";
  beat: number;
  running: boolean;
  onToggleMetro: () => void;
}) {
  const [kind, setKind] = useState<ScaleKind>("minor");
  const [keyId, setKeyId] = useState("A");
  const [positionId, setPositionId] = useState(1);
  const [practiceOn, setPracticeOn] = useState(false);
  const [step, setStep] = useState(0);
  const timers = useRef<number[]>([]);
  const key = keyById(kind, keyId);
  const positions = useMemo(() => positionsFor(key, kind), [key, kind]);
  const position = positions.find((item) => item.id === positionId) ?? positions[0];
  const line = useMemo(() => ascendingNotes(position), [position]);
  const licks = useMemo(() => licksFor(position), [position]);
  const relative = kind === "major" ? relativeMinor(key) : relativeMajor(key);
  const frets = useMemo(() => {
    const lo = Math.max(0, position.startFret - 1);
    const hi = Math.min(15, Math.max(...position.notes.map((note) => note.f)) + 1);
    const list = [];
    for (let fret = lo; fret <= hi; fret++) list.push(fret);
    return list;
  }, [position]);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!practiceOn || !running) return;
    const off = metronome.onBeat(() => {
      setStep((current) => {
        const next = (current + 1) % Math.max(1, line.length);
        const note = line[next];
        if (note && store.prefs.sound) pluck(note.s, note.f);
        return next;
      });
    });
    return () => {
      off();
    };
  }, [practiceOn, running, line, store.prefs.sound]);

  const marks = useMemo(() => {
    const next: Record<string, { kind: "highlight" | "root" | "target"; label: string }> = {};
    position.notes.forEach((note) => {
      next[`${note.s}-${note.f}`] = {
        kind: note.root ? "root" : "highlight",
        label: String(note.finger),
      };
    });
    if (practiceOn && line[step]) {
      const note = line[step];
      next[`${note.s}-${note.f}`] = { kind: "target", label: String(note.finger) };
    }
    return next;
  }, [position, practiceOn, line, step]);

  const playNotes = (notes: { s: number; f: number }[], gap = 280) => {
    clearTimers();
    if (!store.prefs.sound) return;
    notes.forEach((note, index) => {
      timers.current.push(window.setTimeout(() => pluck(note.s, note.f), index * gap));
    });
  };

  const playLick = (lick: ScaleLick) => {
    playNotes(lick.events, 240);
  };

  const setBpm = (bpm: number) => {
    metronome.setBpm(bpm);
    setStore((prev) => ({ ...prev, prefs: { ...prev.prefs, metroBpm: bpm } }));
  };

  const chooseKind = (next: ScaleKind) => {
    if (next === kind) return;
    if (next === "major") setKeyId(relativeMajor(kind === "major" ? key : keyById("minor", keyId)).id);
    else if (kind === "major") setKeyId(relativeMinor(key).id);
    setKind(next);
    setStep(0);
  };

  const fingerRows = [1, 2, 3, 4].map((finger) => ({
    finger,
    frets: [...new Set(position.notes.filter((note) => note.finger === finger).map((note) => note.f))].sort((a, b) => a - b),
  }));

  return (
    <div className="library penta">
      <div className="row">
        <div>
          <p className="kicker">Pentatonic scales</p>
          <h1>Five notes, five boxes</h1>
        </div>
      </div>

      <section className="panel">
        <h2>What a pentatonic scale is</h2>
        <p>A pentatonic scale uses five notes instead of seven. The gaps make it hard to hit a sour note, which is why it is the first scale most rock players learn.</p>
        <p>The minor pentatonic is built from the root, flat 3rd, 4th, 5th, and flat 7th. A minor pentatonic is A C D E G. The major pentatonic is the root, 2nd, 3rd, 5th, and 6th. C major pentatonic is C D E G A.</p>
        <p>Those two scales use the same five notes. A minor pentatonic and C major pentatonic are relatives: same frets, different home note. E minor pentatonic is the same set of notes as G major pentatonic, which is why so many Guns N' Roses and Pearl Jam style solos sit in those keys.</p>
        <p className="stats">Now showing {key.label}: {scaleNoteNames(key, kind).join(" ")}. Relative {kind === "major" ? relative.label : relative.label}.</p>
      </section>

      <div className="chips" role="tablist" aria-label="Scale type">
        {KINDS.map((item) => (
          <button key={item.id} type="button" className="chip" role="tab" aria-selected={kind === item.id} aria-pressed={kind === item.id} onClick={() => chooseKind(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="chips" aria-label="Keys">
        <button type="button" className="chip" aria-pressed={kind !== "major" && key.id === "A"} onClick={() => { setKind("minor"); setKeyId("A"); }}>A minor</button>
        <button type="button" className="chip" aria-pressed={kind !== "major" && key.id === "E"} onClick={() => { setKind("minor"); setKeyId("E"); }}>E minor</button>
        <button type="button" className="chip" aria-pressed={kind === "major" && key.id === "G"} onClick={() => { setKind("major"); setKeyId("G"); }}>G major</button>
        {keysFor(kind).map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={key.id === item.id} onClick={() => { setKeyId(item.id); setStep(0); }}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="chips" aria-label="Box positions">
        {positions.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={position.id === item.id} onClick={() => { setPositionId(item.id); setStep(0); }}>
            {item.name}
          </button>
        ))}
      </div>

      <section className="penta-layout">
        <div className="neck-shell">
          <Fretboard
            orientation={orientation}
            frets={frets}
            spelling={key.spelling === "flats" ? "both" : "sharps"}
            showNotes="none"
            marks={marks}
            onTap={(s, f) => {
              if (store.prefs.sound) pluck(s, f);
            }}
          />
        </div>
        <article className="panel">
          <h2>{key.label} · {position.name}</h2>
          <p>Gold notes are roots. Teal notes are the other scale tones. The number on each note is the finger: 1 index, 2 middle, 3 ring, 4 pinky.</p>
          <ul className="penta-fingers">
            {fingerRows.map((row) => (
              <li key={row.finger}>
                Finger {row.finger}: {row.frets.length ? `fret ${row.frets.join(" and ")}` : `covers fret ${position.startFret + row.finger - 1}, ready even when this box has no note there`}
              </li>
            ))}
          </ul>
          <div className="chips">
            <button type="button" className="primary" onClick={() => playNotes(line)}>Play up</button>
            <button type="button" className="quiet" onClick={() => playNotes(line.slice().reverse())}>Play down</button>
          </div>
        </article>
      </section>

      <section className="panel">
        <h2>How to play them</h2>
        <ol className="penta-steps">
          <li>Start with position 1. Put finger 1 on the lowest fret of the box and keep one finger per fret.</li>
          <li>Use alternate picking: down, up, down, up. Do not pick every note down.</li>
          <li>Play the box ascending, then descending, without stopping between the two directions.</li>
          <li>Say the finger number as you play. If a note is a stretch, keep the hand still and reach with that one finger.</li>
          <li>Connect to the next position by sliding the finger that is already down, usually on the G or B string, into the first note of the next box.</li>
          <li>Practice with the metronome. Stay at a tempo until every note is even, then move up.</li>
        </ol>
        <p className="stats">Suggested tempos: 60, then 72, 84, 96, 108, and 120 BPM. Two clean passes at one tempo before you raise it.</p>
        <div className="chips">
          {PRACTICE_BPMS.map((bpm) => (
            <button key={bpm} type="button" className="chip" aria-pressed={store.prefs.metroBpm === bpm} onClick={() => setBpm(bpm)}>{bpm} BPM</button>
          ))}
          <button type="button" className="quiet" onClick={onToggleMetro} aria-label={running ? "Pause metronome" : "Start metronome"}><MetronomeMark label={running ? "Pause metronome" : "Start metronome"} /></button>
        </div>
      </section>

      <section className="panel">
        <h2>Practice with the metronome</h2>
        <p>Practice mode lights one note at a time on each beat and plays it if sound is on. Start the metronome, then start practice.</p>
        <div className="chips">
          <button type="button" className="primary" onClick={() => { setPracticeOn((on) => !on); setStep(0); }}>
            {practiceOn ? "Stop practice" : "Start practice"}
          </button>
          <button type="button" className="quiet" onClick={onToggleMetro} aria-label={running ? "Pause metronome" : "Start metronome"}><MetronomeMark label={running ? "Pause metronome" : "Start metronome"} /></button>
        </div>
        {practiceOn ? <p className="stats">Beat note: {line[step] ? `${noteName(line[step].pc, key.spelling)} · string ${line[step].s + 1} · fret ${line[step].f} · finger ${line[step].finger}` : "—"}</p> : null}
      </section>

      <section className="panel">
        <h2>Original licks for {position.name}</h2>
        {licks.map((lick) => (
          <article key={lick.id} className="penta-lick">
            <div className="row">
              <h3>{lick.title}</h3>
              <button type="button" className="quiet" onClick={() => playLick(lick)}>Play lick</button>
            </div>
            <p>{lick.blurb}</p>
            <pre className="tab">{renderTab(lick.events)}</pre>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Where these scales show up</h2>
        <p>Many classic rock solos, including Guns N' Roses and Pearl Jam styles, live in the minor pentatonic box 1. Players sit in one box, repeat a short phrase, then slide to the next box when the vocal or the chord change lifts.</p>
        <p>The major pentatonic sounds brighter and is common in country-tinged rock and in major-key choruses. The blues scale adds the flat 5th, the blue note, as a passing tone between the 4th and the 5th. Use it briefly, then land back on a pentatonic note.</p>
      </section>
    </div>
  );
}
