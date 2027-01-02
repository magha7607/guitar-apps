import { useEffect, useMemo, useRef, useState } from "react";
import { pluckHz } from "../audio/engine";
import { micTuner, type MicStatus } from "../audio/mic";
import { noteFromFreq } from "../audio/pitch";
import { formatCents, TunerReadout, type TrackedPitch, type TunerDisplay } from "../audio/tunerTrack";
import {
  TUNING_GROUPS,
  TUNINGS,
  isTuningId,
  loadTunerPrefs,
  saveTunerPrefs,
  stringFrequency,
  tuningById,
  type TuningId,
} from "../music/tunings";
import type { Store } from "../storage/progress";

const EMPTY: TunerDisplay = { frequency: null, targetIndex: 0, cents: 0, inTune: false, held: false };

export function TunerView({
  store,
  metroRunning,
  onPauseMetro,
  initialTuning,
}: {
  store: Store;
  metroRunning: boolean;
  onPauseMetro: () => void;
  initialTuning?: string | null;
}) {
  const saved = useMemo(() => loadTunerPrefs(), []);
  const [a4, setA4] = useState(saved.a4);
  const [tuningId, setTuningId] = useState<TuningId>(isTuningId(initialTuning) ? initialTuning : saved.tuning);
  const [status, setStatus] = useState<MicStatus>("idle");
  const [starting, setStarting] = useState(false);
  const [locked, setLocked] = useState<number | null>(null);
  const [display, setDisplay] = useState<TunerDisplay>(EMPTY);
  const [level, setLevel] = useState(0);
  const [tuned, setTuned] = useState<number[]>([]);
  const readout = useRef(new TunerReadout());
  const lastPitch = useRef<TrackedPitch | null>(null);
  const mounted = useRef(true);
  const tuning = tuningById(tuningId);
  const targets = useMemo(() => tuning.strings.map((string) => stringFrequency(string.midi, a4)), [tuning, a4]);
  const config = useRef({ targets, locked });
  config.current = { targets, locked };

  useEffect(() => {
    if (isTuningId(initialTuning)) {
      setTuningId(initialTuning);
      setLocked(null);
      setTuned([]);
    }
  }, [initialTuning]);

  useEffect(() => {
    saveTunerPrefs({ a4, tuning: tuningId });
  }, [a4, tuningId]);

  useEffect(() => {
    micTuner.setTargets(locked == null ? targets : [targets[locked]]);
    readout.current.reset();
    setDisplay(readout.current.update(lastPitch.current, targets, locked, performance.now()));
  }, [targets, locked]);

  useEffect(() => {
    mounted.current = true;
    let steadySince: number | null = null;
    let steadyIndex = -1;
    micTuner.onReading((reading, input) => {
      lastPitch.current = reading;
      const now = performance.now();
      const next = readout.current.update(reading, config.current.targets, config.current.locked, now);
      setDisplay((prev) => (prev.frequency == null && next.frequency == null ? prev : next));
      setLevel(Math.min(1, Math.round(Math.sqrt(input) * 30) / 10));
      if (next.targetIndex !== steadyIndex) {
        steadySince = null;
        steadyIndex = next.targetIndex;
      }
      if (!next.inTune || next.held) steadySince = null;
      else if (steadySince == null) steadySince = now;
      else if (now - steadySince > 500) {
        setTuned((prev) => (prev.includes(next.targetIndex) ? prev : [...prev, next.targetIndex]));
      }
    });
    const halt = () => {
      micTuner.stop();
      lastPitch.current = null;
      readout.current.reset();
      setStatus("idle");
      setStarting(false);
      setDisplay(EMPTY);
      setLevel(0);
    };
    const stopIfHidden = () => {
      // Some browsers hide the page behind the permission prompt, so only stop a live tuner.
      if (document.visibilityState === "hidden" && micTuner.status === "listening") halt();
    };
    micTuner.onEnded(halt);
    document.addEventListener("visibilitychange", stopIfHidden);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", stopIfHidden);
      micTuner.stop();
      micTuner.onReading(() => undefined);
      micTuner.onEnded(null);
    };
  }, []);

  const { frequency, cents, inTune, held } = display;
  const targetIndex = frequency == null ? (locked ?? 0) : Math.min(display.targetIndex, 5);
  const target = tuning.strings[targetIndex];
  const targetHz = targets[targetIndex];
  const detected = frequency == null ? null : noteFromFreq(frequency, a4, tuning.flats);
  const hint = frequency == null
    ? starting ? "Waiting for microphone permission…" : status === "listening" ? "Play one string and let it ring." : "Start the tuner, then play one string."
    : inTune ? "In tune" : Math.abs(cents) <= 4 ? "Hold it…" : cents < 0 ? "Tune up" : "Tune down";
  const needle = Math.max(-50, Math.min(50, cents));

  const start = async () => {
    if (metroRunning) onPauseMetro();
    setStarting(true);
    let next: MicStatus = "unavailable";
    try {
      next = await micTuner.start();
    } catch {
      next = "unavailable";
    }
    if (!mounted.current) return;
    setStarting(false);
    setStatus(next);
  };

  const stop = () => {
    micTuner.stop();
    lastPitch.current = null;
    readout.current.reset();
    setStatus("idle");
    setDisplay(EMPTY);
    setLevel(0);
  };

  const playString = (index: number) => {
    const string = tuning.strings[index];
    if (store.prefs.sound) {
      micTuner.ignoreFor(2200);
      pluckHz(targets[index], string.midi < 48);
    }
    setLocked(index);
  };

  return (
    <div className="tuner">
      <div className="row">
        <div>
          <p className="kicker">Tuner</p>
          <h1>Tune one string at a time</h1>
        </div>
        {status === "listening" ? (
          <button type="button" className="primary" onClick={stop}>Stop tuner</button>
        ) : (
          <button type="button" className="primary" disabled={starting} onClick={() => void start()}>{starting ? "Starting…" : "Start tuner"}</button>
        )}
      </div>

      <section className={`panel tuner-readout ${held ? "held" : ""}`} aria-label="Tuner reading">
        <p className="tuner-note">{detected ? `${detected.name}${detected.octave}` : "—"}</p>
        <p className="tuner-hz">{frequency == null ? "No pitch yet" : `${frequency.toFixed(1)} Hz`} · target {target.label} {targetHz.toFixed(1)} Hz</p>
        <div
          className={`tuner-strip ${inTune ? "in-tune" : ""} ${frequency == null ? "idle" : ""}`}
          role="meter"
          aria-label="Cents from the target pitch"
          aria-valuemin={-50}
          aria-valuemax={50}
          aria-valuenow={Math.round(needle)}
          aria-valuetext={frequency == null ? "No pitch yet" : formatCents(cents)}
        >
          <i className="tuner-zone" />
          <b style={{ left: `${((needle + 50) / 100) * 100}%` }} />
        </div>
        <div className="tuner-scale" aria-hidden="true"><span>♭ flat</span><span>sharp ♯</span></div>
        <p className="tuner-cents">{frequency == null ? "±50 cents" : `${formatCents(cents)}${held ? " · holding" : ""}`}</p>
        <p className={`tuner-hint ${inTune ? "in-tune" : ""}`} role="status">{hint}</p>
        {status === "listening" ? (
          <div className="tuner-level" aria-hidden="true"><i style={{ transform: `scaleX(${level})` }} /></div>
        ) : null}
      </section>

      {status === "denied" ? (
        <section className="panel" role="alert">
          <h2>Microphone is blocked</h2>
          <p>The tuner needs microphone permission. On iPhone, open Settings, tap Safari or this app, and allow Microphone. In other browsers, allow the microphone from the site settings next to the address bar. Then come back and tap Start tuner. The tuner only listens while this screen is open.</p>
        </section>
      ) : null}
      {status === "unavailable" ? (
        <section className="panel" role="alert">
          <h2>Microphone unavailable</h2>
          <p>This browser did not open a microphone. Use Safari or Chrome over HTTPS, then tap Start tuner again. You can still tap a string to hear its reference tone.</p>
        </section>
      ) : null}
      <section className="panel tuner-strings-panel">
        <h2>{tuning.name}</h2>
        <p className="tuner-help">{locked == null ? "Nearest string is selected automatically. Tap a string to lock it." : `Locked on ${target.label}. Tap it again to unlock.`}</p>
        <div className="tuner-strings">
          {tuning.strings.map((string, index) => {
            const done = tuned.includes(index);
            return (
              <button
                key={`${tuning.id}-${string.label}`}
                type="button"
                className={`tuner-string ${index === targetIndex && frequency != null ? "active" : ""} ${inTune && index === targetIndex ? "in-tune" : ""}`}
                aria-pressed={locked === index}
                onClick={() => {
                  if (locked === index) setLocked(null);
                  else playString(index);
                }}
              >
                <b>{string.label}{done ? <span className="tuned-mark"><span aria-hidden="true"> ✓</span><span className="sr-only"> tuned</span></span> : null}</b>
                <span>{targets[index].toFixed(1)} Hz</span>
              </button>
            );
          })}
        </div>
        {tuned.length ? (
          <div className="row tuner-done">
            <p className="tuner-help">{tuned.length} of 6 strings tuned</p>
            <button type="button" className="quiet" onClick={() => setTuned([])}>Clear checks</button>
          </div>
        ) : null}
      </section>

      {status === "idle" ? (
        <p className="tuner-help">{store.prefs.sound ? "Start tuner asks for the microphone. Reference tones still play if you tap a string first." : "Sound is off, so tapping a string locks it without a reference tone."}</p>
      ) : null}

      <section className="panel">
        <h2>Tuning</h2>
        {TUNING_GROUPS.map((group) => (
          <div key={group} className="tuner-group">
            <p className="tuner-help">{group}</p>
            <div className="chips" role="group" aria-label={group}>
              {TUNINGS.filter((item) => item.group === group).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="chip"
                  aria-pressed={item.id === tuningId}
                  onClick={() => {
                    setTuningId(item.id);
                    setLocked(null);
                    setTuned([]);
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <label className="tuner-help tuner-a4">
          A4 calibration {a4} Hz
          <input
            type="range"
            min={432}
            max={446}
            step={1}
            value={a4}
            onChange={(event) => setA4(Number(event.target.value))}
          />
        </label>
        {a4 !== 440 ? <button type="button" className="chip" onClick={() => setA4(440)}>Reset to 440 Hz</button> : null}
      </section>
    </div>
  );
}
