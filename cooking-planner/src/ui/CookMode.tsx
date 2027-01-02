import { useEffect, useRef, useState } from "react";
import { recipeById } from "../data/recipes";
import { anyRunning, formatTimer, loadSessions, nextTimer, saveSessions, scaleStep, secondsLeft, settleTimers, startTimer, stepMinutes, toggleTimer, type CookSession, type CookSessions, type CookTimer } from "../lib/cook";
import { routeHash } from "../lib/route";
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

function useNow(active: boolean): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [active]);
  return Date.now();
}

/** Lives above the screens, so timers keep running and chime outside cook mode. */
export function useCooking() {
  const [sessions, setSessions] = useState<CookSessions>(() => settleTimers(loadSessions(Date.now(), (id) => recipeById(id)?.steps.length), Date.now()));
  const audio = useRef<AudioContext | null>(null);
  const running = anyRunning(sessions);

  useEffect(() => saveSessions(sessions), [sessions]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const t = Date.now();
      if (settleTimers(sessions, t) === sessions) return;
      chime(audio.current);
      setSessions((all) => settleTimers(all, t));
    };
    const id = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, sessions]);

  useEffect(() => () => {
    void audio.current?.close().catch(() => undefined);
    audio.current = null;
  }, []);

  return {
    sessions,
    /** Audio has to be unlocked by a tap before a later chime can play. */
    unlockAudio() {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().catch(() => undefined);
      } catch {
        audio.current = null;
      }
    },
    update(id: string, base: CookSession, fn: (s: CookSession) => CookSession) {
      const t = Date.now();
      setSessions((all) => ({ ...all, [id]: { ...fn({ ...(all[id] ?? base), servings: base.servings, date: base.date }), updatedAt: t } }));
    },
    clear(id: string) {
      setSessions((all) => {
        const { [id]: _gone, ...rest } = all;
        return rest;
      });
    },
  };
}

export type Cooking = ReturnType<typeof useCooking>;

/** Shown outside cook mode while a timer is set. */
export function TimerBanner({ cooking }: { cooking: Cooking }) {
  const next = nextTimer(cooking.sessions, useNow(anyRunning(cooking.sessions)));
  const recipe = next ? recipeById(next.id) : undefined;
  if (!next || !recipe) return null;
  const done = next.left === 0;
  return (
    <a className={done ? "timer-banner done" : "timer-banner"} href={routeHash("cook", recipe.id, next.session.date)}>
      <strong role="timer">{done ? "Time’s up" : formatTimer(next.left)}</strong>
      <span>{recipe.title} · back to cooking</span>
      <span className="sr-only" role="alert">{done ? `Time is up for ${recipe.title}.` : ""}</span>
    </a>
  );
}

export function CookMode({ recipe, servings, date, cooking, onClose, onDone }: {
  recipe: Recipe;
  servings: number;
  date?: string;
  cooking: Cooking;
  onClose: () => void;
  onDone?: () => void;
}) {
  const base: CookSession = { step: 0, timers: {}, servings, date, updatedAt: 0 };
  const { step, timers } = cooking.sessions[recipe.id] ?? base;
  const now = useNow(Object.values(timers).some((t) => t.endsAt != null));
  const awake = useWakeLock();
  const factor = servings / recipe.servings;
  const text = scaleStep(recipe.steps[step] ?? "", factor);
  const mins = stepMinutes(text);
  const timer = timers[step];
  const isLast = step >= recipe.steps.length - 1;

  const setStep = (next: number) => cooking.update(recipe.id, base, (s) => ({ ...s, step: next }));

  function setTimer(value: CookTimer | null) {
    cooking.update(recipe.id, base, (s) => {
      const next = { ...s.timers };
      if (value) next[step] = value;
      else delete next[step];
      return { ...s, timers: next };
    });
  }

  function start(minutes: number) {
    cooking.unlockAudio();
    setTimer(startTimer(minutes * 60, Date.now()));
  }

  function finish() {
    cooking.clear(recipe.id);
    (onDone ?? onClose)();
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
              : <button type="button" className="ghost" onClick={() => { cooking.unlockAudio(); setTimer(toggleTimer(timer, Date.now())); }}>{timer.endsAt != null ? "Pause timer" : "Resume timer"}</button>}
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
        {isLast && <button type="button" className="solid" onClick={finish}>{onDone ? "Done, mark cooked" : "Finish"}</button>}
      </div>
      <details className="panel">
        <summary>Ingredients for {servingsLabel(servings)}</summary>
        <ul>{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(scaleQty(ing.qty, recipe.servings, servings), ing.unit, ing.name)}</li>)}</ul>
      </details>
      <a className="text-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how<span className="sr-only"> on YouTube (opens in a new tab)</span></a>
    </section>
  );
}
