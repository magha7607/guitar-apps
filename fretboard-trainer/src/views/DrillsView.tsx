import { useEffect, useMemo, useRef, useState } from "react";
import { hrefFor } from "../app/router";
import type { Orientation, SetStore } from "../app/hooks";
import { clickAt, getAudioContext, pluckHz, stopAllNotes } from "../audio/engine";
import { clampBpm, metronome } from "../audio/metronome";
import { freqFromMidi } from "../audio/pitch";
import { Sequencer } from "../audio/sequencer";
import { Chip, ChipGroup, SoundHint } from "../components/Controls";
import { Fretboard, type Marks } from "../components/Fretboard";
import { tuningById } from "../music/tunings";
import {
  DRILLS, STYLES, TECH_LEGEND, bendSemitones, drillById, drillColumns, drillFrets, drillMidi, drillStringLabels, nextTempo,
  type Drill, type DrillEvent, type DrillStyle, type Technique,
} from "../practice/drills";
import { recordDrill, type Store } from "../storage/progress";

function playEvent(drill: Drill, event: DrillEvent, delay: number, seconds: number) {
  const chord = event.notes.length > 1;
  event.notes.forEach(([s, f], i) => {
    const midi = drillMidi(drill, s, f);
    const soft = event.tech === "hammer" || event.tech === "pull" || event.tech === "slide";
    pluckHz(freqFromMidi(midi), midi < 48, {
      delay: delay + i * 0.012,
      gain: (chord ? 0.55 : 0.9) * (soft ? 0.75 : 1),
      tone: event.tech === "mute" ? "muted" : "clean",
      bend: bendSemitones(event.tech),
      release: event.tech === "bend-release",
      vibrato: event.tech === "vibrato",
      length: drill.ring ? undefined : Math.max(0.12, seconds),
    });
  });
}

