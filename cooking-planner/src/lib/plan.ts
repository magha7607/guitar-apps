import { RECIPES, recipeById } from "../data/recipes";
import { recipeFitsWindow, homeTimeForDay, cookWindowMinutes } from "./schedule";
import { addDays, weekdayOf } from "./time";
import type { DayPlan, Preferences, Recipe } from "./types";
import { filterCandidates, pickVariedRecipe, type VarietyContext } from "./variety";

export function datesForPlan(prefs: Preferences, todayIso: string, _weekStartIso?: string): string[] {
  if (prefs.scope === "today") return [todayIso];
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDays(todayIso, i);
    if (prefs.cookingDays.includes(weekdayOf(iso))) dates.push(iso);
  }
  return dates;
}

export function nextShopDate(todayIso: string, shopDay: number): string {
  const todayWeekday = weekdayOf(todayIso);
  const delta = (shopDay - todayWeekday + 7) % 7;
  return addDays(todayIso, delta);
}

function windowForDate(prefs: Preferences, iso: string): number {
  const weekday = weekdayOf(iso);
  const home = homeTimeForDay(weekday, prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
  return cookWindowMinutes(home, prefs.dinnerTime);
}

function fitsDate(recipe: Recipe, prefs: Preferences, iso: string): boolean {
  const weekday = weekdayOf(iso);
  const home = homeTimeForDay(weekday, prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
  return recipeFitsWindow(recipe.totalMin, home, prefs.dinnerTime);
}

export function buildPlan(
  prefs: Preferences,
  todayIso: string,
  weekStartIso: string,
  locked: DayPlan[] = [],
): DayPlan[] {
  const dates = datesForPlan(prefs, todayIso, weekStartIso);
  const lockedByDate = new Map(locked.filter((d) => d.locked).map((d) => [d.date, d]));
  const used = new Set(locked.filter((d) => d.locked).map((d) => d.recipeId));
  const result: DayPlan[] = [];
  let lastCuisine = locked.length ? recipeById(locked[locked.length - 1]!.recipeId)?.cuisine : undefined;
  let lastProtein = locked.length ? recipeById(locked[locked.length - 1]!.recipeId)?.protein : undefined;
  let pendingLeftover: { from: string; recipeId: string } | null = null;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]!;
    const lockedDay = lockedByDate.get(date);
    if (lockedDay) {
      result.push({ ...lockedDay, servings: prefs.servings });
      const rec = recipeById(lockedDay.recipeId);
      lastCuisine = rec?.cuisine;
      lastProtein = rec?.protein;
      continue;
    }

    const windowMin = windowForDate(prefs, date);
    const nextDate = dates[i + 1];
    const nextWindow = nextDate ? windowForDate(prefs, nextDate) : 99;

    if (pendingLeftover && windowMin < 30) {
      const rec = recipeById(pendingLeftover.recipeId);
      result.push({
        date,
        weekday: weekdayOf(date),
        recipeId: pendingLeftover.recipeId,
        locked: false,
        cooked: false,
        servings: prefs.servings,
        leftoverFrom: pendingLeftover.from,
      });
      lastCuisine = rec?.cuisine;
      lastProtein = rec?.protein;
      pendingLeftover = null;
      continue;
    }

    const maxTotal = Math.max(windowMin, 15);
    let candidates = filterCandidates(RECIPES, {
      cuisines: prefs.cuisines,
      dislikes: prefs.dislikes,
      maxTotalMin: maxTotal,
      usedIds: used,
    }).filter((r) => fitsDate(r, prefs, date));

    if (candidates.length === 0) {
      candidates = filterCandidates(RECIPES, {
        cuisines: [],
        dislikes: prefs.dislikes,
        maxTotalMin: maxTotal,
        usedIds: used,
      }).filter((r) => fitsDate(r, prefs, date));
    }

    if (nextWindow < 30) {
      const batch = candidates.filter((r) => r.batchFriendly);
      if (batch.length > 0) candidates = batch;
    }

    const ctx: VarietyContext = {
      usedIds: used,
      lastCuisine,
      lastProtein,
      preferredCuisines: prefs.cuisines,
    };
    const picked = pickVariedRecipe(candidates, ctx) ?? RECIPES.find((r) => !used.has(r.id) && fitsDate(r, prefs, date)) ?? RECIPES[0]!;
    used.add(picked.id);
    const batchCook = Boolean(nextDate && nextWindow < 30 && picked.batchFriendly && windowMin >= picked.totalMin);
    result.push({
      date,
      weekday: weekdayOf(date),
      recipeId: picked.id,
      locked: false,
      cooked: false,
      servings: prefs.servings,
      batchCook,
    });
    if (batchCook && nextDate) {
      pendingLeftover = { from: date, recipeId: picked.id };
    }
    lastCuisine = picked.cuisine;
    lastProtein = picked.protein;
  }

  return result;
}

export function swapMeal(plan: DayPlan[], date: string, prefs: Preferences): DayPlan[] {
  const idx = plan.findIndex((d) => d.date === date);
  if (idx < 0) return plan;
  const current = plan[idx]!;
  if (current.locked || current.leftoverFrom) return plan;
  const used = new Set(plan.filter((d) => d.date !== date && !d.leftoverFrom).map((d) => d.recipeId));
  used.add(current.recipeId);
  const prev = plan[idx - 1] ? recipeById(plan[idx - 1]!.recipeId) : undefined;
  const windowMin = windowForDate(prefs, date);
  let candidates = filterCandidates(RECIPES, {
    cuisines: prefs.cuisines,
    dislikes: prefs.dislikes,
    maxTotalMin: Math.max(windowMin, 15),
    usedIds: used,
  }).filter((r) => fitsDate(r, prefs, date));
  if (candidates.length === 0) {
    candidates = filterCandidates(RECIPES, {
      cuisines: [],
      dislikes: prefs.dislikes,
      maxTotalMin: Math.max(windowMin, 15),
      usedIds: used,
    }).filter((r) => fitsDate(r, prefs, date));
  }
  const picked = pickVariedRecipe(candidates, {
    usedIds: used,
    lastCuisine: prev?.cuisine,
    lastProtein: prev?.protein,
    preferredCuisines: prefs.cuisines,
  });
  if (!picked) return plan;
  const next = plan.map((d, i) => (i === idx ? { ...d, recipeId: picked.id, cooked: false, batchCook: false } : d));
  return next.map((d) => (d.leftoverFrom === date ? { ...d, recipeId: picked.id } : d));
}
