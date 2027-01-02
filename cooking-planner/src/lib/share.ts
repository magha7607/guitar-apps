import { recipeById } from "../data/recipes";
import { addDays, daysBetween, formatShortDay, isValidISODate, weekdayOf } from "./time";
import type { DayPlan, Recipe } from "./types";

export const SITE_URL = "https://cook.murtazaagha.com";
export const MAX_SHARED_SERVINGS = 16;
const MAX_MENU = 14;

export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/** Local dev servers and previews are useless to a recipient on another device. */
export function shareOrigin(origin: string): string {
  try {
    const { hostname, protocol } = new URL(origin);
    const local = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".local");
    return local || protocol !== "https:" ? SITE_URL : origin;
  } catch {
    return SITE_URL;
  }
}

export function clampServings(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SHARED_SERVINGS ? n : null;
}

export function recipeShare(recipe: Recipe, servings: number, origin: string): SharePayload {
  return {
    title: `${recipe.title} · Cook by Eight`,
    text: `${recipe.title}: ${recipe.totalMin} min, about ${recipe.nutrition.proteinG} g protein per serving.`,
    url: `${shareOrigin(origin)}/?recipe=${encodeURIComponent(recipe.id)}&servings=${servings}`,
  };
}

/** `20270104~0.masoor-daal~1.keema-matar~2.keema-matar.l` (l marks leftovers). */
export function encodeMenu(plan: DayPlan[]): string {
  const days = plan.filter((d) => recipeById(d.recipeId)).slice(0, MAX_MENU);
  const first = days[0];
  if (!first) return "";
  return [
    first.date.replaceAll("-", ""),
    ...days.map((d) => `${daysBetween(first.date, d.date)}.${d.recipeId}${d.leftoverFrom ? ".l" : ""}`),
  ].join("~");
}

export function decodeMenu(code: string): DayPlan[] {
  const [stamp = "", ...entries] = code.slice(0, 2000).split("~");
  const start = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
  if (!/^\d{8}$/.test(stamp) || !isValidISODate(start)) return [];
  const plan: DayPlan[] = [];
  for (const entry of entries.slice(0, MAX_MENU)) {
    const match = entry.match(/^(\d{1,2})\.([a-z0-9-]+)(\.l)?$/);
    if (!match) continue;
    const recipe = recipeById(match[2]!);
    if (!recipe) continue;
    const date = addDays(start, Number(match[1]));
    const last = plan[plan.length - 1];
    if (last && date <= last.date) continue;
    const day: DayPlan = { date, weekday: weekdayOf(date), recipeId: recipe.id, locked: false, cooked: false, servings: recipe.servings };
    if (match[3] && last && last.recipeId === recipe.id && !last.leftoverFrom) {
      day.leftoverFrom = last.date;
      last.batchCook = true;
    }
    plan.push(day);
  }
  return plan;
}

export function menuShare(plan: DayPlan[], origin: string): SharePayload {
  const lines = plan.flatMap((d) => {
    const recipe = recipeById(d.recipeId);
    return recipe ? [`${formatShortDay(d.date)}: ${recipe.title}${d.leftoverFrom ? " (leftovers)" : ""}`] : [];
  });
  return {
    title: "This week's dinners · Cook by Eight",
    text: lines.join("\n"),
    url: `${shareOrigin(origin)}/?menu=${encodeMenu(plan)}`,
  };
}

/** Turn a shared `?recipe=` or `?menu=` link into the matching in-app route. */
export function routeFromShareQuery(search: string): string | null {
  const params = new URLSearchParams(search);
  const recipe = params.get("recipe");
  if (recipe) {
    const servings = clampServings(params.get("servings"));
    return `#/recipes/${encodeURIComponent(recipe)}${servings ? `?s=${servings}&shared=1` : "?shared=1"}`;
  }
  const menu = params.get("menu");
  if (menu) return `#/menu/${encodeURIComponent(menu)}`;
  return null;
}

/** Move a shared menu onto the recipient's calendar when its dates have passed. */
export function adoptMenu(menu: DayPlan[], todayIso: string, servings: number): DayPlan[] {
  const first = menu[0];
  if (!first) return [];
  let shift = 0;
  if (first.date < todayIso) shift = Math.ceil(daysBetween(first.date, todayIso) / 7) * 7;
  return menu.map((d) => {
    const date = addDays(d.date, shift);
    const day: DayPlan = { ...d, date, weekday: weekdayOf(date), servings };
    if (d.leftoverFrom) day.leftoverFrom = addDays(d.leftoverFrom, shift);
    return day;
  });
}
