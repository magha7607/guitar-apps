import { useEffect, useMemo, useRef, useState } from "react";
import { setPrefs, useSequence, type Orientation, type SetStore } from "../app/hooks";
import { Chip, ChipGroup, MetroButton, SoundHint, TabBlock } from "../components/Controls";
import { Fretboard, type Marks } from "../components/Fretboard";
import { pluck, pluckHz } from "../audio/engine";
import { metronome } from "../audio/metronome";
import {
  PRACTICE_BPMS,
  ascendingNotes,
  degreeName,
  fullNeckNotes,
  keyById,
  keysFor,
  licksFor,
  noteName,
  positionsFor,
  relativeMajor,
  relativeMinor,
  renderTab,
  roundTrip,
  scaleNoteNames,
  type ScaleKind,
  type TabEvent,
} from "../music/pentatonic";
import { FRETS, STRING_NAMES, freqOf } from "../music/theory";
import type { Store } from "../storage/progress";

const KINDS: { id: ScaleKind; label: string }[] = [
  { id: "minor", label: "Minor pentatonic" },
  { id: "major", label: "Major pentatonic" },
  { id: "blues", label: "Blues scale" },
];

type LabelMode = "fingers" | "notes" | "degrees";
const LABEL_MODES: [LabelMode, string][] = [["fingers", "Fingers"], ["notes", "Notes"], ["degrees", "Degrees"]];
const FULL_NECK = 0;

