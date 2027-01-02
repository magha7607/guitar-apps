import { RECIPES, recipeById } from "../data/recipes";
import { homeTimeForDay, cookWindowMinutes, SETTLE_MINUTES } from "./schedule";
import { addDays, weekdayOf } from "./time";
import { proteinGroup } from "./protein";
import type { DayPlan, Preferences, ProteinGroup, Recipe } from "./types";
import { filterCandidates, pickVariedRecipe, type VarietyContext } from "./variety";

const TIGHT_WINDOW = 30;
const MAX_LEFTOVER_DAYS = 3;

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

export function homeForDay(prefs: Preferences, weekday: number): string {
  return homeTimeForDay(weekday, prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
}

function windowForDate(prefs: Preferences, iso: string): number {
  return cookWindowMinutes(homeForDay(prefs, weekdayOf(iso)), prefs.dinnerTime);
}

function needsSoak(recipe: Recipe): boolean {
  return recipe.tags.includes("soak-ahead");
}

function quickest(recipes: Recipe[]): Recipe[] {
  if (recipes.length === 0) return recipes;
  const min = Math.min(...recipes.map((r) => r.totalMin));
  return recipes.filter((r) => r.totalMin <= min + 5);
}

/**
 * Relaxes one rule at a time. Proteins and dislikes are never relaxed.
 * Order: preferred cuisine, any cuisine, a repeat that fits, then the quickest option.
 */
function candidatesFor(
  prefs: Preferences,
  proteins: ProteinGroup[],
  windowMin: number,
  used: Set<string>,
  opts: { allowRepeat: boolean; allowSoak: boolean; exclude?: string },
): Recipe[] {
  const pool = RECIPES.filter((r) => r.id !== opts.exclude && (opts.allowSoak || !needsSoak(r)));
  const find = (cuisines: Preferences["cuisines"], maxTotalMin: number, usedIds: Set<string>) =>
    filterCandidates(pool, { cuisines, proteins, dislikes: prefs.dislikes, maxTotalMin, usedIds });
  const none = new Set<string>();

  const preferred = find(prefs.cuisines, windowMin, used);
  if (preferred.length > 0) return preferred;
  const anyCuisine = find([], windowMin, used);
  if (anyCuisine.length > 0) return anyCuisine;
  if (opts.allowRepeat) {
    const repeat = find([], windowMin, none);
    if (repeat.length > 0) return repeat;
  }
  // Nothing leaves time to settle in, so try meals that still land on time.
  const snug = find([], windowMin + SETTLE_MINUTES, opts.allowRepeat ? none : used);
  if (snug.length > 0) {
    const unseen = snug.filter((r) => !used.has(r.id));
    return unseen.length > 0 ? unseen : snug;
  }
  const fresh = find([], Infinity, used);
  if (fresh.length > 0) return quickest(fresh);
  return opts.allowRepeat ? quickest(find([], Infinity, none)) : [];
}

function countGroups(days: DayPlan[]): Partial<Record<ProteinGroup, number>> {
  const counts: Partial<Record<ProteinGroup, number>> = {};
  for (const day of days) {
    const recipe = day.leftoverFrom ? undefined : recipeById(day.recipeId);
    if (!recipe) continue;
    const group = proteinGroup(recipe.protein);
    counts[group] = (counts[group] ?? 0) + 1;
  }
  return counts;
}

function pick(candidates: Recipe[], ctx: VarietyContext): Recipe | null {
  return pickVariedRecipe(candidates, ctx) ?? pickVariedRecipe(candidates, { ...ctx, usedIds: new Set() });
}

function withoutLeftover(day: DayPlan): DayPlan {
  const { leftoverFrom: _drop, ...rest } = day;
  return rest;
}

export function buildPlan(
  prefs: Preferences,
  todayIso: string,
  weekStartIso: string,
  locked: DayPlan[] = [],
  recentIds: string[] = [],
): DayPlan[] {
  const dates = datesForPlan(prefs, todayIso, weekStartIso);
  // A locked leftover night also keeps the night it was cooked on.
  const sources = new Set(locked.filter((d) => d.locked && d.leftoverFrom && dates.includes(d.date)).map((d) => d.leftoverFrom));
  const kept = locked.filter((d) => (d.locked || sources.has(d.date)) && dates.includes(d.date) && recipeById(d.recipeId));
  const lockedByDate = new Map(kept.map((d) => [d.date, d]));
  const used = new Set(kept.map((d) => d.recipeId));
  const groupCounts = countGroups(kept);
  const result: DayPlan[] = [];
  let last: Recipe | undefined;
  let pendingLeftover: { from: string; recipeId: string } | null = null;

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]!;
    const nextDate = dates[i + 1];
    const nextLocked = nextDate ? lockedByDate.get(nextDate) : undefined;
    const canFeedNext = Boolean(nextDate && nextDate <= addDays(date, MAX_LEFTOVER_DAYS));
    const nextIsTight = Boolean(canFeedNext && nextDate && !nextLocked && windowForDate(prefs, nextDate) < TIGHT_WINDOW);

    const lockedDay = lockedByDate.get(date);
    if (lockedDay) {
      const rec = recipeById(lockedDay.recipeId)!;
      const source = lockedDay.leftoverFrom ? result.find((d) => d.date === lockedDay.leftoverFrom) : undefined;
      let day: DayPlan = { ...lockedDay, servings: prefs.servings };
      if (day.extraServings) day.extraServings = prefs.servings;
      if (lockedDay.leftoverFrom) {
        if (source && !source.leftoverFrom && source.recipeId === lockedDay.recipeId) {
          source.batchCook = true;
        } else {
          day = { ...withoutLeftover(day), batchCook: false };
        }
      } else {
        const lockedChild = nextLocked?.leftoverFrom === date && nextLocked.recipeId === day.recipeId;
        day.batchCook = Boolean(day.batchCook && rec.batchFriendly && (lockedChild || (canFeedNext && !nextLocked)));
        if (day.batchCook && !lockedChild) pendingLeftover = { from: date, recipeId: day.recipeId };
      }
      result.push(day);
      last = rec;
      continue;
    }

    const windowMin = windowForDate(prefs, date);

    if (pendingLeftover) {
      result.push({
        date,
        weekday: weekdayOf(date),
        recipeId: pendingLeftover.recipeId,
        locked: false,
        cooked: false,
        servings: prefs.servings,
        leftoverFrom: pendingLeftover.from,
      });
      last = recipeById(pendingLeftover.recipeId);
      pendingLeftover = null;
      continue;
    }

    let candidates = candidatesFor(prefs, prefs.proteins, windowMin, used, { allowRepeat: true, allowSoak: date > todayIso });
    if (nextIsTight) {
      const batch = candidates.filter((r) => r.batchFriendly && r.totalMin <= windowMin);
      if (batch.length > 0) candidates = batch;
    }

    const picked = pick(candidates, {
      usedIds: used,
      lastCuisine: last?.cuisine,
      lastProtein: last?.protein,
      lastProteinGroup: last ? proteinGroup(last.protein) : undefined,
      preferredCuisines: prefs.cuisines,
      groupCounts,
      recentIds,
    });
    if (!picked) continue;
    used.add(picked.id);
    const group = proteinGroup(picked.protein);
    groupCounts[group] = (groupCounts[group] ?? 0) + 1;
    const batchCook = nextIsTight && picked.batchFriendly && windowMin >= picked.totalMin;
    result.push({
      date,
      weekday: weekdayOf(date),
      recipeId: picked.id,
      locked: false,
      cooked: false,
      servings: prefs.servings,
      batchCook,
    });
    if (batchCook) pendingLeftover = { from: date, recipeId: picked.id };
    last = picked;
  }

  return result;
}

