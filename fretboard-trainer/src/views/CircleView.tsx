import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Fretboard } from "../components/Fretboard";
import { pluck } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { CHORDS } from "../music/chords";
import {
  CIRCLE,
  PROGRESSIONS,
  diatonicChords,
  keysFor,
  neighbors,
  noteName,
  realize,
  scalePcs,
  soloFor,
  soloTab,
  transposeSolo,
  type SoloNote,
} from "../music/circle";
import { PATTERNS } from "../tabs/content";
import { pcOf } from "../music/theory";
import type { Store } from "../storage/progress";

type Panel = "circle" | "progressions";

function chordId(name: string): string | null {
  return CHORDS.find((chord) => chord.name === name)?.id ?? null;
}

function playChord(name: string, sound: boolean) {
  if (!sound) return;
  const shape = CHORDS.find((chord) => chord.name === name);
  if (shape) {
    shape.strings.forEach((string, index) => {
      if (string.fret == null) return;
      window.setTimeout(() => pluck(index, string.fret ?? 0), index * 36);
    });
    return;
  }
  const root = name.replace(/m|dim|7/g, "");
  void root;
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 7; f++) {
      if (pcOf(s, f) === pcOfName(name)) {
        window.setTimeout(() => pluck(s, f), s * 40);
        return;
      }
    }
  }
}

function pcOfName(name: string): number {
  const table: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const root = name.startsWith("Db") || name.startsWith("Eb") || name.startsWith("Gb") || name.startsWith("Ab") || name.startsWith("Bb") || name[1] === "#"
    ? name.slice(0, 2)
    : name.slice(0, 1);
  return table[root] ?? 0;
}

export function CircleView({
  store,
  setStore,
  orientation,
  beat,
  running,
  onToggleMetro,
  onOpenChord,
}: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  orientation: "horizontal" | "vertical";
  beat: number;
  running: boolean;
  onToggleMetro: () => void;
  onOpenChord: (id: string) => void;
}) {
  const [panel, setPanel] = useState<Panel>("circle");
  const [keyId, setKeyId] = useState("G");
  const [progressionId, setProgressionId] = useState(PROGRESSIONS[0].id);
  const [chordIndex, setChordIndex] = useState(0);
  const timers = useRef<number[]>([]);
  const beatCount = useRef(0);

  const progression = PROGRESSIONS.find((item) => item.id === progressionId) ?? PROGRESSIONS[0];
  const keys = keysFor(progression.mode);
  const activeKey = keys.includes(keyId) ? keyId : progression.defaultKey;
  const chords = realize(progression, activeKey);
  const solo = soloFor(progression.id);
  const soloNotes = transposeSolo(solo, progression.defaultKey, activeKey, progression.mode);
  const majorKey = CIRCLE.find((key) => key.major === keyId || key.minor === keyId)?.major ?? "G";
  const selected = CIRCLE.find((key) => key.major === majorKey) ?? CIRCLE[1];
  const near = neighbors(selected.major);
  const diatonic = diatonicChords(selected.major);
  const pattern = PATTERNS.find((item) => item.id === progression.pattern);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!running || panel !== "progressions") return;
    const off = metronome.onBeat(() => {
      const next = beatCount.current;
      beatCount.current += 1;
      const index = next % chords.length;
      setChordIndex(index);
      if (store.prefs.sound) playChord(chords[index].name, true);
    });
    return () => {
      off();
    };
  }, [running, panel, chords, store.prefs.sound]);

  const marks = useMemo(() => {
    const next: Record<string, { kind: "highlight" | "root"; label: string }> = {};
    const allowed = new Set(scalePcs(activeKey, solo.scale));
    const rootPc = scalePcs(activeKey, solo.scale)[0];
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= 12; f++) {
        const pc = pcOf(s, f);
        if (!allowed.has(pc)) continue;
        next[`${s}-${f}`] = { kind: pc === rootPc ? "root" : "highlight", label: noteName({ s, f, beat: 0 }, activeKey, solo.scale) };
      }
    }
    return next;
  }, [activeKey, solo.scale]);

  const playKeyChords = () => {
    if (!store.prefs.sound) return;
    diatonic.forEach((chord, index) => {
      timers.current.push(window.setTimeout(() => playChord(chord.name, true), index * 700));
    });
  };

  const playSolo = () => {
    clearTimers();
    if (!store.prefs.sound) return;
    const beatMs = (60 / store.prefs.metroBpm) * 1000;
    chords.forEach((chord, index) => {
      timers.current.push(window.setTimeout(() => playChord(chord.name, true), index * 4 * beatMs));
    });
    soloNotes.forEach((note: SoloNote) => {
      timers.current.push(window.setTimeout(() => pluck(note.s, note.f), note.beat * beatMs));
    });
  };

  const chooseProgression = (id: string) => {
    const next = PROGRESSIONS.find((item) => item.id === id) ?? PROGRESSIONS[0];
    setProgressionId(next.id);
    setKeyId(next.defaultKey);
    setChordIndex(0);
    beatCount.current = 0;
  };

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Circle of Fifths</p>
          <h1>Keys, progressions, and short solos</h1>
        </div>
      </div>
      <div className="chips" role="tablist" aria-label="Circle sections">
        <button type="button" className="chip" role="tab" aria-selected={panel === "circle"} aria-pressed={panel === "circle"} onClick={() => setPanel("circle")}>Circle</button>
        <button type="button" className="chip" role="tab" aria-selected={panel === "progressions"} aria-pressed={panel === "progressions"} onClick={() => setPanel("progressions")}>Progressions</button>
      </div>

      {panel === "circle" ? (
        <section className="circle-layout">
          <CircleWheel selected={selected.major} iv={near.iv.major} v={near.v.major} onPick={(major) => setKeyId(major)} />
          <article className="panel">
            <h2>{selected.major} major</h2>
            <p className="stats">{selected.signature}. Relative minor {selected.minor}.</p>
            <p>Neighbors: {near.iv.major} is IV, {near.v.major} is V. Those two keys, plus the relative minor, are the chords that most often sit beside {selected.major}.</p>
            <div className="diatonic">
              {diatonic.map((chord) => {
                const id = chordId(chord.name);
                return (
                  <span key={chord.roman} className="diatonic-item">
                    <button type="button" className="chip" onClick={() => playChord(chord.name, store.prefs.sound)}>
                      <b>{chord.roman}</b> {chord.name}
                    </button>
                    {id ? <button type="button" className="quiet" onClick={() => onOpenChord(id)}>Diagram</button> : null}
                  </span>
                );
              })}
            </div>
            <p>Start on the key you chose. The chords that sound settled together are I, IV, and V, plus the relative minor vi. Move one step around the circle to change key without a jump.</p>
            <button type="button" className="primary" onClick={playKeyChords}>Play the chords of {selected.major}</button>
          </article>
        </section>
      ) : (
        <section className="panel">
          <div className="chips">
            {PROGRESSIONS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={item.id === progression.id} onClick={() => chooseProgression(item.id)}>{item.name}</button>
            ))}
          </div>
          <h2>{progression.name}</h2>
          <p className="stats">{progression.numerals} · {progression.style}</p>
          <label className="stats">
            Key
            <select value={activeKey} onChange={(event) => { setKeyId(event.target.value); setChordIndex(0); beatCount.current = 0; }}>
              {keys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
          <div className="chips" aria-label="Keys on the circle">
            {CIRCLE.map((key) => {
              const value = progression.mode === "major" ? key.major : key.minor;
              return <button key={key.id} type="button" className="chip" aria-pressed={activeKey === value} onClick={() => { setKeyId(value); setChordIndex(0); }}>{value}</button>;
            })}
          </div>
          <div className="progression-chords">
            {chords.map((chord, index) => (
              <div key={`${chord.roman}-${index}`} className={index === chordIndex ? "prog-chord on" : "prog-chord"}>
                <b>{chord.name}</b>
                <span>{chord.roman}</span>
              </div>
            ))}
          </div>
          <p>Strumming: {pattern?.name}. {pattern?.note} Current metronome beat {running ? beat : "stopped"}.</p>
          <button type="button" className="primary" onClick={() => {
            metronome.meter = 4;
            setStore((prev) => ({ ...prev, prefs: { ...prev.prefs, metroMeter: 4 } }));
            beatCount.current = 0;
            setChordIndex(0);
            onToggleMetro();
          }}>{running ? "Stop metronome" : "Play with metronome"}</button>

          <h3>Simple solo</h3>
          <p className="stats">{solo.scale} in {activeKey}. Original beginner line, not a song transcription.</p>
          <p>{solo.tip}</p>
          <pre className="tab-block">{soloTab({ ...solo, notes: soloNotes }).join("\n")}</pre>
          <p className="stats">{soloNotes.map((note) => noteName(note, activeKey, solo.scale)).join(" · ")}</p>
          <div className="neck-shell chord-neck">
            <Fretboard
              orientation={orientation}
              frets={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
              spelling={store.prefs.spelling}
              showNotes="none"
              marks={marks}
              onTap={(s, f) => { if (store.prefs.sound) pluck(s, f); }}
            />
          </div>
          <button type="button" className="primary" onClick={playSolo}>Play solo</button>
        </section>
      )}
    </div>
  );
}

