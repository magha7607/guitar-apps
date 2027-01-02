import { ROUTINE_SECONDS } from "./drills";

/** Routine stopwatch that keeps running while the player visits other screens. */
let banked = 0;
let startedAt: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export const routineTimer = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  running: () => startedAt != null,
  elapsed(now = Date.now()) {
    return Math.min(ROUTINE_SECONDS, banked + (startedAt == null ? 0 : (now - startedAt) / 1000));
  },
  start(now = Date.now()) {
    if (banked >= ROUTINE_SECONDS) banked = 0;
    if (startedAt == null) startedAt = now;
    emit();
  },
  pause(now = Date.now()) {
    banked = routineTimer.elapsed(now);
    startedAt = null;
    emit();
  },
  seek(seconds: number, now = Date.now()) {
    banked = Math.max(0, Math.min(ROUTINE_SECONDS, seconds));
    if (startedAt != null) startedAt = now;
    emit();
  },
};
