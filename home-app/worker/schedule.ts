import type { WaterSchedule } from "../shared/types";

function parts(at: number, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric",
  });
  const p: Record<string, number> = {};
  for (const { type, value } of f.formatToParts(at)) p[type] = Number(value);
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute };
}

const wall = (at: number, tz: string) => {
  const p = parts(at, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
};

/** Convert a wall-clock time (encoded as UTC ms) in `tz` to a real instant. */
function toInstant(local: number, tz: string): number {
  let guess = local - (wall(local, tz) - local);
  guess = local - (wall(guess, tz) - guess);
  return guess;
}

/** First run strictly after `after`. */
export function nextRun(s: Pick<WaterSchedule, "time" | "days">, after: number, tz: string): number | null {
  const [h, min] = s.time.split(":").map(Number);
  const today = parts(after, tz);
  for (let i = 0; i <= 8; i++) {
    const local = Date.UTC(today.y, today.m - 1, today.d + i, h, min);
    if (!s.days.includes(new Date(local).getUTCDay())) continue;
    const at = toInstant(local, tz);
    if (at > after) return at;
  }
  return null;
}

export function upcoming(list: WaterSchedule[], after: number, tz: string): { at: number; schedule: WaterSchedule } | null {
  let best: { at: number; schedule: WaterSchedule } | null = null;
  for (const schedule of list) {
    if (!schedule.enabled) continue;
    const at = nextRun(schedule, after, tz);
    if (at !== null && (!best || at < best.at)) best = { at, schedule };
  }
  return best;
}
