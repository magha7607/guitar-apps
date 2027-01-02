import { recipeById } from "../data/recipes";
import { sideById } from "../data/sides";
import { aggregateGroceries } from "./grocery";
import { cookingEvent, shoppingEvent, type CalendarEvent } from "./ics";
import { nextShopDate } from "./plan";
import { isValidDate, isValidTime, weekdayOf } from "./time";
import { DEFAULT_PREFS, type DayPlan, type Preferences, type SavedStore } from "./types";

/**
 * A calendar request small enough for a link. The server rebuilds the same events
 * from the recipe library, so nothing is stored and recipe text stays out of the URL.
 */
export interface CalendarRequest {
  /** One entry per planned night. `start` is set for nights that get an event. */
  days: { day: DayPlan; start?: string }[];
  shop?: { date: string; time: string; name: string; address?: string; have: number[]; check: string };
}

export const CALENDAR_PREFIX = "/cal/";
export const CALENDAR_PING = "cook-by-eight-calendar";
const MAX_DAYS = 14;
const MAX_LENGTH = 6000;

type PackedDay = [string, string, number, number, number, string, string];
interface Packed {
  v: 1;
  d: PackedDay[];
  s?: [string, string, string, string, string, string];
}

function fingerprint(keys: string[]): string {
  let h = 5381;
  for (const ch of keys.join(",")) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

export function mealRequest(day: DayPlan, start: string): CalendarRequest {
  return { days: [{ day, start }] };
}

export function planRequest(
  plan: DayPlan[],
  prefs: Preferences,
  today: string,
  store: SavedStore,
  pantryHave: Record<string, boolean>,
  startTimes: Record<string, string> | null,
): CalendarRequest {
  const items = aggregateGroceries(plan);
  return {
    days: plan.slice(0, MAX_DAYS).map((day) => ({
      day,
      start: startTimes && !day.leftoverFrom && !day.cooked && day.date >= today ? startTimes[day.date] ?? "19:00" : undefined,
    })),
    shop: {
      date: nextShopDate(today, prefs.shopDay),
      time: prefs.shopTime,
      name: store.name.slice(0, 80),
      address: store.address?.slice(0, 160) || undefined,
      have: items.flatMap((item, i) => (pantryHave[item.key] ? [i] : [])),
      check: fingerprint(items.map((i) => i.key)),
    },
  };
}

export function requestEvents(req: CalendarRequest): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  if (req.shop) {
    const { date, time, name, address, have, check } = req.shop;
    const items = aggregateGroceries(req.days.map((d) => d.day));
    // If the library changed since the link was made, list everything rather than drop the wrong items.
    const skip = fingerprint(items.map((i) => i.key)) === check ? have : [];
    const pantry = Object.fromEntries(skip.flatMap((i) => (items[i] ? [[items[i]!.key, true]] : [])));
    events.push(shoppingEvent({ ...DEFAULT_PREFS, shopDay: weekdayOf(date), shopTime: time }, date, items, { id: "", name, address }, pantry));
  }
  for (const { day, start } of req.days) {
    const recipe = recipeById(day.recipeId);
    if (recipe && start) events.push(cookingEvent(day, recipe, start));
  }
  return events;
}

function toBase64Url(text: string): string {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): string {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeRequest(req: CalendarRequest): string {
  const packed: Packed = {
    v: 1,
    d: req.days.map(({ day, start }) => [
      day.date, day.recipeId, day.servings, day.leftoverFrom ? 2 : day.batchCook ? 1 : 0, day.extraServings ?? 0, day.sideId ?? "", start ?? "",
    ]),
  };
  if (req.shop) {
    const s = req.shop;
    packed.s = [s.date, s.time, s.name, s.address ?? "", s.have.map((i) => i.toString(36)).join("."), s.check];
  }
  return toBase64Url(JSON.stringify(packed));
}

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const str = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const oneLine = (v: string) => v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

export function decodeRequest(text: string | null): CalendarRequest | null {
  if (!text || text.length > MAX_LENGTH || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  let packed: Packed;
  try {
    packed = JSON.parse(fromBase64Url(text)) as Packed;
  } catch {
    return null;
  }
  if (!packed || packed.v !== 1 || !Array.isArray(packed.d) || packed.d.length > MAX_DAYS) return null;
  const req: CalendarRequest = { days: [] };
  for (const row of packed.d) {
    if (!Array.isArray(row)) return null;
    const [date, recipeId, servings, kind, extra, sideId, start] = row;
    if (!isValidDate(date) || typeof recipeId !== "string" || !recipeById(recipeId)) return null;
    if (!int(servings, 1, 16) || !int(kind, 0, 2) || !int(extra, 0, 16)) return null;
    if (start !== "" && !isValidTime(start)) return null;
    const day: DayPlan = { date, weekday: weekdayOf(date), recipeId, locked: false, cooked: false, servings };
    if (kind === 1) day.batchCook = true;
    if (kind === 2) day.leftoverFrom = date;
    if (extra > 0) day.extraServings = extra;
    if (sideById(sideId)) day.sideId = sideId;
    req.days.push({ day, start: start || undefined });
  }
  if (packed.s !== undefined) {
    if (!Array.isArray(packed.s)) return null;
    const [date, time, name, address, have, check] = packed.s;
    if (!isValidDate(date) || !isValidTime(time) || !str(name, 80) || !str(address, 160) || !str(have, 1500) || !str(check, 12)) return null;
    req.shop = {
      date,
      time,
      name: oneLine(name) || "the store",
      address: oneLine(address) || undefined,
      have: have ? have.split(".").map((i) => parseInt(i, 36)).filter((i) => int(i, 0, 1000)) : [],
      check,
    };
  }
  return req.shop || req.days.some((d) => d.start) ? req : null;
}

export function safeFilename(name: string | null): string {
  return name && /^[a-z0-9-]{1,40}\.ics$/.test(name) ? name : "cook-by-eight.ics";
}

export function calendarFilePath(filename: string, req: CalendarRequest): string {
  return `${CALENDAR_PREFIX}${safeFilename(filename)}?d=${encodeRequest(req)}`;
}

export function calendarPagePath(filename: string, req: CalendarRequest): string {
  return `${CALENDAR_PREFIX}open?f=${safeFilename(filename)}&d=${encodeRequest(req)}`;
}
