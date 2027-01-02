import { formatQty, formatUnit, roundKitchenQty } from "./grocery";

/** Longest timed span in a step, in minutes. Ranges like "5–7 minutes" use the lower end. */
export function stepMinutes(step: string): number | null {
  let best: number | null = null;
  for (const match of step.matchAll(/(\d+)(?:\s*(?:–|-|to)\s*\d+)?\s*(?:minutes?|mins?)\b/gi)) {
    const mins = Number(match[1]);
    if (mins > 0 && (best == null || mins > best)) best = mins;
  }
  return best;
}

/** Scales amounts written into a step, such as "4 cups water". */
export function scaleStep(step: string, factor: number): string {
  if (Math.abs(factor - 1) < 1e-9) return step;
  return step.replace(/(\d+\/\d+|\d+(?:\.\d+)?) (cups?|tbsp|tsp)\b/g, (_all, amount: string, unit: string) => {
    const [top, bottom] = amount.split("/").map(Number);
    const qty = bottom ? top! / bottom : top!;
    const base = unit.startsWith("cup") ? "cup" : unit;
    const rounded = roundKitchenQty(qty * factor, base);
    return `${formatQty(rounded)} ${formatUnit(base, rounded)}`;
  });
}

export interface CookTimer {
  /** Epoch ms when a running timer ends; null while paused. */
  endsAt: number | null;
  /** Seconds left while paused. */
  left: number;
}

export function startTimer(seconds: number, now: number): CookTimer {
  return { endsAt: now + seconds * 1000, left: seconds };
}

export function secondsLeft(timer: CookTimer, now: number): number {
  return timer.endsAt == null ? timer.left : Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

export function toggleTimer(timer: CookTimer, now: number): CookTimer {
  return timer.endsAt == null ? startTimer(timer.left, now) : { endsAt: null, left: secondsLeft(timer, now) };
}

export function formatTimer(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
