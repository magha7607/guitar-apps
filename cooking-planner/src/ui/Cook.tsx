import { useEffect, useRef, useState } from "react";
import { formatIngredient, formatStep } from "../lib/grocery";
import { formatTimer, secondsLeft, startTimer, stepMinutes, toggleTimer, type Timer } from "../lib/timer";
import { servingsLabel, type Recipe } from "../lib/types";
import { youtubeSearchUrl } from "../lib/youtube";

/** Holds a screen wake lock while mounted and takes it again after the app returns to the foreground. */
function useWakeLock(): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const request = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (gone) { void next.release().catch(() => undefined); return; }
        lock = next;
        setAwake(true);
        next.addEventListener("release", () => { if (!gone) setAwake(false); });
      } catch {
        if (!gone) setAwake(false);
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => undefined);
    };
  }, []);
  return awake;
}

let audio: AudioContext | null = null;
function primeAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    void audio.resume().catch(() => undefined);
  } catch {
    audio = null;
  }
}

function chime() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  for (let i = 0; i < 3; i++) {
    const at = audio.currentTime + i * 0.35;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.3);
  }
}

export function CookMode({ recipe, servings, canMark, onClose, onFinish }: {
  recipe: Recipe;
  servings: number;
  canMark: boolean;
  onClose: () => void;
  onFinish: () => void;
}) {
  const [step, setStep] = useState(0);
  const [timers, setTimers] = useState<Timer[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const rung = useRef(new Set<string>());
  const awake = useWakeLock();
  const factor = servings / recipe.servings;
  const text = recipe.steps[step] ?? "";
  const mins = stepMinutes(text);
  const last = step >= recipe.steps.length - 1;
  const running = timers.some((t) => t.endsAt != null);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      for (const t of timers) {
        const id = `${t.step}:${t.endsAt}`;
        if (t.endsAt != null && secondsLeft(t, at) === 0 && !rung.current.has(id)) {
          rung.current.add(id);
          chime();
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, timers]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") setStep((s) => Math.min(recipe.steps.length - 1, s + 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recipe.steps.length]);

  const move = (n: number) => { setStep(n); window.scrollTo(0, 0); };
  const drop = (s: number) => setTimers((all) => all.filter((t) => t.step !== s));
  const start = (s: number, minutes: number) => {
    primeAudio();
    const at = Date.now();
    setNow(at);
    setTimers((all) => [...all.filter((t) => t.step !== s), startTimer(s, minutes, at)]);
  };
  const toggle = (s: number) => {
    const at = Date.now();
    setNow(at);
    setTimers((all) => all.map((t) => (t.step === s ? toggleTimer(t, at) : t)));
  };

  const timer = timers.find((t) => t.step === step);
  const left = timer ? secondsLeft(timer, now) : 0;
  const others = timers.filter((t) => t.step !== step);
  const finished = timers.filter((t) => secondsLeft(t, now) === 0);

  return (
    <section className="cookmode">
      <div className="cook-top">
        <p className="eyebrow">Step {step + 1} of {recipe.steps.length}{awake ? " · screen stays awake" : ""}</p>
        <button type="button" className="ghost" onClick={onClose}>Close</button>
      </div>
      <div className="cook-progress" aria-hidden="true"><span style={{ width: `${((step + 1) / recipe.steps.length) * 100}%` }} /></div>
      <h1>{recipe.title}</h1>
      <p className="meta">{servingsLabel(servings)}</p>
      <p className="sr-only" role="alert">{finished.map((t) => `Timer for step ${t.step + 1} is done.`).join(" ")}</p>
      {others.map((t) => {
        const s = secondsLeft(t, now);
        return (
          <button key={t.step} type="button" className={s === 0 ? "timer-pill done" : "timer-pill"} onClick={() => move(t.step)}>
            Step {t.step + 1} timer · {s === 0 ? "done" : formatTimer(s)}{t.endsAt == null && s > 0 ? " (paused)" : ""}
          </button>
        );
      })}
      <p className="cook-step" aria-live="polite">{formatStep(text, factor)}</p>
      {mins ? (
        <div className={timer && left === 0 ? "inline-timer done" : "inline-timer"}>
          <strong role="timer">{formatTimer(timer ? left : mins * 60)}</strong>
          <div className="row-actions">
            {!timer ? <button type="button" className="ghost" onClick={() => start(step, mins)}>Start {mins} min timer</button>
              : left === 0 ? (
                <>
                  <button type="button" className="ghost" onClick={() => start(step, mins)}>Restart timer</button>
                  <button type="button" className="ghost" onClick={() => drop(step)}>Dismiss</button>
                </>
              ) : (
                <>
                  <button type="button" className="ghost" onClick={() => toggle(step)}>{timer.endsAt != null ? "Pause timer" : "Resume timer"}</button>
                  <button type="button" className="ghost" onClick={() => drop(step)}>Reset</button>
                </>
              )}
          </div>
        </div>
      ) : null}
      <details className="panel cook-ingredients">
        <summary>Ingredients</summary>
        <ul className="ingredients">{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(ing.qty * factor, ing.unit, ing.name)}</li>)}</ul>
      </details>
      <a className="text-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how</a>
      <div className="cook-nav">
        <button type="button" className="ghost" disabled={step === 0} onClick={() => move(step - 1)}>Back</button>
        {last
          ? <button type="button" className="solid" onClick={onFinish}>{canMark ? "Done, mark cooked" : "Done"}</button>
          : <button type="button" className="solid" onClick={() => move(step + 1)}>Next step</button>}
      </div>
    </section>
  );
}
