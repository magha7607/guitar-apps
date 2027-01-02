"use client";

import { useMemo, useRef, useState } from "react";
import { Fretboard, type Mark } from "@/components/Fretboard";
import type { Update } from "@/components/LessonPlayer";
import { Bar, plural } from "@/components/basics";
import { Beats, PlayButton, TempoControl, useMetronome } from "@/components/ui";
import { playMidi, setMetronome } from "@/lib/audio";
import { sequence, type Lesson } from "@/lib/exercises";
import { KEY_NAMES, SCALES, ascendingMidis, degreeOf, rootFret, scaleById, scaleSpots, spell } from "@/lib/harmony";
import { DRILLS, buildDrill } from "@/lib/intermediate";
import { addXp, todayStamp, weakNotes, type Progress } from "@/lib/progress";
import { fretboardDrill, reviewLesson } from "@/lib/session";
import { SUBDIVISIONS, TEMPO_DRILLS, clampBpm, ladderBpm, tapTempo } from "@/lib/tempo";
import { STRING_LABELS, STRING_SHORT, midiAt, pitchClass, spotLabel } from "@/lib/theory";

export const TEMPO_XP = 20;
const LADDER_BARS = 4;
const LADDER_STEP = 4;

export default function PracticeView({ progress, today, update, onOpen }: { progress: Progress; today: string; update: Update; onOpen: (l: Lesson) => void }) {
  const weak = weakNotes(progress.noteStats, today);
  const [strings, setStrings] = useState([0, 1, 2, 3, 4, 5]);
  const [naturals, setNaturals] = useState(false);

  return (
    <div className="stack-lg">
      <h1 className="view-title">Practice</h1>
      <section className="card" aria-labelledby="review-h">
        <h2 id="review-h">Review weak notes</h2>
        <p className="muted small">Notes you miss come back here. Each correct review pushes the next one further out.</p>
        {weak.length > 0 ? (
          <>
            <p><strong>{plural(weak.length, "note")}</strong> {weak.length === 1 ? "is" : "are"} due.</p>
            <ul className="chips">
              {weak.slice(0, 6).map((k) => {
                const [string, fret] = k.split(":").map(Number);
                return <li key={k}>{spotLabel({ string, fret })}</li>;
              })}
              {weak.length > 6 && <li>+{weak.length - 6} more</li>}
            </ul>
            <button className="primary" onClick={() => onOpen(reviewLesson(weak, Date.now()))}>Start review</button>
          </>
        ) : (
          <p className="note">Nothing due right now. Notes you miss in lessons will show up here.</p>
        )}
      </section>

      <section aria-labelledby="drills-h">
        <h2 id="drills-h">Skill drills</h2>
        <p className="muted small">Ten fresh questions each time, with no hearts to lose.</p>
        <ul className="drill-list">
          {DRILLS.map((d) => (
            <li key={d.id}>
              <button className="drill" onClick={() => onOpen(buildDrill(d.id, Date.now()))}>
                <span><strong>{d.title}</strong><span className="muted small">{d.detail}</span></span>
                <span aria-hidden="true">›</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="fb-h">
        <h2 id="fb-h">Custom fretboard drill</h2>
        <fieldset>
          <legend>Strings</legend>
          <div className="toggles six">
            {STRING_SHORT.map((s, i) => (
              <button key={i} aria-pressed={strings.includes(i)} aria-label={`${STRING_LABELS[i]} string`}
                onClick={() => setStrings((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort()))}>{s}</button>
            ))}
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" checked={naturals} onChange={(e) => setNaturals(e.target.checked)} /> Natural notes only</label>
        <button className="primary" disabled={strings.length === 0} onClick={() => onOpen(fretboardDrill(strings, naturals, Date.now()))}>
          {strings.length ? "Start fretboard drill" : "Pick at least one string"}
        </button>
      </section>

      <TempoTrainer progress={progress} update={update} />
      <Explorer soundOn={progress.soundOn} />
    </div>
  );
}

function TempoTrainer({ progress, update }: { progress: Progress; update: Update }) {
  const tempos = progress.extras.tempos;
  const [id, setId] = useState(TEMPO_DRILLS[0].id);
  const drill = TEMPO_DRILLS.find((d) => d.id === id) ?? TEMPO_DRILLS[0];
  const startFor = (d: typeof drill) => clampBpm(tempos[d.id] ? tempos[d.id] - 8 : d.start);
  const [bpm, setBpm] = useState(() => startFor(drill));
  const [sub, setSub] = useState(drill.subdivision);
  const [ladder, setLadder] = useState(false);
  const [message, setMessage] = useState("");
  const base = useRef(bpm);
  const taps = useRef<number[]>([]);
  const target = Math.max(drill.goal, bpm);

  const metro = useMetronome(bpm, sub, (beat) => {
    if (!ladder || beat === 0 || beat % (LADDER_BARS * 4) !== 0) return;
    const next = clampBpm(ladderBpm(base.current, beat / 4, { step: LADDER_STEP, everyBars: LADDER_BARS, target: Math.max(drill.goal, base.current) }));
    setMetronome(next);
    setBpm(next);
  });

  function choose(nextId: string) {
    const d = TEMPO_DRILLS.find((x) => x.id === nextId)!;
    metro.stop();
    setId(d.id);
    setBpm(startFor(d));
    setSub(d.subdivision);
    setMessage("");
  }
  function tap() {
    const now = performance.now();
    const last = taps.current[taps.current.length - 1];
    taps.current = last && now - last < 2000 ? [...taps.current.slice(-5), now] : [now];
    const t = tapTempo(taps.current);
    if (t) manual(t);
  }
  function manual(v: number) {
    setLadder(false);
    setBpm(v);
  }
  function log() {
    const best = tempos[id] ?? 0;
    if (bpm <= best) {
      setMessage(`Your best is already ${best} BPM. Beat it to earn ${TEMPO_XP} XP.`);
      return;
    }
    void update((p) => addXp({ ...p, extras: { ...p.extras, tempos: { ...p.extras.tempos, [id]: bpm } } }, TEMPO_XP, todayStamp()));
    setMessage(`New best: ${bpm} BPM. +${TEMPO_XP} XP`);
  }
  const best = tempos[id];

  return (
    <section className="card" aria-labelledby="tempo-h">
      <h2 id="tempo-h">Tempo trainer</h2>
      <div className="field"><label htmlFor="exercise-select">Exercise</label>
        <select id="exercise-select" value={id} onChange={(e) => choose(e.target.value)}>
          {TEMPO_DRILLS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <p className="muted small">{drill.detail}</p>
      <div className="split small"><span>{best ? `Best: ${best} BPM` : "No best yet"}</span><span>Goal: {drill.goal} BPM</span></div>
      <Bar value={best ?? 0} max={drill.goal} label={`Best tempo toward ${drill.goal} BPM`} />
      <TempoControl bpm={bpm} setBpm={manual} />
      <div className="toggles two" role="group" aria-label="Subdivision">
        {SUBDIVISIONS.map((s) => <button key={s.value} aria-pressed={sub === s.value} onClick={() => setSub(s.value)}>{s.label}</button>)}
      </div>
      <label className="check">
        <input type="checkbox" checked={ladder} onChange={(e) => { metro.stop(); setLadder(e.target.checked); }} />
        Speed up {LADDER_STEP} BPM every {LADDER_BARS} bars, up to {target}
      </label>
      <Beats beat={metro.beat} running={metro.running} />
      {!progress.soundOn && <p className="muted small center">Sound is off, so the click is visual only.</p>}
      <div className="row">
        <button className="primary" onClick={() => { if (!metro.running) base.current = bpm; metro.toggle(); }}>{metro.running ? "Stop" : "Start"}</button>
        <button className="ghost" onClick={tap}>Tap tempo</button>
      </div>
      <button className="ghost wide" onClick={log}>I played this cleanly at {bpm} BPM</button>
      <p className="small status-line" role="status">{message}</p>
    </section>
  );
}

function Explorer({ soundOn }: { soundOn: boolean }) {
  const [key, setKey] = useState(9);
  const [scaleId, setScaleId] = useState("minor-pent");
  const [names, setNames] = useState(false);
  const [pos, setPos] = useState(0);
  const scale = scaleById(scaleId);
  const root = rootFret(0, key, 1);
  const starts = [0, 3, 5, 7, 10].map((o) => { const s = root - 1 + o; return s > 11 ? s - 12 : s; }).sort((a, b) => a - b);
  const from = starts[pos];
  const to = from + 5;
  const spots = useMemo(() => scaleSpots(key, scale.steps, from, to), [key, scale, from, to]);
  const marks: Mark[] = useMemo(() => spots.map((s) => {
    const gap = pitchClass(midiAt(s.string, s.fret) - key);
    return { ...s, tone: gap === 0 ? "root" : "hint", label: names ? spell(KEY_NAMES[key], gap) : degreeOf(0, gap) };
  }), [spots, key, names]);

  return (
    <section className="card" aria-labelledby="explore-h">
      <h2 id="explore-h">Scale and arpeggio explorer</h2>
      <div className="row">
        <div className="field narrow"><label htmlFor="key-select">Key</label>
          <select id="key-select" value={key} onChange={(e) => setKey(Number(e.target.value))}>{KEY_NAMES.map((k, i) => <option key={k} value={i}>{k}</option>)}</select>
        </div>
        <div className="field grow"><label htmlFor="scale-select">Scale</label>
          <select id="scale-select" value={scaleId} onChange={(e) => setScaleId(e.target.value)}>{SCALES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </div>
      </div>
      <p className="strong">{scale.steps.map((s) => spell(KEY_NAMES[key], s)).join(" · ")}</p>
      <p className="muted small">{scale.tip}</p>
      <div className="split">
        <button className="icon-btn" aria-label="Lower position" disabled={pos === 0} onClick={() => setPos(pos - 1)}>‹</button>
        <span className="strong" aria-live="polite">Frets {from}–{to}</span>
        <button className="icon-btn" aria-label="Higher position" disabled={pos === starts.length - 1} onClick={() => setPos(pos + 1)}>›</button>
      </div>
      <Fretboard fretMin={from} fretMax={to} marks={marks} label={`${KEY_NAMES[key]} ${scale.name}`} />
      <div className="row">
        <div className="grow"><PlayButton key={`${key}${scaleId}${pos}`} sound={sequence(ascendingMidis(spots), 0.25)} label="Play" soundOn={soundOn} /></div>
        {soundOn && <button className="ghost" onClick={() => void playMidi(40 + ((key - 4 + 12) % 12), 0, 2)}>Root</button>}
      </div>
      <label className="check"><input type="checkbox" checked={names} onChange={(e) => setNames(e.target.checked)} /> Show note names</label>
    </section>
  );
}
