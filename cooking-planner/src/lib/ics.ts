import { youtubeSearchUrl } from "./youtube";
import { combineLocal, icsLocalStamp, icsUtcStamp } from "./time";
import type { DayPlan, Preferences, Recipe } from "./types";
import { recipeById } from "../data/recipes";
import { groceryListText } from "./grocery";
import { storeLabel } from "./stores";
import type { GroceryItem, StoreId } from "./types";

export interface CalendarEvent {
  uid: string;
  title: string;
  start: Date;
  durationMin: number;
  description: string;
  location?: string;
}

function escapeIcs(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (currentBytes + size > limit) {
      parts.push(current);
      current = char;
      currentBytes = size;
    } else {
      current += char;
      currentBytes += size;
    }
  }
  if (current) parts.push(current);
  return parts.map((part, i) => (i === 0 ? part : ` ${part}`)).join("\r\n");
}

export function eventToVevent(event: CalendarEvent, stamp = new Date()): string {
  const end = new Date(event.start.getTime() + event.durationMin * 60_000);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${icsUtcStamp(stamp)}`,
    `DTSTART;TZID=America/Toronto:${icsLocalStamp(event.start)}`,
    `DTEND;TZID=America/Toronto:${icsLocalStamp(end)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
  ];
  if (event.location) lines.push(`LOCATION:${escapeIcs(event.location)}`);
  lines.push("END:VEVENT");
  return lines.map(foldLine).join("\r\n");
}

export function buildIcs(events: CalendarEvent[], stamp = new Date()): string {
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cook by Eight//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:America/Toronto",
    "BEGIN:STANDARD",
    "DTSTART:19701101T020000",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0500",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "TZNAME:EST",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:19700308T020000",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0400",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "TZNAME:EDT",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    ...events.map((event) => eventToVevent(event, stamp)),
    "END:VCALENDAR",
  ].join("\r\n");
  return body + "\r\n";
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const end = new Date(event.start.getTime() + event.durationMin * 60_000);
  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${fmt(event.start)}/${fmt(end)}`,
    details: event.description,
    ctz: "America/Toronto",
  });
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function cookingEvent(day: DayPlan, recipe: Recipe, startHHMM: string): CalendarEvent {
  const video = youtubeSearchUrl(recipe.title);
  const description = [
    `${recipe.title} · ${recipe.totalMin} min total, ${recipe.activeMin} min active`,
    `Serves ${day.servings}`,
    recipe.nutrition.note,
    "",
    "Steps:",
    ...recipe.steps.map((step, i) => `${i + 1}. ${step}`),
    "",
    `Watch how: ${video}`,
  ].join("\n");
  return {
    uid: `cook-${day.date}-${recipe.id}@cook-by-eight`,
    title: `Cook: ${recipe.title}`,
    start: combineLocal(day.date, startHHMM),
    durationMin: recipe.totalMin,
    description,
  };
}

export function shoppingEvent(
  prefs: Preferences,
  weekStart: string,
  items: GroceryItem[],
  store: StoreId,
): CalendarEvent {
  const shopDate = (() => {
    const [y, m, d] = weekStart.split("-").map(Number);
    const date = new Date(y!, (m ?? 1) - 1, d ?? 1);
    date.setDate(date.getDate() + prefs.shopDay);
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  })();
  const list = groceryListText(items, { storeName: storeLabel(store) });
  return {
    uid: `shop-${shopDate}@cook-by-eight`,
    title: `Grocery shop at ${storeLabel(store)}`,
    start: combineLocal(shopDate, prefs.shopTime),
    durationMin: 60,
    description: list,
    location: storeLabel(store),
  };
}

export function eventsForPlan(
  plan: DayPlan[],
  prefs: Preferences,
  weekStart: string,
  items: GroceryItem[],
  store: StoreId,
  startTimes: Record<string, string>,
): CalendarEvent[] {
  const events: CalendarEvent[] = [shoppingEvent(prefs, weekStart, items, store)];
  for (const day of plan) {
    if (day.leftoverFrom) continue;
    const recipe = recipeById(day.recipeId);
    if (!recipe) continue;
    const start = startTimes[day.date] ?? "19:00";
    events.push(cookingEvent(day, recipe, start));
  }
  return events;
}
