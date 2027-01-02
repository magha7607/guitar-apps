import type { Db } from "./health/store";
import type { Fetch } from "./util";

export const SECRET_NAMES = [
  "OWNER_EMAIL",
  "ACCESS_TEAM_DOMAIN",
  "ACCESS_AUD",
  "TOKEN_ENCRYPTION_KEY",
  "NEST_PROJECT_ID",
  "NEST_CLIENT_ID",
  "NEST_CLIENT_SECRET",
  "NEST_PUBSUB_SUBSCRIPTION",
  "NEST_PUBSUB_KEY",
  "RING_REFRESH_TOKEN",
  "TUYA_ACCESS_ID",
  "TUYA_ACCESS_SECRET",
  "TUYA_DEVICE_ID",
  "GARAGE_ACCESS_CLIENT_ID",
  "GARAGE_ACCESS_CLIENT_SECRET",
  "GARAGE_BASIC_AUTH",
] as const;

export const VAR_NAMES = [
  "APP_ORIGIN",
  "DEMO_MODE",
  "HOME_TIMEZONE",
  "TUYA_REGION",
  "TUYA_SWITCH_CODE",
  "TUYA_COUNTDOWN_CODE",
  "WATER_MAX_MINUTES",
  "GARAGE_URL",
  "GARAGE_DOOR_ENTITY",
] as const;

export type ConfigKey = (typeof SECRET_NAMES)[number] | (typeof VAR_NAMES)[number] | "LOCAL_DEV_BYPASS";
export type Config = Partial<Record<ConfigKey, string>>;

export function readConfig(env: object): Config {
  const source = env as Record<string, unknown>;
  const out: Config = {};
  for (const k of [...SECRET_NAMES, ...VAR_NAMES, "LOCAL_DEV_BYPASS"] as ConfigKey[]) {
    const v = source[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out;
}

export const missing = (c: Config, keys: ConfigKey[]) => keys.filter((k) => !c[k]);

export function maxWaterMinutes(c: Config): number {
  const n = Number(c.WATER_MAX_MINUTES ?? 60);
  return Number.isFinite(n) ? Math.min(120, Math.max(1, Math.round(n))) : 60;
}

export function timezone(c: Config): string {
  const tz = c.HOME_TIMEZONE ?? "America/Toronto";
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return tz;
  } catch {
    return "America/Toronto";
  }
}

export interface Deps {
  config: Config;
  fetch: Fetch;
  now: () => number;
  /** Private route to the garage controller, when bound. */
  garageFetch?: Fetch;
  /** D1 database for health data. */
  healthDb?: Db;
}
