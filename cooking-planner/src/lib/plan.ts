import { RECIPES, recipeById } from "../data/recipes";
import { homeTimeForDay, cookWindowMinutes } from "./schedule";
import { addDays, daysBetween, weekdayOf } from "./time";
import { proteinGroup, recipeMatchesProteins } from "./protein";
import type { CookedEntry, DayPlan, Preferences, Protein, ProteinGroup, Recipe } from "./types";
import { filterCandidates, pickVariedRecipe, recipeMentionsDislike, type VarietyContext } from "./variety";

/** Nights with less cooking time than this are candidates for leftovers. */
export const TIGHT_WINDOW = 30;
const MAX_LEFTOVER_GAP = 2;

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

export function windowForDate(prefs: Preferences, iso: string): number {
  const home = homeTimeForDay(weekdayOf(iso), prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
  return cookWindowMinutes(home, prefs.dinnerTime);
}

/**
 * Recipes for one night. Proteins and dislikes are never relaxed. Cuisine goes
 * first, then the time limit (keeping only the quickest options).
 */
function candidatesFor(prefs: Preferences, proteins: ProteinGroup[], windowMin: number, used: Set<string>): Recipe[] {
  const base = { proteins, dislikes: prefs.dislikes, usedIds: used };
  if (windowMin > 0) {
    const preferred = filterCandidates(RECIPES, { ...base, cuisines: prefs.cuisines, maxTotalMin: windowMin });
    if (preferred.length > 0) return preferred;
    const any = filterCandidates(RECIPES, { ...base, cuisines: [], maxTotalMin: windowMin });
    if (any.length > 0) return any;
  }
  const open = filterCandidates(RECIPES, { ...base, cuisines: [], maxTotalMin: Infinity });
  if (open.length === 0) return [];
  const quickest = Math.min(...open.map((r) => r.totalMin));
  return open.filter((r) => r.totalMin <= quickest + 5);
}

function tally(ids: Iterable<string>): Pick<VarietyContext, "groupCounts" | "proteinCounts"> {
  const groupCounts: Partial<Record<ProteinGroup, number>> = {};
  const proteinCounts: Partial<Record<Protein, number>> = {};
  for (const id of ids) {
    const recipe = recipeById(id);
    if (!recipe) continue;
    const group = proteinGroup(recipe.protein);
    groupCounts[group] = (groupCounts[group] ?? 0) + 1;
    proteinCounts[recipe.protein] = (proteinCounts[recipe.protein] ?? 0) + 1;
  }
  return { groupCounts, proteinCounts };
}

function context(used: Set<string>, prev: Recipe | undefined, prefs: Preferences, extra: Partial<VarietyContext>): VarietyContext {
  return {
    usedIds: used,
    lastCuisine: prev?.cuisine,
    lastProtein: prev?.protein,
    lastProteinGroup: prev ? proteinGroup(prev.protein) : undefined,
    preferredCuisines: prefs.cuisines,
    ...tally(used),
    ...extra,
  };
}

export interface PlanOptions {
  recentIds?: Iterable<string>;
  seed?: string;
}

export function buildPlan(
  prefs: Preferences,
  todayIso: string,
  weekStartIso: string,
  locked: DayPlan[] = [],
  options: PlanOptions = {},
): DayPlan[] {
  const dates = datesForPlan(prefs, todayIso, weekStartIso);
  const inRange = new Set(dates);
  const kept = locked.filter((d) => d.locked && inRange.has(d.date) && recipeById(d.recipeId));
  const lockedByDate = new Map(kept.map((d) => [d.date, d]));
  const used = new Set(kept.map((d) => d.recipeId));
  const extra = { recentIds: new Set(options.recentIds ?? []), seed: options.seed ?? todayIso };
  const result: DayPlan[] = [];
  let prev: Recipe | undefined;
  let pendingLeftover: { from: string; recipeId: string } | null = null;

  const canFeed = (i: number): boolean => {
    const date = dates[i]!;
    const next = dates[i + 1];
    return Boolean(next && !lockedByDate.has(next) && windowForDate(prefs, next) < TIGHT_WINDOW && daysBetween(date, next) <= MAX_LEFTOVER_GAP);
  };

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]!;
    const lockedDay = lockedByDate.get(date);
    if (lockedDay) {
      const rec = recipeById(lockedDay.recipeId)!;
      const day: DayPlan = { ...lockedDay, servings: prefs.servings };
      const source = day.leftoverFrom ? result.find((d) => d.date === day.leftoverFrom) : undefined;
      if (day.leftoverFrom) {
        if (source && source.recipeId === day.recipeId) {
          source.batchCook = true;
          delete source.extraLunch;
        } else {
          delete day.leftoverFrom;
        }
      }
      const next = dates[i + 1];
      const nextLocked = next ? lockedByDate.get(next) : undefined;
      day.batchCook = false;
      if (!day.leftoverFrom && rec.batchFriendly && canFeed(i) && (lockedDay.batchCook || windowForDate(prefs, date) >= rec.totalMin)) {
        day.batchCook = true;
        delete day.extraLunch;
        pendingLeftover = { from: date, recipeId: day.recipeId };
      } else if (nextLocked?.leftoverFrom === date) {
        day.batchCook = true;
      }
      result.push(day);
      prev = rec;
      continue;
    }

    const base = { date, weekday: weekdayOf(date), locked: false, cooked: false, servings: prefs.servings };

    if (pendingLeftover) {
      result.push({ ...base, recipeId: pendingLeftover.recipeId, leftoverFrom: pendingLeftover.from });
      prev = recipeById(pendingLeftover.recipeId);
      pendingLeftover = null;
      continue;
    }

    const windowMin = windowForDate(prefs, date);
    const feedNext = canFeed(i);
    let candidates = candidatesFor(prefs, prefs.proteins, windowMin, used);
    let pool = used;
    if (candidates.length === 0) {
      // Every matching dish is taken: repeat one rather than break a diet rule.
      pool = new Set(prev ? [prev.id] : []);
      candidates = candidatesFor(prefs, prefs.proteins, windowMin, pool);
      if (candidates.length === 0) {
        pool = new Set();
        candidates = candidatesFor(prefs, prefs.proteins, windowMin, pool);
      }
    }
    if (feedNext) {
      const batch = candidates.filter((r) => r.batchFriendly && r.totalMin <= windowMin);
      if (batch.length > 0) candidates = batch;
    }

    const picked = pickVariedRecipe(candidates, { ...context(used, prev, prefs, extra), usedIds: pool });
    if (!picked) continue;
    used.add(picked.id);
    const batchCook = feedNext && picked.batchFriendly && windowMin >= picked.totalMin;
    result.push({ ...base, recipeId: picked.id, batchCook });
    if (batchCook) pendingLeftover = { from: date, recipeId: picked.id };
    prev = picked;
  }

  return result;
}

