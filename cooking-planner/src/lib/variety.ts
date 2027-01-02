import { proteinGroup, recipeMatchesProteins } from "./protein";
import type { Cuisine, Protein, ProteinGroup, Recipe } from "./types";

export interface VarietyContext {
  usedIds: Set<string>;
  lastCuisine?: Cuisine;
  lastProtein?: Protein;
  lastProteinGroup?: ProteinGroup;
  preferredCuisines: Cuisine[];
  /** How often each protein group already appears this week. */
  groupCounts?: Partial<Record<ProteinGroup, number>>;
  /** How often each finer protein tag (eggs, lentils…) already appears. */
  proteinCounts?: Partial<Record<Protein, number>>;
  /** Dishes cooked or planned recently; avoided when there is a choice. */
  recentIds?: Set<string>;
  /** Changes the tie-break so each week and each replan differs. */
  seed?: string;
}

const ALIASES: Record<string, string[]> = {
  coriander: ["cilantro", "coriander"],
  dhania: ["cilantro"],
  aubergine: ["eggplant"],
  brinjal: ["eggplant"],
  bhindi: ["okra"],
  capsicum: ["bell pepper"],
  prawn: ["shrimp"],
  chilli: ["chili"],
  chilly: ["chili"],
  chily: ["chili"],
  chile: ["chili"],
  yoghurt: ["yogurt"],
  dahi: ["yogurt"],
  cheese: ["cheese", "cheddar", "parmesan", "feta", "paneer"],
  dairy: ["yogurt", "milk", "butter", "cheddar", "parmesan", "feta", "paneer", "ghee"],
  fish: ["fish", "salmon", "cod", "haddock", "tuna"],
};

function stem(term: string): string {
  if (term.length <= 3) return term;
  if (term.endsWith("ies")) return `${term.slice(0, -3)}y`;
  if (/(oes|ches|shes)$/.test(term)) return term.slice(0, -2);
  if (term.endsWith("s") && !term.endsWith("ss")) return term.slice(0, -1);
  return term;
}

function dislikePattern(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Whole words only, so "egg" skips "eggplant" and "pea" skips "chickpeas".
  const body = escaped.endsWith("y") ? `${escaped.slice(0, -1)}(?:y|ies)` : `${escaped}(?:e?s)?`;
  return new RegExp(`(?:^|[^a-z])${body}(?:$|[^a-z])`);
}

export function recipeMentionsDislike(recipe: Recipe, dislikes: string[]): boolean {
  if (dislikes.length === 0) return false;
  const hay = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" | ")}`.toLowerCase();
  return dislikes.some((d) => {
    const term = stem(d.trim().toLowerCase());
    if (!term) return false;
    return (Object.hasOwn(ALIASES, term) ? ALIASES[term]! : [term]).some((t) => dislikePattern(t).test(hay));
  });
}

export function filterCandidates(
  recipes: Recipe[],
  opts: {
    cuisines: Cuisine[];
    proteins: ProteinGroup[];
    dislikes: string[];
    maxTotalMin: number;
    usedIds: Set<string>;
  },
): Recipe[] {
  const cuisineSet = new Set(opts.cuisines);
  return recipes.filter((recipe) => {
    if (opts.usedIds.has(recipe.id)) return false;
    if (!recipeMatchesProteins(recipe, opts.proteins)) return false;
    if (cuisineSet.size > 0 && !cuisineSet.has(recipe.cuisine)) return false;
    if (recipe.totalMin > opts.maxTotalMin) return false;
    if (recipeMentionsDislike(recipe, opts.dislikes)) return false;
    return true;
  });
}

export function scoreRecipe(recipe: Recipe, ctx: VarietyContext): number {
  const group = proteinGroup(recipe.protein);
  let score = 10;
  if (ctx.preferredCuisines.includes(recipe.cuisine)) score += 4;
  if (ctx.lastCuisine && recipe.cuisine !== ctx.lastCuisine) score += 6;
  if (ctx.lastProtein && recipe.protein !== ctx.lastProtein) score += 3;
  if (ctx.lastProteinGroup && group !== ctx.lastProteinGroup) score += 8;
  if (recipe.protein === "veg") score -= 1;
  if (recipe.batchFriendly) score += 1;
  if (ctx.recentIds?.has(recipe.id)) score -= 12;
  score -= 2.5 * (ctx.groupCounts?.[group] ?? 0);
  score -= 1.5 * (ctx.proteinCounts?.[recipe.protein] ?? 0);
  // Keep red meat to a couple of nights a week when other proteins are chosen.
  if (group === "beef" && (ctx.groupCounts?.beef ?? 0) >= 2) score -= 6;
  return score;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function pickVariedRecipe(candidates: Recipe[], ctx: VarietyContext): Recipe | null {
  let best: Recipe | null = null;
  let bestScore = -Infinity;
  for (const recipe of candidates) {
    if (ctx.usedIds.has(recipe.id)) continue;
    const jitter = ctx.seed ? hash(`${ctx.seed}:${recipe.id}`) * 3 : 0;
    const score = scoreRecipe(recipe, ctx) + jitter;
    if (score > bestScore || (score === bestScore && best && recipe.id < best.id)) {
      best = recipe;
      bestScore = score;
    }
  }
  return best;
}

export function weekHasRepeats(recipeIds: string[]): boolean {
  return new Set(recipeIds).size !== recipeIds.length;
}

export function cuisineRotationBreaks(cuisines: Cuisine[]): number {
  let breaks = 0;
  for (let i = 1; i < cuisines.length; i++) {
    if (cuisines[i] === cuisines[i - 1]) breaks += 1;
  }
  return breaks;
}

export function proteinRotationBreaks(proteins: string[]): number {
  let breaks = 0;
  for (let i = 1; i < proteins.length; i++) {
    if (proteins[i] === proteins[i - 1]) breaks += 1;
  }
  return breaks;
}
