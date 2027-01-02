/** Shapes exchanged between the Worker and the browser. The only credential that ever crosses is a
 * newly created health upload token, shown once so it can be pasted into the iPhone Shortcut. */

export type ServiceId = "nest" | "ring" | "tuya" | "garage";

export type ServiceState = "connected" | "demo" | "setup" | "authorize" | "error";

export interface ServiceStatus {
  id: ServiceId;
  state: ServiceState;
  message?: string;
  /** Names (never values) of settings still missing. */
  missing?: string[];
  /** True when the data shown is the last good copy after a failed refresh. */
  stale?: boolean;
}

export type ThermoMode = "HEAT" | "COOL" | "HEATCOOL" | "OFF";

export interface Thermostat {
  id: string;
  name: string;
  online: boolean;
  ambient: number | null;
  humidity: number | null;
  mode: ThermoMode;
  modes: ThermoMode[];
  heat: number | null;
  cool: number | null;
  eco: boolean;
  ecoAvailable: boolean;
  hvac: "HEATING" | "COOLING" | "OFF";
}

export type EventKind = "motion" | "person" | "doorbell" | "sound" | "live" | "other";

export interface CameraEvent {
  id: string;
  kind: EventKind;
  at: number;
  /** Same-origin path to a stored preview, if one exists. */
  media?: { url: string; type: "image" | "video" };
}

export interface Camera {
  id: string;
  provider: "nest" | "ring";
  name: string;
  doorbell: boolean;
  online: boolean;
  battery: number | null;
  light: boolean | null;
  siren: boolean | null;
  live: boolean;
  liveNote?: string;
  snapshot: { url: string; type: "image" | "video"; at?: number } | null;
  canRefreshSnapshot: boolean;
  events: CameraEvent[];
  eventsNote?: string;
}

export interface WaterSchedule {
  id: string;
  /** Local time at home, "HH:MM". */
  time: string;
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  minutes: number;
  enabled: boolean;
}

export interface WaterTap {
  name: string;
  online: boolean;
  on: boolean;
  startedAt: number | null;
  endsAt: number | null;
  battery: number | null;
  batteryState: string | null;
  workState: string | null;
  lastRunSeconds: number | null;
  deviceTimer: boolean;
  maxMinutes: number;
  schedules: WaterSchedule[];
  nextRun: { at: number; minutes: number } | null;
  warning?: string;
}

export type DoorState = "open" | "closed" | "opening" | "closing" | "partial" | "unknown";

export interface Garage {
  state: DoorState;
  position: number | null;
  obstructed: boolean | null;
  light: boolean | null;
}

export interface HomeState {
  demo: boolean;
  user: string;
  now: number;
  timezone: string;
  services: Record<ServiceId, ServiceStatus>;
  thermostats: Thermostat[];
  cameras: Camera[];
  water: WaterTap | null;
  garage: Garage | null;
}

export type Action =
  | { type: "thermo.mode"; id: string; mode: ThermoMode }
  | { type: "thermo.set"; id: string; heat?: number; cool?: number }
  | { type: "thermo.eco"; id: string; on: boolean }
  | { type: "camera.light"; id: string; on: boolean }
  | { type: "camera.siren"; id: string; on: boolean }
  | { type: "water.start"; minutes: number }
  | { type: "water.stop" }
  | { type: "schedule.save"; schedule: Omit<WaterSchedule, "id"> & { id?: string } }
  | { type: "schedule.delete"; id: string }
  | { type: "garage.open" }
  | { type: "garage.close" }
  | { type: "garage.stop" }
  | { type: "garage.light"; on: boolean }
  | { type: "nest.disconnect" }
  | { type: "health.workout"; date: string; workout: string; minutes: number }
  | { type: "health.workout.delete"; id: string }
  | { type: "health.device.add"; name: string }
  | { type: "health.device.revoke"; id: string }
  | { type: "health.clear" }
  | { type: "demo.garage"; on: boolean }
  | { type: "demo.reset" };

export interface AuditEntry {
  id: number;
  at: number;
  actor: string;
  service: string;
  action: string;
  summary: string;
  outcome: "ok" | "failed" | "denied" | "pending";
  detail: string | null;
}

export interface ActionResult extends HomeState {
  /** Present once, right after a health upload token is created. */
  newToken?: string;
}

export interface LiveAnswer {
  session: string;
  sdp: string;
  expiresAt: number;
}

export const TEMP_MIN = 10;
export const TEMP_MAX = 30;
export const TEMP_GAP = 1.5;
export const MAX_SCHEDULES = 10;

/** Actions that move something physical in a way that needs a deliberate yes. Enforced on the server. */
export function needsConfirmation(a: Action): boolean {
  switch (a.type) {
    case "garage.open":
    case "garage.close":
    case "water.start":
    case "nest.disconnect":
    case "health.device.add":
    case "health.device.revoke":
    case "health.clear":
      return true;
    case "camera.siren":
      return a.on;
    case "schedule.save":
      return a.schedule.enabled;
    default:
      return false;
  }
}

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeDays(days: number[]): string {
  const key = [...days].sort().join("");
  if (key === "0123456") return "Every day";
  if (key === "12345") return "Weekdays";
  if (key === "06") return "Weekends";
  return [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYS[d]).join(", ");
}

export function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// ---------- health ----------

export const METRICS = ["steps", "distance_km", "active_kcal", "exercise_min", "sleep_min", "resting_hr", "avg_hr", "weight_kg"] as const;
export type Metric = (typeof METRICS)[number];

export interface HealthDay extends Record<Metric, number | null> {
  /** Local calendar date, YYYY-MM-DD. Sleep belongs to the morning you woke up. */
  date: string;
}

export interface Workout {
  id: string;
  date: string;
  type: string;
  minutes: number;
  kcal: number | null;
  distance_km: number | null;
  manual: boolean;
}

export interface HealthDevice {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface HealthState {
  today: string;
  days: HealthDay[];
  workouts: Workout[];
  lastSync: number | null;
  latestWeight: { date: string; kg: number } | null;
  devices: HealthDevice[];
  ingestUrl: string;
  stepGoal: number;
}

export const WORKOUT_TYPES = ["Walk", "Run", "Cycle", "Strength", "Yoga", "Swim", "Sport", "Other"];
