import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Fretboard } from "../components/Fretboard";
import { Chip, ChipGroup, MetroButton, TabBlock, TempoStepper } from "../components/ui";
import { pluck, strum } from "../audio/engine";
import { useBeat, usePrefs } from "../hooks";
import { metronome } from "../audio/metronome";
import { chordForName } from "../music/chords";
import {
  CIRCLE,
  PROGRESSIONS,
  chordIndexAtBeat,
  isChordStart,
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

function playChord(name: string, sound: boolean) {
  if (!sound) return;
  const shape = chordForName(name);
  if (!shape) return;
  strum(shape.strings.map((string) => string.fret));
}

export function CircleView({
  store,
  setStore,
  orientation,
  running,
  onOpenChord,
}: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  orientation: "horizontal" | "vertical";
  running: boolean;
  onOpenChord: (id: string) => void;
}) {
  const [panel, setPanel] = useState<Panel>("circle");
  const [keyId, setKeyId] = useState("G");
  const [progressionId, setProgressionId] = useState(PROGRESSIONS[0].id);
  const [chordIndex, setChordIndex] = useState(0);
  const setPrefs = usePrefs(setStore);
  const [playing, setPlaying] = useState(false);
  const timers = useRef<number[]>([]);
  const beatCount = useRef(0);

  const progression = PROGRESSIONS.find((item) => item.id === progressionId) ?? PROGRESSIONS[0];
  const keys = keysFor(progression.mode);
  // Carry the chosen key across, switching to its relative when the mode differs.
  const entry = CIRCLE.find((key) => key.major === keyId || key.minor === keyId);
  const activeKey = keys.includes(keyId) ? keyId : entry ? entry[progression.mode] : progression.defaultKey;
  const chords = useMemo(() => realize(progression, activeKey), [progression, activeKey]);
  const solo = soloFor(progression.id);
  const soloNotes = useMemo(() => transposeSolo(solo, progression.defaultKey, activeKey, progression.mode), [solo, progression, activeKey]);
  const boxFrets = useMemo(() => scaleBoxFrets(soloNotes), [soloNotes]);
  const majorKey = CIRCLE.find((key) => key.major === keyId || key.minor === keyId)?.major ?? "G";
  const selected = CIRCLE.find((key) => key.major === majorKey) ?? CIRCLE[1];
  const near = neighbors(selected.major);
  const diatonic = diatonicChords(selected.major);
  const pattern = PATTERNS.find((item) => item.id === progression.pattern);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setPlaying(false);
  };
  const finishAt = (ms: number) => {
    setPlaying(true);
    timers.current.push(window.setTimeout(() => setPlaying(false), ms));
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!running || panel !== "progressions") return;
    const off = metronome.onBeat((b) => {
      // Wait for a downbeat so chords line up with the accent.
      if (beatCount.current === 0 && b !== 1) return;
      const next = beatCount.current;
      beatCount.current += 1;
      const index = chordIndexAtBeat(chords, next);
      setChordIndex(index);
      if (isChordStart(chords, next) && store.prefs.sound) playChord(chords[index].name, true);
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
      for (const f of boxFrets) {
        const pc = pcOf(s, f);
        if (!allowed.has(pc)) continue;
        next[`${s}-${f}`] = { kind: pc === rootPc ? "root" : "highlight", label: noteName({ s, f, beat: 0 }, activeKey, solo.scale) };
      }
    }
    return next;
  }, [activeKey, solo.scale, boxFrets]);

  const playKeyChords = () => {
    const was = playing;
    clearTimers();
    if (was || !store.prefs.sound) return;
    finishAt(diatonic.length * 700);
    diatonic.forEach((chord, index) => {
      timers.current.push(window.setTimeout(() => playChord(chord.name, true), index * 700));
    });
  };

  const playSolo = () => {
    const was = playing;
    clearTimers();
    if (was || !store.prefs.sound) return;
    const beatMs = (60 / store.prefs.metroBpm) * 1000;
    const soloBeats = Math.max(...soloNotes.map((note) => note.beat)) + 1;
    const bars = Math.ceil(soloBeats / 4);
    finishAt(bars * 4 * beatMs);
    for (let bar = 0; bar < bars; bar++) {
      if (!isChordStart(chords, bar * 4)) continue;
      const chord = chords[chordIndexAtBeat(chords, bar * 4)];
      timers.current.push(window.setTimeout(() => playChord(chord.name, true), bar * 4 * beatMs));
    }
    soloNotes.forEach((note: SoloNote) => {
      timers.current.push(window.setTimeout(() => pluck(note.s, note.f), note.beat * beatMs));
    });
  };

  const pickKey = (id: string) => {
    clearTimers();
    setKeyId(id);
    setChordIndex(0);
    beatCount.current = 0;
  };

  const chooseProgression = (id: string) => {
    clearTimers();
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
      <ChipGroup label="Circle sections">
        <Chip on={panel === "circle"} onClick={() => { clearTimers(); setPanel("circle"); }}>Circle</Chip>
        <Chip on={panel === "progressions"} onClick={() => { clearTimers(); beatCount.current = 0; setPanel("progressions"); }}>Progressions</Chip>
      </ChipGroup>

      {panel === "circle" ? (
        <section className="circle-layout">
          <CircleWheel selected={selected.major} iv={near.iv.major} v={near.v.major} onPick={pickKey} />
          <article className="panel">
            <h2>{selected.major} major</h2>
            <p className="stats">{selected.signature}. Relative minor {selected.minor}.</p>
            <p>Neighbors: {near.iv.major} is IV, {near.v.major} is V. Those two keys, plus the relative minor, are the chords that most often sit beside {selected.major}.</p>
            <div className="diatonic">
              {diatonic.map((chord) => (
                  <span key={chord.roman} className="diatonic-item">
                    <button type="button" className="chip" aria-label={`Play ${chord.name}, ${chord.roman}`} onClick={() => playChord(chord.name, store.prefs.sound)}>
                      <b>{chord.roman}</b> {chord.name}
                    </button>
                    <button type="button" className="quiet" aria-label={`${chord.name} diagram`} onClick={() => onOpenChord(chord.name)}>Diagram</button>
                  </span>
              ))}
            </div>
            <p>Start on the key you chose. The chords that sound settled together are I, IV, and V, plus the relative minor vi. Move one step around the circle to change key without a jump.</p>
            <button type="button" className="primary" disabled={!store.prefs.sound} onClick={playKeyChords}>{playing ? "Stop" : `Play the chords of ${selected.major}`}</button>
          </article>
        </section>
      ) : (
        <section className="panel">
          <ChipGroup label="Progressions" scroll>
            {PROGRESSIONS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={item.id === progression.id} onClick={() => chooseProgression(item.id)}>{item.name}</button>
            ))}
          </ChipGroup>
          <h2 className="spaced">{progression.name}</h2>
          <p className="stats">{progression.numerals} · {progression.style}</p>
          <label className="stats">
            Key
            <select value={activeKey} onChange={(event) => pickKey(event.target.value)}>
              {keys.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
          <div className="chips desktop-only spaced" role="group" aria-label="Keys on the circle">
            {CIRCLE.map((key) => {
              const value = progression.mode === "major" ? key.major : key.minor;
              return <button key={key.id} type="button" className="chip" aria-pressed={activeKey === value} onClick={() => pickKey(value)}>{value}</button>;
            })}
          </div>
          <div className="progression-chords">
            {chords.map((chord, index) => (
              <button key={`${chord.roman}-${index}`} type="button" className={index === chordIndex ? "prog-chord on" : "prog-chord"} aria-current={index === chordIndex ? "step" : undefined} onClick={() => { setChordIndex(index); playChord(chord.name, store.prefs.sound); }}>
                <b>{chord.name}</b>
                <span>{chord.roman}{chord.bars > 1 ? ` · ${chord.bars} bars` : ""}</span>
              </button>
            ))}
          </div>
          <p>Strumming: {pattern?.name}. {pattern?.note} <BeatNote running={running} /></p>
          <div className="chips">
            <MetroButton primary start="Play with metronome" stop="Stop metronome" before={() => {
              metronome.meter = 4;
              setPrefs({ metroMeter: 4 });
              beatCount.current = 0;
              setChordIndex(0);
            }} />
            <TempoStepper bpm={store.prefs.metroBpm} setStore={setStore} />
          </div>

          <h3>Solo over the changes</h3>
          <p className="stats">{solo.scale} in {activeKey}. An original line written for this app.</p>
          <p>{solo.tip}</p>
          <TabBlock text={soloTab({ ...solo, notes: soloNotes }).join("\n")} label="Solo tab" />
          <p className="stats spaced">{soloNotes.map((note) => noteName(note, activeKey, solo.scale)).join(" · ")}</p>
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
          <button type="button" className="primary spaced" disabled={!store.prefs.sound} onClick={playSolo}>{playing ? "Stop" : "Play solo"}</button>
        </section>
      )}
    </div>
  );
}

