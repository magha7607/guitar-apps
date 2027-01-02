import { useEffect, useMemo, useRef, useState } from "react";
import { Fretboard, type Marks } from "../components/Fretboard";
import { Chip, ChipGroup, MetroButton, TabBlock, setTempo } from "../components/ui";
import { pluck } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { toggleMetronome, usePrefs, useSequence, type Orientation, type SetStore } from "../hooks";
import {
  PRACTICE_BPMS,
  ascendingNotes,
  degreeOf,
  fullNeck,
  keyById,
  keysFor,
  licksFor,
  noteName,
  positionsFor,
  relativeMajor,
  relativeMinor,
  renderTab,
  scaleNoteNames,
  upAndDown,
  type ScaleKind,
} from "../music/pentatonic";
import { STRING_NAMES } from "../music/theory";
import type { Store } from "../storage/progress";

const KINDS: { id: ScaleKind; label: string }[] = [
  { id: "minor", label: "Minor pentatonic" },
  { id: "major", label: "Major pentatonic" },
  { id: "blues", label: "Blues scale" },
];
type Labels = "fingers" | "notes" | "degrees";
const LABELS: { id: Labels; label: string }[] = [
  { id: "fingers", label: "Fingers" },
  { id: "notes", label: "Notes" },
  { id: "degrees", label: "Intervals" },
];

function parseInitial(initial?: string | null): { kind: ScaleKind; key: string } | null {
  const [kind, key] = (initial ?? "").split(":");
  const k = KINDS.find((item) => item.id === kind);
  return k && keysFor(k.id).some((item) => item.id === key) ? { kind: k.id, key } : null;
}