/** Plan from the app: keeps locked meals, and a "just today" plan leaves the rest of the week alone. */
export function replan(
  current: DayPlan[],
  prefs: Preferences,
  todayIso: string,
  history: CookedEntry[] = [],
  seed?: string,
): DayPlan[] {
  const recentIds = [...recentRecipeIds(history, todayIso), ...current.map((d) => d.recipeId)];
  const keep = new Set(current.filter((d) => d.locked || (prefs.scope === "week" && d.cooked && d.date >= todayIso)).map((d) => d.date));
  for (const d of current) if (keep.has(d.date) && d.leftoverFrom) keep.add(d.leftoverFrom);
  const wasLocked = new Set(current.filter((d) => d.locked).map((d) => d.date));
  const locked = current.filter((d) => keep.has(d.date)).map((d) => ({ ...d, locked: true }));
  const restore = (plan: DayPlan[]) => plan.map((d) => (d.locked && !wasLocked.has(d.date) ? { ...d, locked: false } : d));
  if (prefs.scope !== "today") return restore(buildPlan(prefs, todayIso, todayIso, locked, { recentIds, seed }));

  const others = current.filter((d) => d.date > todayIso);
  const today = restore(buildPlan(prefs, todayIso, todayIso, locked, { recentIds, seed }));
  return repairLeftovers([...today, ...others]);
}

/** Drop leftover links whose source night is gone or changed. */
export function repairLeftovers(plan: DayPlan[]): DayPlan[] {
  const byDate = new Map(plan.map((d) => [d.date, d]));
  const fed = new Set<string>();
  const fixed = plan.map((d): DayPlan => {
    if (!d.leftoverFrom) return d;
    const source = byDate.get(d.leftoverFrom);
    if (source && !source.leftoverFrom && source.recipeId === d.recipeId) {
      fed.add(source.date);
      return d;
    }
    const { leftoverFrom: _drop, ...rest } = d;
    return rest;
  });
  return fixed.map((d) => {
    if (d.leftoverFrom) return d;
    if (fed.has(d.date)) {
      const { extraLunch: _drop, ...rest } = d;
      return { ...rest, batchCook: true };
    }
    return d.batchCook ? { ...d, batchCook: false } : d;
  });
}

export interface SwapOptions {
  /** Dishes already offered for this night, so repeated swaps keep moving. */
  seen?: Iterable<string>;
  /** Only offer something quicker than the current meal. */
  quicker?: boolean;
}