function BeatNote({ running }: { running: boolean }) {
  const beat = useBeat();
  return running && beat ? <span aria-hidden="true">Beat {beat}.</span> : null;
}

function CircleWheel({ selected, iv, v, onPick }: { selected: string; iv: string; v: string; onPick: (major: string) => void }) {
  const cx = 180;
  const cy = 180;
  return (
    <svg className="circle-wheel" viewBox="0 0 360 360" role="group" aria-label="Circle of fifths">
      <text x={cx} y={cy + 4} textAnchor="middle" className="wheel-center" aria-hidden="true">{selected}</text>
      <text x={cx} y={cy + 24} textAnchor="middle" className="wheel-sub" aria-hidden="true">major</text>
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
            <text aria-hidden="true" x={majorX} y={majorY + 4} textAnchor="middle" className="wheel-label">{key.major}</text>
            <circle cx={minorX} cy={minorY} r="17" className={active ? "wheel-minor on" : "wheel-minor"} />
            <text aria-hidden="true" x={minorX} y={minorY + 4} textAnchor="middle" className="wheel-minor-label">{key.minor}</text>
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
            {/* Pointer shortcut only; the outer key selects the same pair. */}
            <circle cx={minorX} cy={minorY} r="22" fill="transparent" aria-hidden="true" onClick={() => onPick(key.major)} />
          </g>
        );
      })}
    </svg>
  );
}