export function PentatonicView({ store, setStore, orientation, running, initial }: {
  store: Store;
  setStore: SetStore;
  orientation: Orientation;
  running: boolean;
  initial?: string | null;
}) {
  const setPrefs = usePrefs(setStore);
  const start = parseInitial(initial);
  const [kind, setKind] = useState<ScaleKind>(start?.kind ?? "minor");
  const [keyId, setKeyId] = useState(start?.key ?? "A");
  const [positionId, setPositionId] = useState(1);
  const [labels, setLabels] = useState<Labels>("fingers");
  const [practiceOn, setPracticeOn] = useState(false);
  const [step, setStep] = useState(-1);
  const stepRef = useRef(-1);
  const seq = useSequence(store.prefs.sound);
  const { stop } = seq;
  const key = keyById(kind, keyId);
  const positions = useMemo(() => positionsFor(key, kind), [key, kind]);
  const whole = positionId === 0;
  const position = useMemo(() => (whole ? fullNeck(key, kind) : positions.find((item) => item.id === positionId) ?? positions[0]), [whole, key, kind, positions, positionId]);
  const line = useMemo(() => (whole ? [] : ascendingNotes(position)), [position, whole]);
  const loop = useMemo(() => (whole ? [] : upAndDown(position)), [position, whole]);
  const licks = useMemo(() => (whole ? [] : licksFor(position)), [position, whole]);
  const relative = kind === "major" ? relativeMinor(key) : relativeMajor(key);
  const shown: Labels = whole && labels === "fingers" ? "notes" : labels;
  const frets = useMemo(() => {
    if (whole) return undefined;
    const lo = Math.max(0, position.startFret - 1);
    const hi = Math.min(15, Math.max(...position.notes.map((note) => note.f)) + 1);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }, [position, whole]);

  useEffect(() => {
    const next = parseInitial(initial);
    if (next) {
      setKind(next.kind);
      setKeyId(next.key);
    }
  }, [initial]);

  useEffect(() => {
    stop();
    stepRef.current = -1;
    setStep(-1);
  }, [position, stop]);

  useEffect(() => {
    if (!practiceOn || !running || !loop.length) return;
    const off = metronome.onBeat(() => {
      const next = (stepRef.current + 1) % loop.length;
      stepRef.current = next;
      setStep(next);
      if (store.prefs.sound) pluck(loop[next].s, loop[next].f);
    });
    return () => {
      off();
    };
  }, [practiceOn, running, loop, store.prefs.sound]);

  const active = seq.current ?? (practiceOn ? loop[step] : undefined);
  const marks = useMemo(() => {
    const next: Marks = {};
    position.notes.forEach((note) => {
      const label = shown === "fingers" ? String(note.finger) : shown === "notes" ? noteName(note.pc, key.spelling) : degreeOf(note.pc, key.rootPc);
      const on = active && active.s === note.s && active.f === note.f;
      next[`${note.s}-${note.f}`] = { kind: on ? "active" : note.root ? "root" : note.blue ? "blue" : "highlight", label };
    });
    return next;
  }, [position, active, shown, key]);

  const playNotes = (id: string, notes: { s: number; f: number }[]) => {
    if (seq.playing === id) return seq.stop();
    const gap = 30000 / store.prefs.metroBpm;
    seq.play(id, notes.map((n, i) => ({ s: n.s, f: n.f, ms: i * gap })));
  };

  const chooseKind = (next: ScaleKind) => {
    if (next === kind) return;
    if (next === "major") setKeyId(relativeMajor(key).id);
    else if (kind === "major") setKeyId(relativeMinor(key).id);
    setKind(next);
  };

  const togglePractice = () => {
    stepRef.current = -1;
    setStep(-1);
    if (!practiceOn && !running) toggleMetronome();
    setPracticeOn(!practiceOn);
  };

  const fingerRows = [1, 2, 3, 4].map((finger) => ({
    finger,
    frets: [...new Set(position.notes.filter((note) => note.finger === finger).map((note) => note.f))].sort((a, b) => a - b),
  }));
  const beatNote = loop[step];

  return (
    <div className="library penta">
      <div className="row">
        <div>
          <p className="kicker">Pentatonic scales</p>
          <h1>Five notes, five boxes</h1>
        </div>
      </div>

      <ChipGroup label="Scale type" scroll>
        {KINDS.map((item) => <Chip key={item.id} on={kind === item.id} onClick={() => chooseKind(item.id)}>{item.label}</Chip>)}
      </ChipGroup>

      <div className="penta-pickers">
        <label className="stats">Key
          <select value={key.id} onChange={(e) => setKeyId(e.target.value)}>
            {keysFor(kind).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <ChipGroup label="Favorite keys" scroll>
          {([["minor", "A", "A minor"], ["minor", "E", "E minor"], ["major", "G", "G major"]] as const).map(([k, id, text]) => (
            <Chip key={text} on={(k === "major" ? kind === "major" : kind !== "major") && key.id === id} onClick={() => { setKind(k === "minor" && kind === "blues" ? "blues" : k); setKeyId(id); }}>{text}</Chip>
          ))}
        </ChipGroup>
      </div>

      <ChipGroup label="Box positions" scroll>
        {positions.map((item) => <Chip key={item.id} on={position.id === item.id} onClick={() => setPositionId(item.id)}>{item.name}</Chip>)}
        <Chip on={whole} onClick={() => { setPositionId(0); setPracticeOn(false); }}>Whole neck</Chip>
      </ChipGroup>

      <section className="penta-layout">
        <div className={`neck-shell ${whole && orientation === "vertical" ? "tall" : ""}`}>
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
          <h2>{key.label}{kind === "blues" ? " blues" : ""} · {position.name}</h2>
          <p className="stats">{scaleNoteNames(key, kind).join(" ")} · relative {relative.label}</p>
          <ChipGroup label="Labels on the neck">
            {LABELS.filter((l) => !(whole && l.id === "fingers")).map((l) => <Chip key={l.id} on={shown === l.id} onClick={() => setLabels(l.id)}>{l.label}</Chip>)}
          </ChipGroup>
          {whole ? (
            <p className="spaced">Every scale tone from the open strings to fret 15. Gold notes are roots. Use this map to see how the five boxes overlap.</p>
          ) : (
            <>
              <div className="chips spaced">
                <button type="button" className="primary" onClick={() => playNotes("up", line)}>{seq.playing === "up" ? "Stop" : "Play up"}</button>
                <button type="button" className="quiet" onClick={() => playNotes("down", line.slice().reverse())}>{seq.playing === "down" ? "Stop" : "Play down"}</button>
                <button type="button" className="quiet" aria-pressed={practiceOn} onClick={togglePractice}>{practiceOn ? "Stop practice" : "Practice in time"}</button>
              </div>
              {practiceOn ? (
                <p className="stats" aria-live="off">
                  {!running ? "Start the metronome to continue." : beatNote ? `${noteName(beatNote.pc, key.spelling)} · ${STRING_NAMES[beatNote.s]} string · fret ${beatNote.f} · ${beatNote.finger ? `finger ${beatNote.finger}` : "open"}` : "Get ready…"}
                </p>
              ) : null}
              <p>Gold notes are roots. Teal notes are the other scale tones.{kind === "blues" ? " Blue notes are the flat 5th; pass through them." : ""} Fingers: 1 index, 2 middle, 3 ring, 4 pinky.</p>
              <ul className="penta-fingers">
                {fingerRows.map((row) => (
                  <li key={row.finger}>
                    Finger {row.finger}: {row.frets.length ? `fret ${row.frets.join(" and ")}` : "resting in this box"}
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
      </section>

      <section className="panel">
        <h2>Tempo</h2>
        <p>Practice in time lights one note per click, up the box and back down. Play two clean passes before you raise the tempo.</p>
        <div className="chips">
          {PRACTICE_BPMS.map((bpm) => <Chip key={bpm} on={store.prefs.metroBpm === bpm} onClick={() => setTempo(setPrefs, bpm)}>{bpm} BPM</Chip>)}
          <MetroButton />
        </div>
      </section>

      {licks.length ? (
        <section className="panel">
          <h2>Original licks for {position.name}</h2>
          {licks.map((lick) => (
            <article key={lick.id} className="penta-lick">
              <div className="row">
                <h3>{lick.title}</h3>
                <button type="button" className="quiet" aria-label={`${seq.playing === lick.id ? "Stop" : "Play lick"} ${lick.title}`} onClick={() => playNotes(lick.id, lick.events)}>{seq.playing === lick.id ? "Stop" : "Play lick"}</button>
              </div>
              <p>{lick.blurb}</p>
              <TabBlock text={renderTab(lick.events)} label={`${lick.title} tab`} />
            </article>
          ))}
        </section>
      ) : null}

      <details className="panel">
        <summary><h2>What a pentatonic scale is</h2></summary>
        <p>A pentatonic scale uses five notes instead of seven. The gaps make it hard to hit a sour note, which is why it is the first scale most rock players learn.</p>
        <p>The minor pentatonic is built from the root, flat 3rd, 4th, 5th, and flat 7th. A minor pentatonic is A C D E G. The major pentatonic is the root, 2nd, 3rd, 5th, and 6th. C major pentatonic is C D E G A.</p>
        <p>Those two scales use the same five notes. A minor pentatonic and C major pentatonic are relatives: same frets, different home note. E minor pentatonic is the same set of notes as G major pentatonic, which is why so many Guns N' Roses and Pearl Jam style solos sit in those keys.</p>
      </details>

      <details className="panel">
        <summary><h2>How to play them</h2></summary>
        <ol className="penta-steps">
          <li>Start with position 1. Put finger 1 on the lowest fret of the box and keep one finger per fret.</li>
          <li>Use alternate picking: down, up, down, up. Do not pick every note down.</li>
          <li>Play the box ascending, then descending, without stopping between the two directions.</li>
          <li>Say the finger number as you play. If a note is a stretch, keep the hand still and reach with that one finger.</li>
          <li>Connect to the next position by sliding the finger that is already down, usually on the G or B string, into the first note of the next box.</li>
          <li>Practice with the metronome. Stay at a tempo until every note is even, then move up.</li>
        </ol>
      </details>

      <details className="panel">
        <summary><h2>Where these scales show up</h2></summary>
        <p>Many classic rock solos, including Guns N' Roses and Pearl Jam styles, live in the minor pentatonic box 1. Players sit in one box, repeat a short phrase, then slide to the next box when the vocal or the chord change lifts.</p>
        <p>The major pentatonic sounds brighter and is common in country-tinged rock and in major-key choruses. The blues scale adds the flat 5th, the blue note, as a passing tone between the 4th and the 5th. Use it briefly, then land back on a pentatonic note.</p>
      </details>
    </div>
  );
}
