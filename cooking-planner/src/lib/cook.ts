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
  return step.replace(/(?:(\d+) (?=\d+\/))?(\d+\/\d+|\d+(?:\.\d+)?) (cups?|tbsp|tsp)\b/g, (_all, whole: string | undefined, amount: string, unit: string) => {
    const [top, bottom] = amount.split("/").map(Number);
    const qty = Number(whole ?? 0) + (bottom ? top! / bottom : top!);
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

/** Progress through one recipe in cook mode, kept while the cook looks elsewhere. */
export interface CookSession {
  step: number;
  timers: Record<number, CookTimer>;
  servings: number;
  date?: string;
  /** Epoch ms of the last change. */
  updatedAt: number;
}

export type CookSessions = Record<string, CookSession>;

export const COOK_KEY = "cook-by-eight-cooking";
const SESSION_TTL = 6 * 60 * 60 * 1000;

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Drops stale or damaged sessions. `stepsIn` returns how many steps a recipe has. */
export function parseSessions(raw: unknown, now: number, stepsIn: (id: string) => number | undefined): CookSessions {
  const out: CookSessions = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const [id, value] of Object.entries(raw)) {
    const count = stepsIn(id);
    const s = value as Partial<CookSession> | null;
    if (!count || !s || !isNum(s.updatedAt) || now - s.updatedAt > SESSION_TTL || !isNum(s.servings) || s.servings <= 0) continue;
    const timers: Record<number, CookTimer> = {};
    for (const [k, t] of Object.entries(s.timers ?? {})) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= count || !t || !isNum(t.left) || t.left < 0) continue;
      if (t.endsAt === null || isNum(t.endsAt)) timers[i] = { endsAt: t.endsAt, left: t.left };
    }
    out[id] = {
      step: isNum(s.step) && Number.isInteger(s.step) ? Math.min(Math.max(0, s.step), count - 1) : 0,
      timers,
      servings: s.servings,
      ...(typeof s.date === "string" ? { date: s.date } : {}),
      updatedAt: s.updatedAt,
    };
  }
  return out;
}

export function loadSessions(now: number, stepsIn: (id: string) => number | undefined): CookSessions {
  try {
    return parseSessions(JSON.parse(localStorage.getItem(COOK_KEY) ?? "{}"), now, stepsIn);
  } catch {
    return {};
  }
}

export function saveSessions(sessions: CookSessions): void {
  try {
    if (Object.keys(sessions).length === 0) localStorage.removeItem(COOK_KEY);
    else localStorage.setItem(COOK_KEY, JSON.stringify(sessions));
  } catch {
    /* timers still work in memory */
  }
}

export function anyRunning(sessions: CookSessions): boolean {
  return Object.values(sessions).some((s) => Object.values(s.timers).some((t) => t.endsAt != null));
}

/** Stops every timer that has run out. Returns the same object when none has. */
export function settleTimers(sessions: CookSessions, now: number): CookSessions {
  let out = sessions;
  for (const [id, s] of Object.entries(sessions)) {
    const done = Object.entries(s.timers).filter(([, t]) => t.endsAt != null && secondsLeft(t, now) === 0);
    if (done.length === 0) continue;
    const timers = { ...s.timers };
    for (const [k] of done) timers[Number(k)] = { endsAt: null, left: 0 };
    out = { ...out, [id]: { ...s, timers } };
  }
  return out;
}

/** The timer worth showing outside cook mode: a finished one first, then the soonest. */
export function nextTimer(sessions: CookSessions, now: number): { id: string; session: CookSession; left: number } | null {
  let best: { id: string; session: CookSession; left: number } | null = null;
  for (const [id, session] of Object.entries(sessions)) {
    for (const t of Object.values(session.timers)) {
      const left = secondsLeft(t, now);
      if (!best || left < best.left) best = { id, session, left };
    }
  }
  return best;
}
