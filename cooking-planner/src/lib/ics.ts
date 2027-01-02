import { youtubeSearchUrl } from "./youtube";
import { nextShopDate } from "./plan";
import { combineLocal, icsLocalStamp, icsUtcStamp } from "./time";
import type { DayPlan, GroceryItem, Preferences, Recipe, SavedStore } from "./types";
import { recipeById } from "../data/recipes";
import { cookServings, formatIngredient, groceryListText, scaleQty } from "./grocery";
import { scaleStep } from "./cook";
import { sideById } from "../data/sides";

export interface CalendarEvent {
  uid: string;
  title: string;
  start: Date;
  durationMin: number;
  description: string;
  location?: string;
  /** Minutes before the start to show a reminder. */
  remindMin?: number;
}

export function escapeIcs(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

const encoder = new TextEncoder();

function foldLine(line: string): string {
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;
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
  lines.push("STATUS:CONFIRMED", "TRANSP:OPAQUE");
  if (event.remindMin != null) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(event.title)}`,
      `TRIGGER:-PT${event.remindMin}M`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines.map(foldLine).join("\r\n");
}

export function buildIcs(events: CalendarEvent[], stamp = new Date(), name?: string): string {
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cook by Eight//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(name ? [foldLine(`X-WR-CALNAME:${escapeIcs(name)}`)] : []),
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

const GOOGLE_DETAILS_LIMIT = 1500;

function trimDetails(text: string): string {
  if (text.length <= GOOGLE_DETAILS_LIMIT) return text;
  const cut = text.slice(0, GOOGLE_DETAILS_LIMIT);
  return `${cut.slice(0, Math.max(cut.lastIndexOf("\n"), 1000))}\n…`;
}

export function googleCalendarUrl(event: CalendarEvent): string {
  const end = new Date(event.start.getTime() + event.durationMin * 60_000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${icsLocalStamp(event.start)}/${icsLocalStamp(end)}`,
    details: trimDetails(event.description),
    ctz: "America/Toronto",
  });
  if (event.location) params.set("location", event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function cookingEvent(day: DayPlan, recipe: Recipe, startHHMM: string): CalendarEvent {
  const video = youtubeSearchUrl(recipe.title);
  const servings = cookServings(day);
  const factor = servings / recipe.servings;
  const extras = [day.batchCook ? "double batch" : "", day.extraServings ? `${day.extraServings} extra for lunch` : ""].filter(Boolean);
  const description = [
    `${recipe.title} · ${recipe.totalMin} min total, ${recipe.activeMin} min active`,
    `Serves ${servings}${extras.length ? ` (${extras.join(", ")})` : ""}`,
    recipe.nutrition.note,
    ...(sideById(day.sideId) ? [`Side: ${sideById(day.sideId)!.label}`] : []),
    `Watch how: ${video}`,
    "",
    "Ingredients:",
    ...recipe.ingredients.map((ing) => `- ${formatIngredient(scaleQty(ing.qty, recipe.servings, servings), ing.unit, ing.name)}`),
    "",
    "Steps:",
    ...recipe.steps.map((step, i) => `${i + 1}. ${scaleStep(step, factor)}`),
  ].join("\n");
  return {
    uid: `cook-${day.date}-${recipe.id}@cook-by-eight`,
    title: `Cook: ${recipe.title}`,
    start: combineLocal(day.date, startHHMM),
    durationMin: recipe.totalMin,
    description,
    remindMin: 10,
  };
}

export function shoppingEvent(
  prefs: Preferences,
  todayIso: string,
  items: GroceryItem[],
  store: SavedStore,
  pantryHave: Record<string, boolean> = {},
): CalendarEvent {
  const shopDate = nextShopDate(todayIso, prefs.shopDay);
  const list = groceryListText(items, { storeName: store.name, pantryHave });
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

/** Shopping plus every upcoming meal that still needs cooking. */
export function eventsForPlan(
  plan: DayPlan[],
  prefs: Preferences,
  todayIso: string,
  items: GroceryItem[],
  store: SavedStore,
  startTimes: Record<string, string>,
  pantryHave: Record<string, boolean> = {},
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const day of plan) {
    if (day.leftoverFrom || day.cooked || day.date < todayIso) continue;
    const recipe = recipeById(day.recipeId);
    if (!recipe) continue;
    const start = startTimes[day.date] ?? "19:00";
    events.push(cookingEvent(day, recipe, start));
  }
  if (events.length > 0) events.unshift(shoppingEvent(prefs, todayIso, items, store, pantryHave));
  return events;
}