export function swapMeal(plan: DayPlan[], date: string, prefs: Preferences, protein?: ProteinGroup, options: SwapOptions = {}): DayPlan[] {
  const idx = plan.findIndex((d) => d.date === date);
  if (idx < 0) return plan;
  const current = plan[idx]!;
  if (current.locked || current.leftoverFrom) return plan;
  const currentRecipe = recipeById(current.recipeId);
  const used = new Set(plan.filter((d) => d.date !== date && !d.leftoverFrom).map((d) => d.recipeId));
  used.add(current.recipeId);
  const prev = (idx > 0 ? recipeById(plan[idx - 1]!.recipeId) : undefined) ?? currentRecipe;
  const windowMin = windowForDate(prefs, date);
  const proteins = protein ? [protein] : prefs.proteins;
  const feeds = plan.some((d) => d.leftoverFrom === date);

  const narrow = (list: Recipe[]): Recipe[] => {
    let out = list;
    if (options.quicker && currentRecipe) out = out.filter((r) => r.totalMin < currentRecipe.totalMin);
    if (feeds) {
      const batch = out.filter((r) => r.batchFriendly);
      if (batch.length > 0) out = batch;
    }
    return out;
  };

  const find = (exclude: Set<string>): Recipe[] => {
    if (options.quicker && currentRecipe) {
      const limit = Math.max(currentRecipe.totalMin - 1, 0);
      const base = { proteins, dislikes: prefs.dislikes, usedIds: exclude, maxTotalMin: limit };
      const quick = filterCandidates(RECIPES, { ...base, cuisines: [] });
      if (quick.length === 0) return [];
      // Prefer a meaningful saving over shaving off a couple of minutes.
      const target = Math.max(Math.min(...quick.map((r) => r.totalMin)), Math.min(20, currentRecipe.totalMin - 10));
      const faster = quick.filter((r) => r.totalMin <= target);
      const liked = faster.filter((r) => prefs.cuisines.length === 0 || prefs.cuisines.includes(r.cuisine));
      return narrow(liked.length > 0 ? liked : faster);
    }
    return narrow(candidatesFor(prefs, proteins, windowMin, exclude));
  };

  const withSeen = new Set([...used, ...(options.seen ?? [])]);
  let candidates = find(withSeen);
  if (candidates.length === 0 || (windowMin > 0 && !options.quicker && candidates.every((r) => r.totalMin > windowMin))) {
    const fresh = find(used);
    if (fresh.length > 0) candidates = fresh;
  }
  const picked = pickVariedRecipe(candidates, context(used, prev, prefs, { seed: `${date}:${current.recipeId}` }));
  if (!picked) return plan;

  const keepBatch = feeds && picked.batchFriendly;
  return plan.map((d, i) => {
    if (i === idx) {
      const next: DayPlan = { ...d, recipeId: picked.id, cooked: false, batchCook: keepBatch };
      if (!picked.batchFriendly) delete next.extraLunch;
      return next;
    }
    if (d.leftoverFrom !== date) return d;
    if (keepBatch) return { ...d, recipeId: picked.id, cooked: false };
    const { leftoverFrom: _drop, ...rest } = d;
    return rest;
  });
}

/** Put a chosen recipe on a date, replacing whatever was there. */
export function placeMeal(plan: DayPlan[], date: string, recipeId: string, servings: number): DayPlan[] {
  const existing = plan.find((d) => d.date === date);
  const day: DayPlan = { date, weekday: weekdayOf(date), recipeId, locked: true, cooked: false, servings: existing?.servings ?? servings, batchCook: false };
  const next = existing ? plan.map((d) => (d.date === date ? day : d)) : [...plan, day].sort((a, b) => a.date.localeCompare(b.date));
  return repairLeftovers(next);
}

/** Tonight's meal, or the next one coming up. */
export function focusDay(plan: DayPlan[], todayIso: string): DayPlan | undefined {
  return plan.find((d) => d.date === todayIso) ?? plan.filter((d) => d.date > todayIso).sort((a, b) => a.date.localeCompare(b.date))[0];
}

export function recentRecipeIds(history: CookedEntry[], todayIso: string, days = 14): string[] {
  return history.filter((h) => daysBetween(h.date, todayIso) <= days).map((h) => h.recipeId);
}

export function setCooked(plan: DayPlan[], history: CookedEntry[], date: string, cooked: boolean): { plan: DayPlan[]; history: CookedEntry[] } {
  const day = plan.find((d) => d.date === date);
  if (!day) return { plan, history };
  const rest = history.filter((h) => h.date !== date);
  return {
    plan: plan.map((d) => (d.date === date ? { ...d, cooked } : d)),
    history: cooked ? [...rest, { recipeId: day.recipeId, date }].slice(-60) : rest,
  };
}

export function matchingRecipeCount(prefs: Pick<Preferences, "proteins" | "dislikes">): number {
  return RECIPES.filter((r) => recipeMatchesProteins(r, prefs.proteins) && !recipeMentionsDislike(r, prefs.dislikes)).length;
}

export function parseDislikes(text: string): string[] {
  return [...new Set(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];
}
