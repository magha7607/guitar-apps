import { youtubeSearchUrl } from "./youtube";
import { nextShopDate } from "./plan";
import { combineLocal, icsLocalStamp, icsUtcStamp } from "./time";
import type { DayPlan, GroceryItem, Preferences, Recipe, SavedStore } from "./types";
import { recipeById } from "../data/recipes";
import { cookServings, formatIngredient, formatStep, groceryListText, scaleQty } from "./grocery";

export interface CalendarEvent {
  uid: string;
  title: string;
  start: Date;
  durationMin: number;
  description: string;
  location?: string;
  /** Minutes before the start to alert. */
  alarmMin?: number;
}

export function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

const encoder = new TextEncoder();

export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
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
  return parts.join("\r\n ");
}

function endOf(event: CalendarEvent): Date {
  return new Date(event.start.getTime() + event.durationMin * 60_000);
}

export function eventToVevent(event: CalendarEvent, stamp = new Date()): string {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${icsUtcStamp(stamp)}`,
    `DTSTART;TZID=America/Toronto:${icsLocalStamp(event.start)}`,
    `DTEND;TZID=America/Toronto:${icsLocalStamp(endOf(event))}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
  ];
  if (event.location) lines.push(`LOCATION:${escapeIcs(event.location)}`);
  if (event.alarmMin != null) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(event.title)}`,
      `TRIGGER:-PT${event.alarmMin}M`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines.map(foldLine).join("\r\n");
}

export function buildIcs(events: CalendarEvent[], stamp = new Date()): string {
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cook by Eight//Planner 2.0//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:America/Toronto",
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0400",
    "TZNAME:EDT",
    "DTSTART:20070311T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0500",
    "TZNAME:EST",
    "DTSTART:20071104T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
    ...events.map((event) => eventToVevent(event, stamp)),
    "END:VCALENDAR",
  ].join("\r\n");
  return body + "\r\n";
}

/** Long grocery lists can exceed what Google accepts in a link. */
const MAX_GOOGLE_DETAILS = 1800;

export function googleCalendarUrl(event: CalendarEvent): string {
  const fmt = (d: Date) => `${icsLocalStamp(d).slice(0, 13)}00`;
  let details = event.description;
  if (details.length > MAX_GOOGLE_DETAILS) {
    const cut = details.slice(0, MAX_GOOGLE_DETAILS);
    details = `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), MAX_GOOGLE_DETAILS / 2))}\n…see Cook by Eight for the rest.`;
  }
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${fmt(event.start)}/${fmt(endOf(event))}`,
    details,
    ctz: "America/Toronto",
  });
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function cookingEvent(day: DayPlan, recipe: Recipe, startHHMM: string): CalendarEvent {
  const servings = cookServings(day);
  const factor = servings / recipe.servings;
  const extra = day.batchCook ? " (double batch)" : day.extraLunch ? " (includes one for lunch)" : "";
  const description = [
    `${recipe.title} · ${recipe.totalMin} min total, ${recipe.activeMin} min active`,
    `Serves ${servings}${extra}`,
    recipe.nutrition.note,
    "",
    "Ingredients:",
    ...recipe.ingredients.map((i) => `- ${formatIngredient(scaleQty(i.qty, recipe.servings, servings), i.unit, i.name)}`),
    "",
    "Steps:",
    ...recipe.steps.map((step, i) => `${i + 1}. ${formatStep(step, factor)}`),
    "",
    `Watch how: ${youtubeSearchUrl(recipe.title)}`,
  ].join("\n");
  return {
    uid: `cook-${day.date}-${recipe.id}@cook-by-eight`,
    title: `Cook: ${recipe.title}`,
    start: combineLocal(day.date, startHHMM),
    durationMin: recipe.totalMin,
    description,
    alarmMin: 10,
  };
}

export function shoppingEvent(
  prefs: Preferences,
  todayIso: string,
  items: GroceryItem[],
  store: SavedStore,
  skip: Record<string, boolean> = {},
): CalendarEvent {
  const shopDate = nextShopDate(todayIso, prefs.shopDay);
  const list = groceryListText(items, { storeName: store.name, pantryHave: skip });
  const location = store.address ? `${store.name}, ${store.address}` : store.name;
  return {
    uid: `shop-${shopDate}@cook-by-eight`,
    title: `Grocery shop at ${store.name}`,
    start: combineLocal(shopDate, prefs.shopTime),
    durationMin: 60,
    description: `${location}\n\n${list}`,
    location,
  };
}

export function eventsForPlan(
  plan: DayPlan[],
  prefs: Preferences,
  todayIso: string,
  items: GroceryItem[],
  store: SavedStore,
  startTimes: Record<string, string>,
  skip: Record<string, boolean> = {},
): CalendarEvent[] {
  const events: CalendarEvent[] = [shoppingEvent(prefs, todayIso, items, store, skip)];
  for (const day of plan) {
    if (day.leftoverFrom || day.cooked || day.date < todayIso) continue;
    const recipe = recipeById(day.recipeId);
    if (!recipe) continue;
    events.push(cookingEvent(day, recipe, startTimes[day.date] ?? "19:00"));
  }
  return events;
}