/**
 * Swaps one meal. `avoid` holds recipes already offered for this night so repeated
 * taps walk through the options before coming back around.
 */
export function swapMeal(
  plan: DayPlan[],
  date: string,
  prefs: Preferences,
  protein?: ProteinGroup,
  opts: { avoid?: string[]; quicker?: boolean; today?: string } = {},
): DayPlan[] {
  const idx = plan.findIndex((d) => d.date === date);
  if (idx < 0) return plan;
  const current = plan[idx]!;
  if (current.locked || current.leftoverFrom) return plan;
  const currentRecipe = recipeById(current.recipeId);
  const others = plan.filter((d) => d.date !== date && !d.leftoverFrom);
  const used = new Set(others.map((d) => d.recipeId));
  used.add(current.recipeId);
  const prev = plan[idx - 1] ? recipeById(plan[idx - 1]!.recipeId) : undefined;
  const proteins = protein ? [protein] : prefs.proteins;
  const allowSoak = opts.today ? date > opts.today : false;
  const windowMin = windowForDate(prefs, date);
  const children = plan.filter((d) => d.leftoverFrom === date);
  const keepBatch = Boolean(current.batchCook && children.length > 0);

  const search = (skip: Set<string>): Recipe[] => {
    if (opts.quicker) {
      const limit = (currentRecipe?.totalMin ?? windowMin) - 1;
      const faster = filterCandidates(RECIPES, { cuisines: [], proteins, dislikes: prefs.dislikes, maxTotalMin: limit, usedIds: skip })
        .filter((r) => !needsSoak(r));
      const batch = keepBatch ? faster.filter((r) => r.batchFriendly) : faster;
      return batch.length > 0 ? batch : faster;
    }
    const found = candidatesFor(prefs, proteins, windowMin, skip, { allowRepeat: false, allowSoak, exclude: current.recipeId });
    if (!keepBatch) return found;
    const batch = found.filter((r) => r.batchFriendly);
    if (batch.length > 0) return batch;
    const wider = filterCandidates(RECIPES, { cuisines: [], proteins, dislikes: prefs.dislikes, maxTotalMin: windowMin, usedIds: skip })
      .filter((r) => r.batchFriendly && (allowSoak || !needsSoak(r)));
    return wider.length > 0 ? wider : found;
  };

  let candidates = search(used);
  if (opts.avoid?.length) {
    const unseen = search(new Set([...used, ...opts.avoid]));
    const tier = (list: Recipe[]) => (list.some((r) => r.totalMin <= windowMin) ? 0 : list.some((r) => r.totalMin <= windowMin + SETTLE_MINUTES) ? 1 : 2);
    if (unseen.length > 0 && tier(unseen) <= tier(candidates)) candidates = unseen;
  }
  const picked = pickVariedRecipe(candidates, {
    usedIds: used,
    lastCuisine: prev?.cuisine ?? currentRecipe?.cuisine,
    lastProtein: prev?.protein,
    lastProteinGroup: prev ? proteinGroup(prev.protein) : undefined,
    preferredCuisines: prefs.cuisines,
    groupCounts: countGroups(others),
  });
  if (!picked) return plan;

  const stillBatch = keepBatch && picked.batchFriendly;
  let next = plan.map((d, i) => {
    if (i === idx) {
      const { extraServings, sideId: _side, ...rest } = d;
      return {
        ...rest,
        recipeId: picked.id,
        cooked: false,
        batchCook: stillBatch,
        ...(extraServings && picked.batchFriendly ? { extraServings } : {}),
      };
    }
    if (d.leftoverFrom === date) {
      const { sideId: _side, ...rest } = d;
      return stillBatch ? { ...rest, recipeId: picked.id, cooked: false } : { ...withoutLeftover(rest), locked: false };
    }
    return d;
  });
  if (keepBatch && !stillBatch) {
    // The new dish does not keep, so give the former leftover night its own meal.
    for (const child of children) {
      const swapped = swapMeal(next, child.date, prefs, undefined, { today: opts.today });
      next = swapped === next
        ? next.map((d) => (d.date === child.date ? { ...d, recipeId: picked.id, cooked: false } : d))
        : swapped;
    }
  }
  return next;
}

export function hasQuickerMeal(plan: DayPlan[], date: string, prefs: Preferences): boolean {
  return swapMeal(plan, date, prefs, undefined, { quicker: true }) !== plan;
}

/** Today's meal, or the next one coming up. Past meals are never shown as tonight. */
export function upcomingMeal(plan: DayPlan[], todayIso: string): DayPlan | undefined {
  return plan.find((d) => d.date >= todayIso && recipeById(d.recipeId));
}

export function rememberRecent(recent: string[], plan: DayPlan[]): string[] {
  const ids = plan.filter((d) => !d.leftoverFrom).map((d) => d.recipeId);
  return [...new Set([...ids, ...recent])].slice(0, 21);
}
