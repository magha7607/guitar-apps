import type { CameraEvent, DoorState, EventKind, HealthDay, Metric, Thermostat, ThermoMode } from "../shared/types";

export const deg = (n: number | null | undefined) => (n === null || n === undefined ? "–" : `${Number.isInteger(n) ? n : n.toFixed(1)}°`);
export const MODE_LABEL: Record<ThermoMode, string> = { HEAT: "Heat", COOL: "Cool", HEATCOOL: "Heat · Cool", OFF: "Off" };
export const EVENT_LABEL: Record<EventKind, string> = { motion: "Motion", person: "Person", doorbell: "Doorbell", sound: "Sound", live: "Live view", other: "Activity" };
export const DOOR_LABEL: Record<DoorState, string> = { open: "Open", closed: "Closed", opening: "Opening…", closing: "Closing…", partial: "Partly open", unknown: "Unknown" };

export function thermoLine(t: Thermostat) {
  if (!t.online) return "Offline";
  if (t.mode === "OFF") return "Off";
  const target = t.mode === "HEATCOOL" || t.eco ? `${deg(t.heat)}–${deg(t.cool)}` : deg(t.mode === "HEAT" ? t.heat : t.cool);
  if (t.eco) return `Eco · ${target}`;
  if (t.hvac === "HEATING") return `Heating to ${deg(t.heat)}`;
  if (t.hvac === "COOLING") return `Cooling to ${deg(t.cool)}`;
  return `${MODE_LABEL[t.mode]} · set to ${target}`;
}

export function ago(at: number, now: number) {
  const m = Math.floor((now - at) / 60_000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} hr ago`;
  const d = Math.floor(m / 1440);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}
export const clock = (at: number, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(at);
export const dayClock = (at: number, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(at);
export const fullClock = (at: number, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(at);

export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
export function duration(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
}
export const runLength = (sec: number) => (sec < 60 ? `${sec} sec` : duration(sec / 60));
export const eventLine = (e: CameraEvent | undefined, now: number) => (e ? `${EVENT_LABEL[e.kind]} · ${ago(e.at, now)}` : "No recent events");

// ---------- health ----------

export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const dateLabel = (d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) =>
  new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`));
export const relDate = (d: string, today: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : dateLabel(d));

export interface MetricInfo {
  label: string;
  unit: string;
  color: string;
  kind: "bar" | "line";
  /** Totals that build up through the day. */
  cumulative?: boolean;
  fmt: (n: number) => string;
}
const int = (n: number) => Math.round(n).toLocaleString("en-CA");
const one = (n: number) => n.toFixed(1);
export const METRIC_INFO: Record<Metric, MetricInfo> = {
  steps: { label: "Steps", unit: "", color: "var(--green)", kind: "bar", cumulative: true, fmt: int },
  distance_km: { label: "Distance", unit: "km", color: "var(--teal)", kind: "bar", cumulative: true, fmt: one },
  active_kcal: { label: "Active energy", unit: "kcal", color: "var(--orange)", kind: "bar", cumulative: true, fmt: int },
  exercise_min: { label: "Exercise", unit: "min", color: "var(--lime)", kind: "bar", cumulative: true, fmt: int },
  sleep_min: { label: "Sleep", unit: "", color: "var(--indigo)", kind: "bar", fmt: duration },
  resting_hr: { label: "Resting HR", unit: "bpm", color: "var(--red)", kind: "line", fmt: int },
  avg_hr: { label: "Avg heart rate", unit: "bpm", color: "var(--pink)", kind: "line", fmt: int },
  weight_kg: { label: "Weight", unit: "kg", color: "var(--blue)", kind: "line", fmt: one },
};
export const withUnit = (m: Metric, n: number) => `${METRIC_INFO[m].fmt(n)}${METRIC_INFO[m].unit ? ` ${METRIC_INFO[m].unit}` : ""}`;

export interface Point {
  date: string;
  value: number | null;
}
export function series(days: HealthDay[], m: Metric, end: string, n: number): Point[] {
  const by = new Map(days.map((d) => [d.date, d[m]]));
  return Array.from({ length: n }, (_, i) => {
    const date = addDays(end, i - n + 1);
    return { date, value: by.get(date) ?? null };
  });
}
const mean = (pts: Point[]) => {
  const v = pts.flatMap((p) => (p.value === null ? [] : [p.value]));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Average over the window and the change from the window before. Today's partial totals are left out. */
export function trend(days: HealthDay[], m: Metric, today: string, n: number) {
  const points = series(days, m, today, n);
  const end = METRIC_INFO[m].cumulative ? addDays(today, -1) : today;
  const avg = mean(series(days, m, end, n)) ?? mean(points);
  const prev = mean(series(days, m, addDays(end, -n), n));
  return { points, avg, change: avg !== null && prev !== null ? avg - prev : null };
}
