import { METRICS, type Metric } from "../../shared/types";
import { arr, bad, type Json, obj } from "../util";

export type DayValues = Partial<Record<Metric, number>>;
export interface ParsedWorkout {
  date: string;
  type: string;
  minutes: number;
  kcal: number | null;
  distance_km: number | null;
  key: string;
}
export interface Parsed {
  days: Map<string, DayValues>;
  workouts: ParsedWorkout[];
  skipped: string[];
}

const DAY = 86_400_000;
const MAX_DAYS = 62;
const MAX_AGE_DAYS = 400;
const MAX_LINES = 5000;

interface Spec {
  min: number;
  max: number;
  agg: "sum" | "avg" | "last";
  units: Record<string, number>;
  /** Shortcuts' name for this sample type, to catch a misconfigured action. */
  label?: RegExp;
}

const HR = { bpm: 1, "count/min": 1, "counts/min": 1, "beats/min": 1, "/min": 1 };
const TIME = { min: 1, mins: 1, minute: 1, minutes: 1, m: 1, s: 1 / 60, sec: 1 / 60, seconds: 1 / 60, h: 60, hr: 60, hrs: 60, hour: 60, hours: 60 };
const DIST = { km: 1, m: 0.001, mi: 1.609344, mile: 1.609344, miles: 1.609344, ft: 0.0003048, yd: 0.0009144 };
const ENERGY = { kcal: 1, cal: 1, calories: 1, kj: 1 / 4.184, j: 1 / 4184 };

export const SPECS: Record<Metric, Spec> = {
  steps: { min: 0, max: 150_000, agg: "sum", units: { count: 1, steps: 1, step: 1 }, label: /step/i },
  distance_km: { min: 0, max: 300, agg: "sum", units: DIST, label: /distance/i },
  active_kcal: { min: 0, max: 15_000, agg: "sum", units: ENERGY, label: /active/i },
  exercise_min: { min: 0, max: 1440, agg: "sum", units: TIME, label: /exercise/i },
  sleep_min: { min: 1, max: 1440, agg: "sum", units: TIME, label: /sleep/i },
  resting_hr: { min: 25, max: 200, agg: "avg", units: HR, label: /resting/i },
  avg_hr: { min: 25, max: 230, agg: "avg", units: HR, label: /^heart ?rate$/i },
  weight_kg: { min: 20, max: 350, agg: "last", units: { kg: 1, kgs: 1, lb: 0.45359237, lbs: 0.45359237, st: 6.35029318, g: 0.001 }, label: /weight|body ?mass/i },
};

/** Accepted field names for daily totals: [metric, multiplier]. */
const FIELDS: Record<string, [Metric, number]> = {
  steps: ["steps", 1],
  distance_km: ["distance_km", 1],
  distance_mi: ["distance_km", DIST.mi],
  active_kcal: ["active_kcal", 1],
  active_kj: ["active_kcal", ENERGY.kj],
  exercise_min: ["exercise_min", 1],
  sleep_min: ["sleep_min", 1],
  sleep_hours: ["sleep_min", 60],
  sleep_seconds: ["sleep_min", 1 / 60],
  resting_hr: ["resting_hr", 1],
  avg_hr: ["avg_hr", 1],
  weight_kg: ["weight_kg", 1],
  weight_lb: ["weight_kg", 0.45359237],
};

/** Sample lists: one "start|value|unit|type" line per sample. */
const SAMPLES: Record<string, Metric> = {
  steps_samples: "steps",
  distance_samples: "distance_km",
  energy_samples: "active_kcal",
  exercise_samples: "exercise_min",
  resting_hr_samples: "resting_hr",
  hr_samples: "avg_hr",
  weight_samples: "weight_kg",
};

export function localDate(at: number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && !v.trim());

/** Shortcuts sends numbers as text, often with thousands separators or a unit. */
export function parseNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = v.trim().replace(/[\s\u00a0\u202f]/g, "").match(/^(-?[\d.,]+)/);
  if (!m) return null;
  let s = m[1];
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Sleep can arrive as a clock-style duration such as "7:25:10" or "28:09". */
function parseDuration(v: unknown, k: number): number | null {
  const m = typeof v === "string" ? v.trim().match(/^(?:(\d+):)?(\d{1,3}):(\d{2})$/) : null;
  if (m) return Number(m[1] ?? 0) * 60 + Number(m[2]) + Number(m[3]) / 60;
  const n = parseNumber(v);
  return n === null ? null : n * k;
}

function unitIn(v: unknown): string {
  return typeof v === "string" ? (v.trim().match(/^-?[\d.,\s\u00a0\u202f]+([a-zA-Z/].*)$/)?.[1].trim() ?? "") : "";
}

function validDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Rewrite Shortcuts' default wording, such as "Jan 31, 2027 at 8:05 p.m.", as an ISO timestamp. */
function fromWords(s: string): string {
  if (s.length > 80) return s;
  const t = s.toLowerCase().replace(/,/g, " ").replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s+/, "");
  const us = t.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2})\s+(\d{4})(.*)$/);
  const intl = us ? null : t.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4})(.*)$/);
  if (!us && !intl) return s;
  const [mon, day, year, rest] = us ? [us[1], us[2], us[3], us[4]] : [intl![2], intl![1], intl![3], intl![4]];
  const month = MONTHS.indexOf(mon) + 1;
  if (!month) return s;
  const two = (n: number | string) => String(n).padStart(2, "0");
  const date = `${year}-${two(month)}-${two(day)}`;
  const c = rest.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])?/);
  if (!c) return rest.trim() ? s : date;
  let hour = Number(c[1]);
  if (c[4]) hour = (hour % 12) + (c[4] === "p" ? 12 : 0);
  return `${date}T${two(hour)}:${c[2]}:${c[3] ?? "00"}`;
}

/** Read a timestamp. The calendar date is the one on the phone's own clock. */
export function parseTime(v: unknown, tz: string): { at: number; date: string; offset: number } | null {
  if (typeof v !== "string") return null;
  const s = /^\d{4}-/.test(v.trim()) ? v.trim() : fromWords(v.trim());
  if (validDate(s)) return { at: Date.parse(`${s}T12:00:00Z`), date: s, offset: 0 };
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i);
  if (!m || !validDate(m[1])) return null;
  let zone = (m[4] ?? "").toUpperCase();
  if (/^[+-]\d{4}$/.test(zone)) zone = `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const naive = Date.parse(`${m[1]}T${m[2]}Z`);
  if (Number.isNaN(naive)) return null;
  if (zone) {
    const at = Date.parse(`${m[1]}T${m[2]}${zone}`);
    return Number.isNaN(at) ? null : { at, date: m[1], offset: naive - at };
  }
  // No zone given: assume home time.
  const f = new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "medium" }).format(naive);
  const offset = Date.parse(`${f.replace(" ", "T")}Z`) - naive;
  return { at: naive - offset, date: m[1], offset };
}

function convert(metric: Metric, value: unknown, unit?: unknown): number | null {
  const n = parseNumber(value);
  if (n === null) return null;
  const u = (typeof unit === "string" && unit.trim() ? unit.trim() : unitIn(value)).toLowerCase();
  // Counts and heart rate have one sensible unit each.
  if (!u || metric === "steps" || metric === "avg_hr" || metric === "resting_hr") return n;
  const k = SPECS[metric].units[u];
  return k === undefined ? null : n * k;
}

const lines = (v: unknown): string[][] =>
  (typeof v === "string" ? v.split(/\r?\n/) : arr(v).filter((x) => typeof x === "string"))
    .map((l: string) => l.trim())
    .filter(Boolean)
    .slice(0, MAX_LINES)
    .map((l: string) => l.split("|").map((p) => p.trim()));

const round = (metric: Metric, n: number) => (metric === "distance_km" ? Math.round(n * 100) / 100 : metric === "weight_kg" ? Math.round(n * 10) / 10 : Math.round(n));

type Span = [number, number];
function unionMinutes(spans: Span[]): number {
  let total = 0;
  let end = -Infinity;
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (b <= end) continue;
    total += b - Math.max(a, end);
    end = b;
  }
  return total / 60_000;
}

export function parseHealth(input: unknown, now: number, tz: string): Parsed {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw bad("Send a JSON object.");
  const body = obj(input);
  const today = localDate(now, tz);
  const out: Parsed = { days: new Map(), workouts: [], skipped: [] };
  const skip = (why: string) => {
    if (out.skipped.length < 20 && !out.skipped.includes(why)) out.skipped.push(why);
  };
  const inRange = (d: string) => d <= addDays(today, 1) && d >= addDays(today, -MAX_AGE_DAYS);

  const put = (date: string, metric: Metric, value: number) => {
    const spec = SPECS[metric];
    if (!inRange(date)) return skip(`${metric}: date out of range`);
    if (value < spec.min || value > spec.max) return skip(`${metric}: value out of range`);
    if (!out.days.has(date) && out.days.size >= MAX_DAYS) return skip(`more than ${MAX_DAYS} days in one upload`);
    out.days.set(date, { ...out.days.get(date), [metric]: round(metric, value) });
  };

  const addWorkout = (w: Record<string, Json>, fallback: string) => {
    if (out.workouts.length >= 100) return skip("too many workouts");
    const type = typeof w.type === "string" ? w.type.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) : "";
    const start = parseTime(w.start, tz);
    const end = parseTime(w.end, tz);
    const date = start?.date ?? parseTime(w.date, tz)?.date ?? fallback;
    const minutes = !blank(w.minutes) ? parseNumber(w.minutes) : !blank(w.seconds) ? (parseNumber(w.seconds) ?? 0) / 60 : start && end ? (end.at - start.at) / 60_000 : null;
    if (!type || minutes === null || minutes < 1 || minutes > 1440 || !inRange(date)) return skip("workout: needs a type and minutes");
    const opt = (metric: Metric, v: unknown) => {
      const n = blank(v) ? null : convert(metric, v);
      return n !== null && n > 0 && n <= SPECS[metric].max ? round(metric, n) : null;
    };
    out.workouts.push({
      date, type, minutes: Math.round(minutes), kcal: opt("active_kcal", w.kcal), distance_km: opt("distance_km", w.distance_km),
      // Same workout sent twice lands on the same key.
      key: `${date}|${type.toLowerCase()}|${start ? start.at : Math.round(minutes)}`,
    });
  };

  const readDay = (d: Record<string, Json>) => {
    let date = today;
    if (!blank(d.date)) {
      const t = parseTime(d.date, tz);
      if (!t) throw bad('Use the format 2027-01-31 for "date".');
      date = t.date;
    }
    for (const [field, [metric, k]] of Object.entries(FIELDS)) {
      if (blank(d[field])) continue;
      const raw = parseNumber(d[field]);
      const n = metric === "sleep_min" ? parseDuration(d[field], k) : raw === null ? null : raw * k;
      // An occasional reading, such as weight, can carry its own date.
      const own = d[`${metric.split("_")[0]}_date`] ?? d[`${field}_date`];
      const when = blank(own) ? date : parseTime(own, tz)?.date;
      if (n === null) skip(`${field}: not a number`);
      else if (!when) skip(`${field}: unreadable date`);
      else if (n === 0 && (SPECS[metric].agg !== "sum" || metric === "sleep_min")) continue; // Shortcuts reports 0 when nothing was found
      else put(when, metric, n);
    }
    const list = typeof d.workouts === "string"
      ? lines(d.workouts).map(([type, minutes, kcal, distance_km, start]) => ({ type, minutes, kcal, distance_km, start }))
      : Array.isArray(d.workouts) ? d.workouts : d.workouts ? [d.workouts] : [];
    for (const w of list) addWorkout(obj(w), date);
  };

  // "In the last N days" starts mid-day, so that first day is incomplete.
  const windowDays = parseNumber(body.window_days);
  const sent = parseTime(body.sent_at, tz)?.date ?? today;
  const firstFull = windowDays && windowDays >= 2 ? addDays(sent, 1 - Math.floor(windowDays)) : "";

  readDay(body);
  for (const d of arr(body.days).slice(0, MAX_DAYS)) readDay(obj(d));

  for (const [field, metric] of Object.entries(SAMPLES)) {
    const spec = SPECS[metric];
    const rows = lines(body[field]);
    // If the Shortcut's filter was left on another type, refuse to file it here.
    const wrong = rows.find((r) => r[3] && !spec.label!.test(r[3]) && METRICS.some((o) => SPECS[o].label!.test(r[3])));
    if (wrong) {
      skip(`${field}: the Shortcut sent "${wrong[3].slice(0, 40)}" instead`);
      continue;
    }
    const byDay = new Map<string, { at: number; v: number }[]>();
    for (const [start, value, unit] of rows) {
      const t = parseTime(start, tz);
      const v = convert(metric, value, unit);
      if (!t || v === null) {
        skip(`${field}: unreadable sample`);
        continue;
      }
      if (spec.agg === "sum" ? t.date < firstFull : v <= 0) continue;
      const list = byDay.get(t.date) ?? [];
      list.push({ at: t.at, v });
      byDay.set(t.date, list);
    }
    for (const [date, list] of byDay) {
      const sum = list.reduce((a, b) => a + b.v, 0);
      put(date, metric, spec.agg === "sum" ? sum : spec.agg === "avg" ? sum / list.length : list.sort((a, b) => b.at - a.at)[0].v);
    }
  }

  // Sleep: "start|end|stage". Overlaps from several sources are merged.
  const nights = new Map<string, { asleep: Span[]; bed: Span[] }>();
  for (const [a, b, stage = "Asleep"] of lines(body.sleep_samples)) {
    const s = parseTime(a, tz);
    const e = parseTime(b, tz);
    if (!s || !e || e.at <= s.at || e.at - s.at > DAY) {
      skip("sleep_samples: unreadable sample");
      continue;
    }
    // A night runs from 6 PM to 6 PM and is filed under the wake-up day.
    const date = new Date(s.at + s.offset + 6 * 3600_000).toISOString().slice(0, 10);
    if (firstFull && date <= firstFull) continue;
    const night = nights.get(date) ?? { asleep: [], bed: [] };
    nights.set(date, night);
    if (/awake/i.test(stage)) continue;
    (/bed/i.test(stage) ? night.bed : night.asleep).push([s.at, e.at]);
  }
  for (const [date, n] of nights) {
    // An iPhone on its own may only record time in bed.
    const spans = n.asleep.length ? n.asleep : n.bed;
    if (spans.length) put(date, "sleep_min", unionMinutes(spans));
  }

  return out;
}

export const emptyDay = (date: string) => ({ date, ...(Object.fromEntries(METRICS.map((m) => [m, null])) as Record<Metric, null>) });
