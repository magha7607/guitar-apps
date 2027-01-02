import { useEffect, useMemo, useRef, useState } from "react";
import { playReference, stopReference } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { micTuner, type MicStatus } from "../audio/mic";
import { noteFromFreq } from "../audio/pitch";
import { TunerDisplayModel, formatCents, type TunerDisplay } from "../audio/tunerPipeline";
import { Chip, ChipGroup } from "../components/ui";
import { useWakeLock } from "../hooks";
import { TUNING_GROUPS, TUNING_NOTES, TUNINGS, isTuningId, loadTunerPrefs, saveTunerPrefs, stringFrequency, tuningById, type TuningId } from "../music/tunings";
import type { Store } from "../storage/progress";

const CONFIRM_MS = 700;

export function TunerView({ store, initial }: { store: Store; initial?: string | null }) {
  const saved = useMemo(() => loadTunerPrefs(), []);
  const [a4, setA4] = useState(saved.a4);
  const [tuningId, setTuningId] = useState<TuningId>(isTuningId(initial) ? initial : saved.tuning);
  const [status, setStatus] = useState<MicStatus>("idle");
  const [locked, setLocked] = useState<number | null>(null);
  const [display, setDisplay] = useState<TunerDisplay | null>(null);
  const [level, setLevel] = useState(0);
  const [done, setDone] = useState<boolean[]>(() => Array(6).fill(false));
  const model = useRef(new TunerDisplayModel());
  const tuning = tuningById(tuningId);
  const settings = useRef({ tuning, a4, locked, haptics: store.prefs.haptics });
  settings.current = { tuning, a4, locked, haptics: store.prefs.haptics };
  const confirmed = useRef<number | null>(null);
  useWakeLock(status === "listening");

  useEffect(() => {
    if (isTuningId(initial)) setTuningId(initial);
  }, [initial]);

  useEffect(() => {
    saveTunerPrefs({ a4, tuning: tuningId });
  }, [a4, tuningId]);

  useEffect(() => {
    model.current.reset();
    confirmed.current = null;
  }, [a4, tuningId, locked]);

  const clear = () => {
    model.current.reset();
    setDisplay(null);
    setLevel(0);
  };

  const stop = () => {
    micTuner.stop();
    setStatus("idle");
    clear();
  };

  useEffect(() => {
    micTuner.onReading(
      (reading, rmsLevel) => {
        const now = performance.now();
        const cfg = settings.current;
        const next = model.current.update(reading, cfg.tuning, cfg.a4, cfg.locked, now);
        setDisplay(next);
        const db = rmsLevel > 0 ? 20 * Math.log10(rmsLevel) : -100;
        setLevel(Math.round(Math.max(0, Math.min(1, (db + 66) / 50)) * 20) / 20);
        if (next && !next.held && model.current.inTuneFor(now) >= CONFIRM_MS && confirmed.current !== next.targetIndex) {
          confirmed.current = next.targetIndex;
          setDone((prev) => prev.map((v, i) => v || i === next.targetIndex));
          if (cfg.haptics && navigator.vibrate) navigator.vibrate(20);
        }
        if (!next?.inTune) confirmed.current = null;
      },
      () => {
        setStatus("idle");
        clear();
      },
    );
    const stopIfHidden = () => {
      if (document.visibilityState === "hidden" && micTuner.status === "listening") stop();
    };
    document.addEventListener("visibilitychange", stopIfHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopIfHidden);
      micTuner.stop();
      micTuner.onReading(null);
      stopReference();
    };
  }, []);

  const start = async () => {
    metronome.pause();
    stopReference();
    setStatus("starting");
    try {
      setStatus(await micTuner.start());
    } catch {
      setStatus("unavailable");
    }
  };

  const chooseTuning = (id: TuningId) => {
    setTuningId(id);
    setLocked(null);
    setDone(Array(6).fill(false));
    setDisplay(null);
  };

  const tapString = (index: number) => {
    if (locked === index) {
      setLocked(null);
      stopReference();
      return;
    }
    setLocked(index);
    setDisplay(null);
    // While listening, a tap only locks the string so the tone can't confuse the detector.
    if (status !== "listening" && store.prefs.sound) playReference(stringFrequency(tuning.strings[index].midi, a4));
  };

  const hear = () => {
    micTuner.ignoreFor(2600);
    playReference(stringFrequency(tuning.strings[targetIndex].midi, a4));
  };

  const targetIndex = display?.targetIndex ?? locked ?? 0;
  const target = tuning.strings[targetIndex];
  const targetHz = stringFrequency(target.midi, a4);
  const cents = display?.cents ?? 0;
  const inTune = display?.inTune ?? false;
  const detected = display ? noteFromFreq(display.frequency, a4, tuning.flats) : null;
  const listening = status === "listening";
  const hint = !display
    ? listening ? "Play one string and let it ring." : "Start the tuner, then play one string."
    : inTune ? "In tune" : cents < 0 ? "Tune up" : "Tune down";
  const needle = Math.max(-50, Math.min(50, cents));
  const tunedCount = done.filter(Boolean).length;
  const hasTarget = Boolean(display) || locked != null;

  return (
    <div className="tuner">
      <div className="row">
        <div>
          <p className="kicker">Tuner</p>
          <h1>Tune one string at a time</h1>
        </div>
      </div>

      <section className={`panel tuner-readout ${inTune ? "in-tune" : ""} ${display?.held ? "held" : ""}`} aria-label="Tuner reading">
        <p className="tuner-note">{detected ? <>{detected.name}<small>{detected.octave}</small></> : "—"}</p>
        <p className="tuner-hz">
          {display ? `${display.frequency.toFixed(1)} Hz` : "No pitch yet"}
          {hasTarget ? ` · target ${target.label} ${targetHz.toFixed(1)} Hz` : ""}
        </p>
        <div className={`tuner-strip ${inTune ? "in-tune" : ""} ${display ? "" : "idle"}`} role="meter" aria-label="Cents from the target pitch" aria-valuemin={-50} aria-valuemax={50} aria-valuenow={Math.round(needle)} aria-valuetext={display ? formatCents(cents) : "No pitch"}>
          <i className="tuner-zone" />
          <b style={{ left: `${needle + 50}%` }} />
        </div>
        <div className="tuner-scale" aria-hidden="true"><span>♭ −50</span><span>0</span><span>+50 ♯</span></div>
        <p className="tuner-cents">{display ? formatCents(cents) : "±50 cents"}</p>
        <p className={`tuner-hint ${inTune ? "in-tune" : ""}`} role="status">{display && !inTune ? <span aria-hidden="true">{cents < 0 ? "▲ " : "▼ "}</span> : inTune ? <span aria-hidden="true">✓ </span> : null}{hint}</p>
        <div className="tuner-level" aria-hidden="true"><i style={{ transform: `scaleX(${listening ? level : 0})` }} /></div>
        <div className="tuner-actions">
          {listening ? (
            <button type="button" className="quiet" onClick={stop}>Stop tuner</button>
          ) : (
            <button type="button" className="primary" disabled={status === "starting"} onClick={() => void start()}>{status === "starting" ? "Waiting for microphone…" : "Start tuner"}</button>
          )}
          {listening && locked != null && store.prefs.sound ? <button type="button" className="quiet" onClick={hear}>Hear {target.label}</button> : null}
        </div>
      </section>

      {status === "denied" ? (
        <section className="panel" role="alert">
          <h2>Microphone is blocked</h2>
          <p>The tuner needs microphone permission. On iPhone, open Settings, find Safari or this app, and allow Microphone. In Chrome, tap the icon beside the address and allow Microphone. Then tap Start tuner again. Audio never leaves your device.</p>
        </section>
      ) : null}
      {status === "unavailable" ? (
        <section className="panel" role="alert">
          <h2>Microphone unavailable</h2>
          <p>This browser did not open a microphone. Use Safari or Chrome over HTTPS, then tap Start tuner again. You can still tap a string to hear its reference tone.</p>
        </section>
      ) : null}

      <section className="panel tuner-strings-panel">
        <div className="row">
          <h2>{tuning.name}</h2>
          {tunedCount ? <button type="button" className="quiet" onClick={() => setDone(Array(6).fill(false))}>{tunedCount === 6 ? "All in tune · Reset" : `${tunedCount}/6 · Reset`}</button> : null}
        </div>
        <p className="tuner-help">
          {locked != null ? `Locked on ${tuning.strings[locked].label}. Tap it again to unlock.` : listening ? "The nearest string is picked automatically. Tap one to lock it." : "Tap a string to hear its reference tone and lock it."}
        </p>
        <div className="tuner-strings">
          {tuning.strings.map((string, index) => (
            <button
              key={`${tuning.id}-${string.label}`}
              type="button"
              className={`tuner-string ${(index === targetIndex && hasTarget) ? "active" : ""} ${inTune && index === targetIndex ? "in-tune" : ""} ${done[index] ? "done" : ""}`}
              aria-pressed={locked === index}
              aria-label={`${string.label} ${stringFrequency(string.midi, a4).toFixed(1)} Hz${done[index] ? ", tuned" : ""}`}
              onClick={() => tapString(index)}
            >
              <b>{done[index] ? <span className="tick" aria-hidden="true">✓</span> : null}{string.label}</b>{" "}
              <span>{stringFrequency(string.midi, a4).toFixed(1)} Hz</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Tuning</h2>
        {TUNING_NOTES[tuningId] ? <p className="tuner-help tuning-note">{TUNING_NOTES[tuningId]}</p> : null}
        {TUNING_GROUPS.map((group) => (
          <div key={group} className="tuner-group">
            <p className="tuner-help">{group}</p>
            <ChipGroup label={group}>
              {TUNINGS.filter((item) => item.group === group).map((item) => (
                <Chip key={item.id} on={item.id === tuningId} onClick={() => chooseTuning(item.id)}>{item.name}</Chip>
              ))}
            </ChipGroup>
          </div>
        ))}
        <label className="tuner-help tuner-a4">
          A4 calibration {a4} Hz
          <input type="range" min={432} max={446} step={1} value={a4} aria-valuetext={`${a4} Hz`} onChange={(event) => setA4(Number(event.target.value))} />
        </label>
        {a4 !== 440 ? <Chip onClick={() => setA4(440)}>Reset to 440 Hz</Chip> : null}
      </section>
    </div>
  );
}
