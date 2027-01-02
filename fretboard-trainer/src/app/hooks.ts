import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import { stopAllNotes } from "../audio/engine";
import { metronome } from "../audio/metronome";
import type { Prefs, Store } from "../storage/progress";

export type SetStore = Dispatch<SetStateAction<Store>>;
export type Orientation = "horizontal" | "vertical";

export function setPrefs(setStore: SetStore, patch: Partial<Prefs>) {
  setStore((s) => ({ ...s, prefs: { ...s.prefs, ...patch } }));
}

export function useMedia(query: string) {
  const subscribe = useCallback((fn: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

function subscribeBeat(fn: () => void) {
  const off = metronome.onBeat(fn);
  const offState = metronome.onState(fn);
  return () => {
    off();
    offState();
  };
}

/** Current beat, 0 when stopped. Only components that show the beat re-render on it. */
export function useBeat() {
  return useSyncExternalStore(subscribeBeat, () => metronome.beat);
}

export function useMetroRunning() {
  return useSyncExternalStore(metronome.onState, () => metronome.running);
}

export function toggleMetronome() {
  if (metronome.running) metronome.pause();
  else metronome.start();
}

/** Timeouts for sequenced playback, cleared on unmount. */
export function useSequence() {
  const timers = useRef<number[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);

  const clear = useCallback(() => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);

  const stop = useCallback(() => {
    clear();
    stopAllNotes();
    setPlaying(null);
  }, [clear]);

  const run = useCallback((id: string, steps: { ms: number; fn: () => void }[], totalMs: number) => {
    clear();
    stopAllNotes();
    setPlaying(id);
    timers.current = steps.map((step) => window.setTimeout(step.fn, step.ms));
    timers.current.push(window.setTimeout(() => {
      timers.current = [];
      setPlaying(null);
    }, totalMs));
  }, [clear]);

  useEffect(() => () => {
    if (timers.current.length) stopAllNotes();
    clear();
  }, [clear]);

  return { playing, run, stop };
}

/** Briefly marks a string as vibrating. */
export function useVibration() {
  const [vibe, setVibe] = useState<{ s: number; f: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const trigger = useCallback((s: number, f: number) => {
    setVibe({ s, f });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setVibe(null), 280);
  }, []);
  return [vibe, trigger] as const;
}
