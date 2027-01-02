import { useEffect, useMemo, useRef, useState } from "react";
import { pluckHz } from "../audio/engine";
import { micTuner, type MicStatus } from "../audio/mic";
import { centsBetween, noteFromFreq } from "../audio/pitch";
import { smoothCents, TuneLock } from "../audio/tunerTrack";
import {
  TUNING_GROUPS,
  TUNINGS,
  loadTunerPrefs,
  nearestString,
  saveTunerPrefs,
  stringFrequency,
  tuningById,
  type TuningId,
} from "../music/tunings";
import type { Store } from "../storage/progress";

export function TunerView({
  store,
  metroRunning,
  onPauseMetro,
}: {
  store: Store;
  metroRunning: boolean;
  onPauseMetro: () => void;
}) {
  const saved = useMemo(() => loadTunerPrefs(), []);
  const [a4, setA4] = useState(saved.a4);
  const [tuningId, setTuningId] = useState<TuningId>(saved.tuning);
  const [status, setStatus] = useState<MicStatus>("idle");
  const [locked, setLocked] = useState<number | null>(null);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [cents, setCents] = useState(0);
  const [inTune, setInTune] = useState(false);
  const [pulse, setPulse] = useState(0);
  const smooth = useRef<number | null>(null);
  const lock = useRef(new TuneLock());
  const tuning = tuningById(tuningId);

  useEffect(() => {
    saveTunerPrefs({ a4, tuning: tuningId });
    smooth.current = null;
    lock.current.reset();
    setInTune(false);
  }, [a4, tuningId]);

  useEffect(() => {
    micTuner.onReading((reading) => {
      if (!reading) {
        smooth.current = null;
        lock.current.reset();
        setFrequency(null);
        setInTune(false);
        return;
      }
      setFrequency(reading.frequency);
      setPulse((value) => value + 1);
    });
    const stopIfHidden = () => {
      if (document.visibilityState === "hidden") {
        micTuner.stop();
        setStatus("idle");
        setFrequency(null);
        setInTune(false);
      }
    };
    document.addEventListener("visibilitychange", stopIfHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopIfHidden);
      micTuner.stop();
      micTuner.onReading(() => undefined);
    };
  }, []);

  const targetIndex = frequency == null ? (locked ?? 0) : (locked ?? nearestString(frequency, tuning, a4));
  const target = tuning.strings[targetIndex];
  const targetHz = stringFrequency(target.midi, a4);
  const rawCents = frequency == null ? 0 : centsBetween(frequency, targetHz);
  useEffect(() => {
    if (frequency == null) {
      setCents(0);
      setInTune(false);
      return;
    }
    const near = Math.abs(rawCents) <= 12;
    const next = smoothCents(smooth.current, rawCents, near);
    smooth.current = next;
    setCents(next);
    setInTune(lock.current.update(next, performance.now()));
  }, [frequency, rawCents, pulse]);

  const detected = frequency == null ? null : noteFromFreq(frequency, a4, tuning.flats);
  const hint = frequency == null
    ? status === "listening" ? "Play one string and let it ring." : "Start the tuner, then play one string."
    : inTune ? "In tune" : cents < 0 ? "Tune up" : "Tune down";
  const needle = Math.max(-50, Math.min(50, cents));

  const start = async () => {
    if (metroRunning) onPauseMetro();
    try {
      const next = await micTuner.start();
      setStatus(next);
    } catch {
      setStatus("unavailable");
    }
  };

  const stop = () => {
    micTuner.stop();
    setStatus("idle");
    setFrequency(null);
    setInTune(false);
  };

  const playString = (index: number) => {
    const string = tuning.strings[index];
    micTuner.ignoreFor(1600);
    if (store.prefs.sound) pluckHz(stringFrequency(string.midi, a4), string.midi < 48);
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
          <button type="button" className="primary" onClick={() => void start()}>Start tuner</button>
        )}
      </div>

      <section className="panel tuner-readout" aria-live="polite">
        <p className="tuner-note">{detected ? `${detected.name}${detected.octave}` : "—"}</p>
        <p className="tuner-hz">{frequency == null ? "No pitch yet" : `${frequency.toFixed(1)} Hz`} · target {target.label} {targetHz.toFixed(1)} Hz</p>
        <div
          className={`tuner-strip ${inTune ? "in-tune" : ""}`}
          role="meter"
          aria-label="Cents from the target pitch"
          aria-valuemin={-50}
          aria-valuemax={50}
          aria-valuenow={Math.round(needle)}
        >
          <i className="tuner-zone" />
          <b style={{ left: `${((needle + 50) / 100) * 100}%` }} />
        </div>
        <p className="tuner-cents">{frequency == null ? "±50 cents" : `${cents > 0 ? "+" : ""}${cents.toFixed(0)} cents`}</p>
        <p className={`tuner-hint ${inTune ? "in-tune" : ""}`}>{hint}</p>
      </section>

      {status === "denied" ? (
        <section className="panel">
          <h2>Microphone is blocked</h2>
          <p>Safari needs permission before the tuner can hear the guitar. On iPhone, open Settings, tap Safari or this app, and allow Microphone. Then come back and tap Start tuner. The tuner only listens while this screen is open.</p>
        </section>
      ) : null}
      {status === "unavailable" ? (
        <section className="panel">
          <h2>Microphone unavailable</h2>
          <p>This browser did not open a microphone. Use Safari or Chrome over HTTPS, then tap Start tuner again.</p>
        </section>
      ) : null}
      <section className="panel tuner-strings-panel">
        <h2>{tuning.name}</h2>
        <p className="tuner-help">{locked == null ? "Nearest string is selected automatically. Tap a string to lock it." : `Locked on ${target.label}. Tap it again to unlock.`}</p>
        <div className="tuner-strings">
          {tuning.strings.map((string, index) => (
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
              <b>{string.label}</b>
              <span>{stringFrequency(string.midi, a4).toFixed(1)} Hz</span>
            </button>
          ))}
        </div>
      </section>

      {status === "idle" ? (
        <p className="tuner-help">Start tuner asks for the microphone. Reference tones still play if you tap a string first.</p>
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
      </section>
    </div>
  );
}