export function PentatonicView({ store, setStore, orientation, running }: { store: Store; setStore: SetStore; orientation: Orientation; running: boolean }) {
  const [kind, setKind] = useState<ScaleKind>("minor");
  const [keyId, setKeyId] = useState("A");
  const [positionId, setPositionId] = useState(1);
  const [wholeNeck, setWholeNeck] = useState(false);
  const [labels, setLabels] = useState<LabelMode>("fingers");
  const [practiceOn, setPracticeOn] = useState(false);
  const [step, setStep] = useState(0);
  const [sounding, setSounding] = useState<TabEvent | null>(null);
  const stepRef = useRef(-1);
  const { playing, run, stop } = useSequence();
  const { sound } = store.prefs;

  const key = keyById(kind, keyId);
  const positions = useMemo(() => positionsFor(key, kind), [key, kind]);
  const position = positions.find((item) => item.id === positionId) ?? positions[0];
  const line = useMemo(() => ascendingNotes(position), [position]);
  const loop = useMemo(() => roundTrip(line), [line]);
  const licks = useMemo(() => licksFor(position), [position]);
  const relative = kind === "major" ? relativeMinor(key) : relativeMajor(key);
  const frets = useMemo(() => {
    if (wholeNeck) return [...FRETS];
    const lo = Math.max(0, position.startFret - 1);
    const hi = Math.min(15, Math.max(...position.notes.map((note) => note.f)) + 1);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }, [position, wholeNeck]);

  useEffect(() => {
    stepRef.current = -1;
    setStep(0);
    stop();
    setSounding(null);
  }, [position, stop]);

  useEffect(() => {
    if (!practiceOn || !running) return;
    const off = metronome.onBeat(() => {
      stepRef.current = (stepRef.current + 1) % Math.max(1, loop.length);
      const note = loop[stepRef.current];
      setStep(stepRef.current);
      if (note && sound) pluck(note.s, note.f);
    });
    return () => {
      off();
    };
  }, [practiceOn, running, loop, sound]);

  const marks = useMemo(() => {
    const next: Marks = {};
    const labelFor = (pc: number, finger?: number) => {
      if (labels === "degrees") return degreeName(pc, key.rootPc);
      if (labels === "notes" || finger == null) return noteName(pc, key.spelling);
      return String(finger);
    };
    const notes: { s: number; f: number; pc: number; root: boolean; finger?: number }[] = wholeNeck ? fullNeckNotes(key, kind) : position.notes;
    notes.forEach((note) => {
      next[`${note.s}-${note.f}`] = { kind: note.root ? "root" : "highlight", label: labelFor(note.pc, note.finger) };
    });
    const active = playing && sounding ? sounding : practiceOn ? loop[step] : null;
    const hit = active ? next[`${active.s}-${active.f}`] : undefined;
    if (active && hit) next[`${active.s}-${active.f}`] = { ...hit, kind: "active" };
    return next;
  }, [position, wholeNeck, labels, key, kind, practiceOn, loop, step, playing, sounding]);

  const playNotes = (id: string, notes: TabEvent[], gap = 280) => {
    if (playing === id) {
      stop();
      setSounding(null);
      return;
    }
    const steps = notes.map((note, index) => ({
      ms: index * gap,
      fn: () => {
        setSounding(note);
        if (sound) pluckHz(freqOf(note.s, note.f), note.s < 2, note.tech === "bend" ? { bend: note.bend ?? 2, length: gap / 1000 * 1.6 } : {});
      },
    }));
    run(id, steps, notes.length * gap + 200);
  };

  const setBpm = (bpm: number) => {
    metronome.setBpm(bpm);
    setPrefs(setStore, { metroBpm: bpm });
  };

  const chooseKind = (next: ScaleKind) => {
    if (next === kind) return;
    if (next === "major") setKeyId(relativeMajor(key).id);
    else if (kind === "major") setKeyId(relativeMinor(key).id);
    setKind(next);
  };

  const preset = (nextKind: ScaleKind, id: string) => {
    setKind(nextKind);
    setKeyId(id);
  };

  const togglePractice = () => {
    stepRef.current = -1;
    setStep(0);
    setPracticeOn(!practiceOn);
    if (!practiceOn && !running) metronome.start();
  };

  const handFret = Math.max(1, position.startFret);
  const fingerRows = [1, 2, 3, 4].map((finger) => ({
    finger,
    frets: [...new Set(position.notes.filter((note) => note.finger === finger).map((note) => note.f))].sort((a, b) => a - b),
  }));
  const current = loop[step];
  const scaleName = kind === "blues" ? `${key.label.replace(" minor", "")} blues` : `${key.label} pentatonic`;
  const shownLabels = wholeNeck && labels === "fingers" ? "notes" : labels;

  return (
    <div className="library penta">
      <div className="row">
        <div>
          <p className="kicker">Pentatonic scales</p>
          <h1>Five notes, five boxes</h1>
        </div>
      </div>

      <ChipGroup label="Scale type" className="chips scale-kinds">
        {KINDS.map((item) => (
          <Chip key={item.id} on={kind === item.id} onClick={() => chooseKind(item.id)}>{item.label}</Chip>
        ))}
      </ChipGroup>

      <div className="key-picker">
        <label className="field-inline">
          <span>Key</span>
          <select value={key.id} onChange={(event) => setKeyId(event.target.value)}>
            {keysFor(kind).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <ChipGroup label="Favorite keys">
          <Chip on={kind === "minor" && key.id === "A"} onClick={() => preset("minor", "A")}>A minor</Chip>
          <Chip on={kind === "minor" && key.id === "E"} onClick={() => preset("minor", "E")}>E minor</Chip>
          <Chip on={kind === "major" && key.id === "G"} onClick={() => preset("major", "G")}>G major</Chip>
        </ChipGroup>
      </div>

      <ChipGroup label="Box positions" className="chips chip-scroll">
        {[...positions.map((item) => ({ id: item.id, name: item.name })), { id: FULL_NECK, name: "Whole neck" }].map((item) => (
          <Chip key={item.id} on={item.id === FULL_NECK ? wholeNeck : !wholeNeck && position.id === item.id} onClick={() => {
            setWholeNeck(item.id === FULL_NECK);
            if (item.id !== FULL_NECK) setPositionId(item.id);
          }}>
            {item.name}
          </Chip>
        ))}
      </ChipGroup>

      <section className={wholeNeck ? "penta-layout whole" : "penta-layout"}>
        <div className="neck-shell">
          <Fretboard
            orientation={orientation}
            frets={frets}
            spelling={key.spelling === "flats" ? "both" : "sharps"}
            showNotes="none"
            marks={marks}
            onTap={(s, f) => {
              if (sound) pluck(s, f);
            }}
          />
        </div>
        <article className="panel">
          <h2>{scaleName} · {wholeNeck ? "Whole neck" : position.name}</h2>
          <p className="stats">{scaleNoteNames(key, kind).join(" ")}. Relative {relative.label}.</p>
          <ChipGroup label="Labels on the neck">
            {LABEL_MODES.filter(([id]) => !(wholeNeck && id === "fingers")).map(([id, text]) => (
              <Chip key={id} on={shownLabels === id} onClick={() => setLabels(id)}>{text}</Chip>
            ))}
          </ChipGroup>
          <p>Gold notes are roots. Teal notes are the other scale tones.{shownLabels === "fingers" ? " The number on each note is the finger: 1 index, 2 middle, 3 ring, 4 pinky, 0 open." : ""}</p>
          {wholeNeck ? <p>Every box is a slice of this map. Follow the gold roots to find your way between positions. Playback below uses {position.name}.</p> : (
            <ul className="penta-fingers">
              {fingerRows.map((row) => (
                <li key={row.finger}>
                  Finger {row.finger}: {row.frets.length ? `fret ${row.frets.join(" and ")}` : `covers fret ${handFret + row.finger - 1}, ready even when this box has no note there`}
                </li>
              ))}
            </ul>
          )}
          <div className="chips">
            <button type="button" className="primary" onClick={() => playNotes("up", line)}>{playing === "up" ? "Stop" : "Play up"}</button>
            <button type="button" className="quiet" onClick={() => playNotes("down", line.slice().reverse())}>{playing === "down" ? "Stop" : "Play down"}</button>
          </div>
          <SoundHint on={sound} />
        </article>
      </section>

      <section className="panel">
        <h2>Practice with the metronome</h2>
        <p>Practice mode walks up and down the box, one note per beat, and plays each note if sound is on. Stay at a tempo for two clean passes, then raise it.</p>
        <ChipGroup label="Suggested tempos">
          {PRACTICE_BPMS.map((bpm) => (
            <Chip key={bpm} on={store.prefs.metroBpm === bpm} onClick={() => setBpm(bpm)}>{bpm} BPM</Chip>
          ))}
        </ChipGroup>
        <div className="chips spaced">
          <button type="button" className="primary" onClick={togglePractice}>{practiceOn ? "Stop practice" : "Start practice"}</button>
          <MetroButton className="quiet" play="Start metronome" stop="Pause metronome" />
        </div>
        {practiceOn ? <p className="stats">Beat note: {current ? `${noteName(current.pc, key.spelling)} · ${STRING_NAMES[current.s]} string · fret ${current.f} · ${current.finger ? `finger ${current.finger}` : "open"}` : "—"}</p> : null}
      </section>

      <section className="panel">
        <h2>Original licks for {position.name}</h2>
        {licks.map((lick) => (
          <article key={lick.id} className="penta-lick">
            <div className="row">
              <h3>{lick.title}</h3>
              <button type="button" className="quiet" aria-label={`${playing === lick.id ? "Stop" : "Play lick"}: ${lick.title}`} onClick={() => playNotes(lick.id, lick.events, 240)}>
                {playing === lick.id ? "Stop" : "Play lick"}
              </button>
            </div>
            <p>{lick.blurb}</p>
            <TabBlock className="tab" text={renderTab(lick.events)} label={`${lick.title} tab`} />
          </article>
        ))}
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
      </section>

      <section className="panel">
        <h2>What a pentatonic scale is</h2>
        <p>A pentatonic scale uses five notes instead of seven. The gaps make it hard to hit a sour note, which is why it is the first scale most rock players learn.</p>
        <p>The minor pentatonic is built from the root, flat 3rd, 4th, 5th, and flat 7th. A minor pentatonic is A C D E G. The major pentatonic is the root, 2nd, 3rd, 5th, and 6th. C major pentatonic is C D E G A.</p>
        <p>Those two scales use the same five notes. A minor pentatonic and C major pentatonic are relatives: same frets, different home note. E minor pentatonic is the same set of notes as G major pentatonic, which is why so many Guns N' Roses and Pearl Jam style solos sit in those keys.</p>
      </section>

      <section className="panel">
        <h2>Where these scales show up</h2>
        <p>Many classic rock solos, including Guns N' Roses and Pearl Jam styles, live in the minor pentatonic box 1. Players sit in one box, repeat a short phrase, then slide to the next box when the vocal or the chord change lifts.</p>
        <p>The major pentatonic sounds brighter and is common in country-tinged rock and in major-key choruses. The blues scale adds the flat 5th, the blue note, as a passing tone between the 4th and the 5th. Use it briefly, then land back on a pentatonic note.</p>
      </section>
    </div>
  );
}