function CircleWheel({ selected, iv, v, onPick }: { selected: string; iv: string; v: string; onPick: (major: string) => void }) {
  const cx = 160;
  const cy = 160;
  return (
    <svg className="circle-wheel" viewBox="0 0 320 320" role="group" aria-label="Circle of fifths">
      {CIRCLE.map((key, index) => {
        const angle = ((index * 30 - 90) * Math.PI) / 180;
        const majorX = cx + Math.cos(angle) * 122;
        const majorY = cy + Math.sin(angle) * 122;
        const minorX = cx + Math.cos(angle) * 74;
        const minorY = cy + Math.sin(angle) * 74;
        const active = key.major === selected;
        const neighbor = key.major === iv || key.major === v;
        return (
          <g key={key.id}>
            <circle cx={majorX} cy={majorY} r="22" className={active ? "wheel-key on" : neighbor ? "wheel-key near" : "wheel-key"} />
            <text x={majorX} y={majorY + 4} textAnchor="middle" className="wheel-label">{key.major}</text>
            <circle cx={minorX} cy={minorY} r="16" className={active ? "wheel-minor on" : "wheel-minor"} onClick={() => onPick(key.major)} />
            <text x={minorX} y={minorY + 4} textAnchor="middle" className="wheel-minor-label">{key.minor}</text>
            <rect
              x={majorX - 24}
              y={majorY - 24}
              width="48"
              height="48"
              fill="transparent"
              role="button"
              tabIndex={0}
              aria-label={`${key.major} major, relative minor ${key.minor}`}
              aria-pressed={active}
              onClick={() => onPick(key.major)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onPick(key.major);
                }
              }}
            />
          </g>
        );
      })}
    </svg>
  );
}
