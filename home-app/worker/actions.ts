import { type Action, describeDays, formatClock, TEMP_MAX, TEMP_MIN, type ThermoMode } from "../shared/types";
import { arr, bad, type Json, obj } from "./util";

const id = (v: unknown) => {
  if (typeof v !== "string" || !/^[\w-]{1,200}$/.test(v)) throw bad("Unknown device.");
  return v;
};
const bool = (v: unknown) => {
  if (typeof v !== "boolean") throw bad("Expected on or off.");
  return v;
};
const temp = (v: unknown) => {
  if (v === undefined) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < TEMP_MIN || v > TEMP_MAX) throw bad(`Choose a temperature between ${TEMP_MIN}° and ${TEMP_MAX}°.`);
  return Math.round(v * 10) / 10;
};
const minutes = (v: unknown, max: number) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > max) throw bad(`Choose between 1 and ${max} minutes.`);
  return v;
};

const label = (v: unknown) => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) : "";
  if (!s) throw bad("Enter a name.");
  return s;
};

/** Rebuild an action from untrusted input, keeping only known fields in a fixed order. */
export function parseAction(input: unknown, maxMinutes: number): Action {
  const a: Record<string, Json> = obj(input);
  switch (a.type) {
    case "thermo.mode":
      if (!["HEAT", "COOL", "HEATCOOL", "OFF"].includes(a.mode)) throw bad("Unknown mode.");
      return { type: a.type, id: id(a.id), mode: a.mode as ThermoMode };
    case "thermo.set": {
      const heat = temp(a.heat);
      const cool = temp(a.cool);
      if (heat === undefined && cool === undefined) throw bad("Choose a temperature.");
      return { type: a.type, id: id(a.id), ...(heat !== undefined && { heat }), ...(cool !== undefined && { cool }) };
    }
    case "thermo.eco":
    case "camera.light":
    case "camera.siren":
      return { type: a.type, id: id(a.id), on: bool(a.on) };
    case "water.start":
      return { type: a.type, minutes: minutes(a.minutes, maxMinutes) };
    case "schedule.save": {
      const s = obj(a.schedule);
      if (typeof s.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) throw bad("Choose a start time.");
      const days = [...new Set(arr(s.days))].sort() as number[];
      if (!days.length || days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw bad("Choose at least one day.");
      return {
        type: a.type,
        schedule: { ...(s.id !== undefined && { id: id(s.id) }), time: s.time, days, minutes: minutes(s.minutes, maxMinutes), enabled: bool(s.enabled) },
      };
    }
    case "schedule.delete":
      return { type: a.type, id: id(a.id) };
    case "garage.light":
    case "demo.garage":
      return { type: a.type, on: bool(a.on) };
    case "health.workout": {
      if (typeof a.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(a.date) || Number.isNaN(Date.parse(a.date))) throw bad("Choose a date.");
      return { type: a.type, date: a.date, workout: label(a.workout), minutes: minutes(a.minutes, 600) };
    }
    case "health.workout.delete":
    case "health.device.revoke":
      return { type: a.type, id: id(a.id) };
    case "health.device.add":
      return { type: a.type, name: label(a.name) };
    case "health.clear":
    case "water.stop":
    case "garage.open":
    case "garage.close":
    case "garage.stop":
    case "nest.disconnect":
    case "demo.reset":
      return { type: a.type };
    default:
      throw bad("Unknown action.");
  }
}

export function serviceOf(a: Action): string {
  const area = a.type.split(".")[0];
  return { thermo: "nest", nest: "nest", camera: "ring", water: "tuya", schedule: "tuya", garage: "garage", health: "health" }[area] ?? "demo";
}

const MODE_NAMES: Record<ThermoMode, string> = { HEAT: "Heat", COOL: "Cool", HEATCOOL: "Heat · Cool", OFF: "Off" };

export function describe(a: Action, name: (id: string) => string): string {
  const onOff = (on: boolean) => (on ? "on" : "off");
  switch (a.type) {
    case "thermo.mode": return `Set ${name(a.id)} to ${MODE_NAMES[a.mode]}`;
    case "thermo.set": return `Set ${name(a.id)} to ${[a.heat, a.cool].filter((t) => t !== undefined).map((t) => `${t}°`).join("–")}`;
    case "thermo.eco": return `Turned ${onOff(a.on)} Eco on ${name(a.id)}`;
    case "camera.light": return `Turned ${onOff(a.on)} the ${name(a.id)} light`;
    case "camera.siren": return a.on ? `Sounded the ${name(a.id)} siren` : `Silenced the ${name(a.id)} siren`;
    case "water.start": return `Started water for ${a.minutes} min`;
    case "water.stop": return "Stopped water";
    case "schedule.save": {
      const s = a.schedule;
      return `${s.enabled ? "Saved" : "Paused"} schedule: ${describeDays(s.days)} at ${formatClock(s.time)} for ${s.minutes} min`;
    }
    case "schedule.delete": return "Deleted a watering schedule";
    case "garage.open": return "Opened the garage door";
    case "garage.close": return "Closed the garage door";
    case "garage.stop": return "Stopped the garage door";
    case "garage.light": return `Turned ${onOff(a.on)} the garage light`;
    case "nest.disconnect": return "Disconnected Google Nest";
    // Audit entries for health stay generic so readings live in one place only.
    case "health.workout": return "Logged a workout";
    case "health.workout.delete": return "Deleted a workout";
    case "health.device.add": return `Created a health upload token for ${a.name}`;
    case "health.device.revoke": return "Revoked a health upload token";
    case "health.clear": return "Deleted all health data";
    case "demo.garage": return a.on ? "Connected the demo garage door" : "Disconnected the demo garage door";
    case "demo.reset": return "Reset demo data";
  }
}
