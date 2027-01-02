import { useEffect, useRef, useState } from "react";
import { formatTimer, scaleStep, secondsLeft, startTimer, stepMinutes, toggleTimer, type CookTimer } from "../lib/cook";
import { formatIngredient, scaleQty } from "../lib/grocery";
import type { Recipe } from "../lib/types";
import { youtubeSearchUrl } from "../lib/youtube";
import { servingsLabel } from "./common";

function useWakeLock(): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const request = () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      navigator.wakeLock.request("screen").then((sentinel) => {
        if (!active) { void sentinel.release().catch(() => undefined); return; }
        lock = sentinel;
        setHeld(true);
        sentinel.addEventListener("release", () => { if (active) setHeld(false); });
      }).catch(() => undefined);
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => undefined);
    };
  }, []);
  return held;
}

function chime(ctx: AudioContext | null) {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  if (!ctx) return;
  for (let i = 0; i < 3; i++) {
    const at = ctx.currentTime + i * 0.45;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.4);
  }
}

export function CookMode({ recipe, servings, onClose, onDone }: {
  recipe: Recipe;
  servings: number;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [timers, setTimers] = useState<Record<number, CookTimer>>({});
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const awake = useWakeLock();
  const factor = servings / recipe.servings;
  const text = scaleStep(recipe.steps[step] ?? "", factor);
  const mins = stepMinutes(text);
  const timer = timers[step];
  const isLast = step >= recipe.steps.length - 1;
  const running = Object.values(timers).some((t) => t.endsAt != null);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const finished = Object.entries(timers).filter(([, tm]) => tm.endsAt != null && secondsLeft(tm, t) === 0);
      if (finished.length === 0) return;
      chime(audio.current);
      setTimers((all) => {
        const next = { ...all };
        for (const [k] of finished) next[Number(k)] = { endsAt: null, left: 0 };
        return next;
      });
    };
    const id = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, timers]);

  useEffect(() => () => { void audio.current?.close().catch(() => undefined); }, []);

  function setTimer(value: CookTimer | null) {
    setNow(Date.now());
    setTimers((all) => {
      const next = { ...all };
      if (value) next[step] = value;
      else delete next[step];
      return next;
    });
  }

  function start(minutes: number) {
    // Audio has to be unlocked by a tap before a later chime can play.
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => undefined);
    } catch {
      audio.current = null;
    }
    setTimer(startTimer(minutes * 60, Date.now()));
  }

  const left = timer ? secondsLeft(timer, now) : (mins ?? 0) * 60;
  const done = Boolean(timer && left === 0);
  const others = Object.entries(timers).filter(([k]) => Number(k) !== step);
  const finishedSteps = Object.entries(timers).filter(([, t]) => secondsLeft(t, now) === 0).map(([k]) => Number(k) + 1);

  return (
    <section className="cookmode">
      <div className="cook-progress" aria-hidden="true"><span style={{ width: `${((step + 1) / recipe.steps.length) * 100}%` }} /></div>
      <p className="eyebrow">Step {step + 1} of {recipe.steps.length}{awake ? " · screen stays awake" : ""}</p>
      <h1>{recipe.title}</h1>
      <p className="cook-step" aria-live="polite">{text}</p>
      <p className="sr-only" role="alert">{finishedSteps.length ? `Time is up for step ${finishedSteps.join(" and ")}.` : ""}</p>
      {mins ? (
        <div className={done ? "inline-timer done" : "inline-timer"}>
          <strong role="timer">{done ? "Time’s up" : formatTimer(left)}</strong>
          <div className="row-actions">
            {!timer || done
              ? <button type="button" className="ghost" onClick={() => start(mins)}>{done ? "Restart" : "Start"} {mins} min timer</button>
              : <button type="button" className="ghost" onClick={() => setTimer(toggleTimer(timer, Date.now()))}>{timer.endsAt != null ? "Pause timer" : "Resume timer"}</button>}
            {timer && <button type="button" className="ghost" onClick={() => setTimer(null)}>Reset</button>}
          </div>
        </div>
      ) : null}
      {others.map(([k, t]) => {
        const s = secondsLeft(t, now);
        return (
          <button key={k} type="button" className="ghost other-timer" onClick={() => setStep(Number(k))}>
            Step {Number(k) + 1} timer · {s === 0 ? "time’s up" : formatTimer(s)}
          </button>
        );
      })}
      <div className="cook-nav">
        <button type="button" className="ghost" onClick={onClose}>Close</button>
        <button type="button" className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {!isLast && <button type="button" className="solid" onClick={() => setStep(step + 1)}>Next step</button>}
        {isLast && <button type="button" className="solid" onClick={onDone ?? onClose}>{onDone ? "Done, mark cooked" : "Finish"}</button>}
      </div>
      <details className="panel">
        <summary>Ingredients for {servingsLabel(servings)}</summary>
        <ul>{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(scaleQty(ing.qty, recipe.servings, servings), ing.unit, ing.name)}</li>)}</ul>
      </details>
      <a className="text-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how<span className="sr-only"> on YouTube (opens in a new tab)</span></a>
    </section>
  );
}
