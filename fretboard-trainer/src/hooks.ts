import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import { pluck } from "./audio/engine";
import { metronome } from "./audio/metronome";
import { withPrefs, type Prefs, type Store } from "./storage/progress";

export type SetStore = Dispatch<SetStateAction<Store>>;
export type Orientation = "horizontal" | "vertical";

export function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setOn(mq.matches);
    fn();
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [query]);
  return on;
}

export function usePrefs(setStore: SetStore) {
  return useCallback((patch: Partial<Prefs>) => setStore((s) => withPrefs(s, patch)), [setStore]);
}

/** Current metronome beat. Only components that draw it re-render on each tick. */
export function useBeat(): number {
  return useSyncExternalStore(subscribeBeat, () => metronome.beat);
}
const subscribeBeat = (fn: () => void) => {
  const off = metronome.onBeat(fn);
  const offState = metronome.onState(fn);
  return () => {
    off();
    offState();
  };
};
const subscribeState = (fn: () => void) => {
  const off = metronome.onState(fn);
  return () => {
    off();
  };
};
export function useMetroRunning(): boolean {
  return useSyncExternalStore(subscribeState, () => metronome.running);
}

export function toggleMetronome() {
  if (metronome.running) metronome.pause();
  else metronome.start();
}

/** Timeouts that are cleared together and on unmount. */
export function useTimers() {
  const ids = useRef<number[]>([]);
  const clear = useCallback(() => {
    ids.current.forEach((id) => window.clearTimeout(id));
    ids.current = [];
  }, []);
  const after = useCallback((ms: number, fn: () => void) => {
    ids.current.push(window.setTimeout(fn, ms));
  }, []);
  useEffect(() => clear, [clear]);
  return { after, clear };
}

/** Plays a timed sequence and reports which event is sounding. */
export function useSequence(sound: boolean) {
  const { after, clear } = useTimers();
  const [playing, setPlaying] = useState<string | null>(null);
  const [current, setCurrent] = useState<{ s: number; f: number } | null>(null);
  const stop = useCallback(() => {
    clear();
    setPlaying(null);
    setCurrent(null);
  }, [clear]);
  const play = useCallback(
    (id: string, events: { s: number; f: number; ms: number }[], tail = 400) => {
      clear();
      if (!events.length) return;
      setPlaying(id);
      setCurrent(null);
      for (const e of events) {
        after(e.ms, () => {
          setCurrent({ s: e.s, f: e.f });
          if (sound) pluck(e.s, e.f);
        });
      }
      after(Math.max(...events.map((e) => e.ms)) + tail, stop);
    },
    [after, clear, sound, stop],
  );
  return { playing, current, play, stop };
}

/** Keeps the screen awake while `active`, where the browser allows it. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (l) => {
          if (done) void l.release().catch(() => undefined);
          else lock = l;
        },
        () => undefined,
      );
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

export function useVibration() {
  const [vibe, setVibe] = useState<{ s: number; f: number } | null>(null);
  const { after, clear } = useTimers();
  const trigger = useCallback(
    (s: number, f: number) => {
      clear();
      setVibe({ s, f });
      after(280, () => setVibe(null));
    },
    [after, clear],
  );
  return [vibe, trigger] as const;
}