export function DrillsView({ store, setStore, orientation, initial }: { store: Store; setStore: SetStore; orientation: Orientation; initial?: string | null }) {
  const first = drillById(initial) ?? DRILLS[0];
  const [drillId, setDrillId] = useState(first.id);
  const drill = drillById(drillId) ?? DRILLS[0];
  const record = store.drills?.[drill.id];
  const startFor = (d: Drill) => {
    const best = store.drills?.[d.id]?.bestBpm;
    return best ? clampBpm(nextTempo(best, d.goalBpm)) : d.startBpm;
  };
  const [bpm, setBpm] = useState(() => startFor(first));
  const [loop, setLoop] = useState(true);
  const [click, setClick] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const seq = useRef(new Sequencer<number>());
  const timers = useRef(new Set<number>());
  const live = useRef({ bpm, loop, click, sound: store.prefs.sound });
  live.current = { bpm, loop, click, sound: store.prefs.sound };
  const tabRef = useRef<HTMLDivElement | null>(null);

  const halt = () => {
    seq.current.stop();
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current.clear();
    stopAllNotes();
  };
  const stop = () => {
    halt();
    setPlaying(false);
    setActive(null);
    setCount(null);
  };
  useEffect(() => halt, []);

  const choose = (d: Drill) => {
    stop();
    setDrillId(d.id);
    setBpm(startFor(d));
    setMessage("");
  };

  useEffect(() => {
    const d = drillById(initial);
    if (d && d.id !== drillId) choose(d);
    // Only react to navigation.
  }, [initial]);

  const later = (delay: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, delay * 1000);
    timers.current.add(id);
  };

  const start = () => {
    metronome.pause();
    const audio = getAudioContext();
    setPlaying(true);
    setMessage("");
    seq.current.start({
      steps: drill.events.map((e, i) => ({ at: e.at, data: i })),
      length: drill.bars * 4,
      countIn: 4,
      bpm: () => live.current.bpm,
      loop: () => live.current.loop,
      now: () => performance.now() / 1000,
      onBeat: (beat, delay) => {
        if (audio && (beat < 0 || live.current.click)) clickAt(audio.currentTime + delay, ((beat % 4) + 4) % 4 === 0);
        later(delay, () => setCount(beat < 0 ? beat + 5 : null));
      },
      onStep: (i, delay, spb) => {
        const event = drill.events[i];
        if (live.current.sound) playEvent(drill, event, delay, event.len * spb);
        later(delay, () => setActive(i));
      },
      onEnd: () => {
        setPlaying(false);
        setActive(null);
        setCount(null);
      },
    });
  };

  useEffect(() => {
    const box = tabRef.current;
    if (!box || active == null) return;
    const col = box.querySelector<HTMLElement>(`[data-col="${active}"]`);
    if (!col) return;
    const x = col.offsetLeft;
    if (x < box.scrollLeft + 30 || x + col.offsetWidth > box.scrollLeft + box.clientWidth - 10) box.scrollLeft = Math.max(0, x - 40);
  }, [active]);

  const columns = useMemo(() => drillColumns(drill), [drill]);
  const labels = useMemo(() => drillStringLabels(drill), [drill]);
  const lowToHigh = useMemo(() => labels.slice().reverse(), [labels]);
  const frets = useMemo(() => drillFrets(drill), [drill]);
  const techs = useMemo(() => [...new Set(drill.events.flatMap((e) => (e.tech ? [e.tech] : [])))] as Technique[], [drill]);
  const marks = useMemo(() => {
    const out: Marks = {};
    drill.events.forEach((e) => e.notes.forEach(([s, f]) => { out[`${s}-${f}`] = { kind: "highlight", label: String(f) }; }));
    if (active != null) drill.events[active]?.notes.forEach(([s, f]) => { out[`${s}-${f}`] = { kind: "active", label: String(f) }; });
    return out;
  }, [drill, active]);

  const cleanPass = () => {
    setStore((prev) => recordDrill(prev, drill.id, bpm));
    const up = nextTempo(bpm, drill.goalBpm);
    setBpm(up);
    setMessage(up > bpm ? `Logged ${bpm} BPM. Next pass at ${up} BPM.` : `Logged ${bpm} BPM. You have reached the goal tempo.`);
  };

  const style = STYLES.find((s) => s.id === drill.style)!;
  const tuning = tuningById(drill.tuning);
  const pickStyle = (id: DrillStyle) => {
    if (id !== drill.style) choose(DRILLS.find((d) => d.style === id)!);
  };

  return (
    <div className="library drills">
      <ChipGroup label="Style">
        {STYLES.map((s) => <Chip key={s.id} on={s.id === drill.style} onClick={() => pickStyle(s.id)}>{s.label}</Chip>)}
      </ChipGroup>
      <p className="drill-blurb">{style.blurb} Every exercise here is original.</p>
      <div className="song-layout drill-layout">
        <ChipGroup label="Exercises" className="chord-list">
          {DRILLS.filter((d) => d.style === drill.style).map((d) => {
            const best = store.drills?.[d.id]?.bestBpm;
            return (
              <Chip key={d.id} on={d.id === drill.id} onClick={() => choose(d)}>
                {d.title}{best && best >= d.goalBpm ? <><span aria-hidden="true"> ✓</span><span className="sr-only">, goal reached</span></> : null}
              </Chip>
            );
          })}
        </ChipGroup>
        <article className="panel drill">
          <p className="kicker">{drill.skill}</p>
          <h2>{drill.title}</h2>
          <p className="stats">{drill.key} · {tuning.name} · goal {drill.goalBpm} BPM{record ? ` · your best ${record.bestBpm} BPM` : ""}</p>
          <p>{drill.summary}</p>

          <div className="drill-controls">
            <button type="button" className="primary drill-play" aria-label={playing ? "Stop" : "Play"} onClick={playing ? stop : start}>{playing ? (count ? `Stop (${count})` : "Stop") : "Play"}</button>
            <div className="stepper" role="group" aria-label="Tempo">
              <button type="button" className="chip" aria-label="Slower by 4 BPM" onClick={() => setBpm(clampBpm(bpm - 4))}>−</button>
              <output aria-live="polite"><b>{bpm}</b> BPM</output>
              <button type="button" className="chip" aria-label="Faster by 4 BPM" onClick={() => setBpm(clampBpm(bpm + 4))}>+</button>
            </div>
            <Chip on={loop} onClick={() => setLoop(!loop)}>Loop</Chip>
            <Chip on={click} onClick={() => setClick(!click)}>Click</Chip>
          </div>
          <SoundHint on={store.prefs.sound} />

          <div className="drill-tab tab-block" ref={tabRef} tabIndex={0} role="group" aria-label={`Tab for ${drill.title}`}>
            <div className="tab-col tab-labels" aria-hidden="true">
              {techs.includes("mute") ? <span>&nbsp;</span> : null}
              {labels.map((l, i) => <span key={i}>{l.padEnd(2)}|</span>)}
              <span className="count">{"   "}</span>
            </div>
            {columns.map((col) => (
              <div key={col.index} data-col={col.index} className={`tab-col ${col.bar ? "bar" : ""} ${active === col.index ? "on" : ""}`} aria-hidden="true">
                {techs.includes("mute") ? <span className="pm">{col.muted ? "PM".padEnd(col.cells[0].length) : " ".repeat(col.cells[0].length)}</span> : null}
                {col.cells.map((c, i) => <span key={i}>{c}</span>)}
                <span className="count">{col.count}</span>
              </div>
            ))}
            <ol className="sr-only">
              {drill.events.map((e, i) => (
                <li key={i}>Bar {Math.floor(e.at / 4 + 1e-6) + 1}, beat {Number(((e.at % 4) + 1).toFixed(2))}: {e.notes.map(([s, f]) => `string ${6 - s} fret ${f}`).join(" and ")}{e.tech ? `, ${TECH_LEGEND[e.tech].label}` : ""}</li>
              ))}
            </ol>
          </div>
          {techs.length ? (
            <p className="legend">{techs.map((t) => <span key={t}><code>{TECH_LEGEND[t].mark}</code> {TECH_LEGEND[t].label}</span>)}</p>
          ) : null}

          <div className="chips drill-log">
            <button type="button" className="quiet" onClick={cleanPass}>Played it clean</button>
            <a className="quiet link-btn" href={hrefFor("tuner", drill.tuning)}>{drill.tuning === "standard" ? "Open tuner" : `Tune: ${tuning.name}`}</a>
          </div>
          <p className="feedback" role="status" data-tone="good">{message}</p>

          <div className="neck-shell chord-neck">
            <Fretboard
              orientation={orientation}
              frets={frets}
              spelling={store.prefs.spelling}
              showNotes="none"
              marks={marks}
              stringLabels={lowToHigh}
              onTap={(s, f) => {
                if (store.prefs.sound) playEvent(drill, { at: 0, len: 1, notes: [[s, f]] }, 0, 1.2);
              }}
            />
          </div>
          <h3>How to practice it</h3>
          <ul className="penta-steps">{drill.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
          <p className="stats">Play starts with a four-beat count-in. Each clean pass you log raises the tempo by 4 BPM.</p>
        </article>
      </div>
    </div>
  );
}
