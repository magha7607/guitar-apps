/** Minutes for a step timer. Ranges use the low end so the cook checks early. */
export function stepMinutes(step: string): number | null {
  const match = step.match(/(\d+)(?:\s*(?:–|-|to)\s*\d+)?\s*(?:minutes|minute|mins|min)\b/i);
  const n = match ? Number(match[1]) : 0;
  return n > 0 ? n : null;
}

export interface Timer {
  step: number;
  totalSec: number;
  /** Epoch ms when it ends; null while paused. */
  endsAt: number | null;
  leftSec: number;
}

export function startTimer(step: number, minutes: number, now: number): Timer {
  const totalSec = Math.round(minutes * 60);
  return { step, totalSec, endsAt: now + totalSec * 1000, leftSec: totalSec };
}

/** Wall-clock based, so it stays right after the phone sleeps. */
export function secondsLeft(timer: Timer, now: number): number {
  if (timer.endsAt == null) return timer.leftSec;
  return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

export function toggleTimer(timer: Timer, now: number): Timer {
  if (timer.endsAt != null) return { ...timer, endsAt: null, leftSec: secondsLeft(timer, now) };
  return { ...timer, endsAt: now + timer.leftSec * 1000 };
}

export function formatTimer(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
