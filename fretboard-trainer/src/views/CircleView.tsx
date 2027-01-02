import { useEffect, useMemo, useRef, useState } from "react";
import { setPrefs, useSequence, type Orientation, type SetStore } from "../app/hooks";
import { BeatText, Chip, ChipGroup, MetroButton, SoundHint, TabBlock } from "../components/Controls";
import { Fretboard, type Marks } from "../components/Fretboard";
import { pluck, strumFrets } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { chordForName } from "../music/chords";
import {
  CIRCLE,
  PROGRESSIONS,
  chordIndexAtBeat,
  diatonicChords,
  keysFor,
  neighbors,
  noteName,
  realize,
  scaleBoxFrets,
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

function playChord(name: string, sound: boolean, gain?: number) {
  if (!sound) return;
  const shape = chordForName(name);
  if (shape) strumFrets(shape.strings.map((string) => string.fret), { gain });
}

export function CircleView({ store, setStore, orientation, running, onOpenChord }: {
  store: Store;
  setStore: SetStore;
  orientation: Orientation;
  running: boolean;
  onOpenChord: (id: string) => void;
}) {
  const [panel, setPanel] = useState<Panel>("circle");
  const [keyId, setKeyId] = useState("G");
  const [progressionId, setProgressionId] = useState(PROGRESSIONS[0].id);
  const [chordIndex, setChordIndex] = useState(0);
  const [sounding, setSounding] = useState<SoloNote | null>(null);
  const { playing, run, stop } = useSequence();
  const { sound } = store.prefs;
  const beatCount = useRef(0);

  const progression = PROGRESSIONS.find((item) => item.id === progressionId) ?? PROGRESSIONS[0];
  const keys = keysFor(progression.mode);
  const activeKey = keys.includes(keyId) ? keyId : progression.defaultKey;
  const chords = useMemo(() => realize(progression, activeKey), [progression, activeKey]);
  const solo = soloFor(progression.id);
  const soloNotes = useMemo(() => transposeSolo(solo, progression.defaultKey, activeKey, progression.mode), [solo, progression, activeKey]);
  const boxFrets = useMemo(() => scaleBoxFrets(soloNotes), [soloNotes]);
  const majorKey = CIRCLE.find((key) => key.major === keyId || key.minor === keyId)?.major ?? "G";
  const selected = CIRCLE.find((key) => key.major === majorKey) ?? CIRCLE[1];
  const near = neighbors(selected.major);
  const diatonic = diatonicChords(selected.major);
  const pattern = PATTERNS.find((item) => item.id === progression.pattern);

  useEffect(() => {
    if (!running || panel !== "progressions") return;
    const off = metronome.onBeat(() => {
      const next = beatCount.current;
      beatCount.current += 1;
      const index = chordIndexAtBeat(chords, next);
      setChordIndex(index);
      if (next % 4 === 0 && store.prefs.sound) playChord(chords[index].name, true);
    });
    return () => {
      off();
    };
  }, [running, panel, chords, store.prefs.sound]);

  const marks = useMemo(() => {
    const next: Marks = {};
    const allowed = new Set(scalePcs(activeKey, solo.scale));
    const rootPc = scalePcs(activeKey, solo.scale)[0];
    for (let s = 0; s < 6; s++) {
      for (const f of boxFrets) {
        const pc = pcOf(s, f);
        if (!allowed.has(pc)) continue;
        next[`${s}-${f}`] = { kind: pc === rootPc ? "root" : "highlight", label: noteName({ s, f, beat: 0 }, activeKey, solo.scale) };
      }
    }
    if (playing === "solo" && sounding) {
      const id = `${sounding.s}-${sounding.f}`;
      next[id] = { kind: "active", label: next[id]?.label ?? noteName(sounding, activeKey, solo.scale) };
    }
    return next;
  }, [activeKey, solo.scale, boxFrets, playing, sounding]);

  const playKeyChords = () => {
    if (playing === "key") return stop();
    if (!sound) return;
    run("key", diatonic.map((chord, index) => ({ ms: index * 700, fn: () => playChord(chord.name, true) })), diatonic.length * 700);
  };

  const playSolo = () => {
    if (playing === "solo") return stop();
    const beatMs = (60 / store.prefs.metroBpm) * 1000;
    const soloBeats = Math.max(...soloNotes.map((note) => note.beat)) + 1;
    const steps: { ms: number; fn: () => void }[] = [];
    for (let bar = 0; bar < Math.ceil(soloBeats / 4); bar++) {
      const index = chordIndexAtBeat(chords, bar * 4);
      steps.push({ ms: bar * 4 * beatMs, fn: () => { setChordIndex(index); playChord(chords[index].name, sound, 0.35); } });
    }
    soloNotes.forEach((note) => {
      steps.push({ ms: note.beat * beatMs, fn: () => { setSounding(note); if (sound) pluck(note.s, note.f); } });
    });
    run("solo", steps, soloBeats * beatMs);
  };

  const restart = () => {
    stop();
    setSounding(null);
    setChordIndex(0);
    beatCount.current = 0;
  };

  const chooseKey = (value: string) => {
    setKeyId(value);
    restart();
  };

  const choosePanel = (next: Panel) => {
    stop();
    setPanel(next);
  };

  const chooseProgression = (id: string) => {
    const next = PROGRESSIONS.find((item) => item.id === id) ?? PROGRESSIONS[0];
    setProgressionId(next.id);
    setKeyId(next.defaultKey);
    restart();
  };

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Circle of Fifths</p>
          <h1>Keys, progressions, and short solos</h1>
        </div>
      </div>
      <ChipGroup label="Circle sections">
        <Chip on={panel === "circle"} onClick={() => choosePanel("circle")}>Circle</Chip>
        <Chip on={panel === "progressions"} onClick={() => choosePanel("progressions")}>Progressions</Chip>
      </ChipGroup>
      <SoundHint on={sound} />

      {panel === "circle" ? (
        <section className="circle-layout">
          <CircleWheel selected={selected.major} iv={near.iv.major} v={near.v.major} onPick={(major) => { stop(); setKeyId(major); }} />
          <article className="panel">
            <h2>{selected.major} major</h2>
            <p className="stats">{selected.signature}. Relative minor {selected.minor}.</p>
            <p>Neighbors: {near.iv.major} is IV, {near.v.major} is V. Those two keys, plus the relative minor, are the chords that most often sit beside {selected.major}.</p>
            <div className="diatonic">
              {diatonic.map((chord) => (
                  <span key={chord.roman} className="diatonic-item">
                    <button type="button" className="chip" onClick={() => playChord(chord.name, store.prefs.sound)}>
                      <b>{chord.roman}</b> {chord.name}
                    </button>
                    <button type="button" className="quiet" aria-label={`Diagram for ${chord.name}`} onClick={() => onOpenChord(chord.name)}>Diagram</button>
                  </span>
              ))}
            </div>
            <p>Start on the key you chose. The chords that sound settled together are I, IV, and V, plus the relative minor vi. Move one step around the circle to change key without a jump.</p>
            <button type="button" className="primary" onClick={playKeyChords}>{playing === "key" ? "Stop" : `Play the chords of ${selected.major}`}</button>
          </article>
        </section>
      ) : (
        <section className="panel">
          <ChipGroup label="Progressions">
            {PROGRESSIONS.map((item) => (
              <Chip key={item.id} on={item.id === progression.id} onClick={() => chooseProgression(item.id)}>{item.name}</Chip>
            ))}
          </ChipGroup>
          <h2>{progression.name}</h2>
          <p className="stats">{progression.numerals} · {progression.style}</p>
          <label className="field-inline">
            <span>Key</span>
            <select value={activeKey} onChange={(event) => chooseKey(event.target.value)}>
              {keys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
          <ChipGroup label="Keys on the circle" className="chips chip-scroll">
            {CIRCLE.map((key) => {
              const value = progression.mode === "major" ? key.major : key.minor;
              return <Chip key={key.id} on={activeKey === value} onClick={() => chooseKey(value)}>{value}</Chip>;
            })}
          </ChipGroup>
          <div className="progression-chords">
            {chords.map((chord, index) => (
              <button key={`${chord.roman}-${index}`} type="button" className={index === chordIndex ? "prog-chord on" : "prog-chord"} aria-current={index === chordIndex ? "step" : undefined} onClick={() => { setChordIndex(index); playChord(chord.name, sound); }}>
                <b>{chord.name}</b>
                <span>{chord.roman}</span>
              </button>
            ))}
          </div>
          <p>Strumming: {pattern?.name}. {pattern?.note} <BeatText /></p>
          <MetroButton before={() => {
            metronome.meter = 4;
            setPrefs(setStore, { metroMeter: 4 });
            restart();
          }} />

          <h3>Simple solo</h3>
          <p className="stats">{solo.scale} in {activeKey}. Original beginner line, not a song transcription.</p>
          <p>{solo.tip}</p>
          <TabBlock text={soloTab({ ...solo, notes: soloNotes }).join("\n")} label={`${progression.name} solo tab`} />
          <p className="stats">{soloNotes.map((note) => noteName(note, activeKey, solo.scale)).join(" · ")}</p>
          <div className="neck-shell chord-neck">
            <Fretboard
              orientation={orientation}
              frets={boxFrets}
              spelling={store.prefs.spelling}
              showNotes="none"
              marks={marks}
              onTap={(s, f) => { if (store.prefs.sound) pluck(s, f); }}
            />
          </div>
          <button type="button" className="primary" onClick={playSolo}>{playing === "solo" ? "Stop solo" : "Play solo"}</button>
        </section>
      )}
    </div>
  );
}

function CircleWheel({ selected, iv, v, onPick }: { selected: string; iv: string; v: string; onPick: (major: string) => void }) {
  const cx = 180;
  const cy = 180;
  return (
    <svg className="circle-wheel" viewBox="0 0 360 360" role="group" aria-label="Circle of fifths">
      {CIRCLE.map((key, index) => {
        const angle = ((index * 30 - 90) * Math.PI) / 180;
        const majorX = cx + Math.cos(angle) * 142;
        const majorY = cy + Math.sin(angle) * 142;
        const minorX = cx + Math.cos(angle) * 92;
        const minorY = cy + Math.sin(angle) * 92;
        const active = key.major === selected;
        const neighbor = key.major === iv || key.major === v;
        return (
          <g key={key.id}>
            <circle cx={majorX} cy={majorY} r="22" className={active ? "wheel-key on" : neighbor ? "wheel-key near" : "wheel-key"} />
            <text x={majorX} y={majorY + 5} textAnchor="middle" className={active ? "wheel-label on" : "wheel-label"} aria-hidden="true">{key.major}</text>
            <circle cx={minorX} cy={minorY} r="18" className={active ? "wheel-minor on" : "wheel-minor"} />
            <text x={minorX} y={minorY + 4} textAnchor="middle" className={active ? "wheel-minor-label on" : "wheel-minor-label"} aria-hidden="true">{key.minor}</text>
            <rect
              x={majorX - 22}
              y={majorY - 22}
              width="44"
              height="44"
              fill="transparent"
              rx="22"
              className="wheel-hit"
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
            <rect
              x={minorX - 18}
              y={minorY - 18}
              width="36"
              height="36"
              fill="transparent"
              rx="22"
              className="wheel-hit"
              role="button"
              tabIndex={0}
              aria-label={`${key.minor}, relative minor of ${key.major}`}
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
