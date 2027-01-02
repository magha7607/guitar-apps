import { proteinGroup, recipeMatchesProteins } from "./protein";
import type { Cuisine, Protein, ProteinGroup, Recipe } from "./types";

export interface VarietyContext {
  usedIds: Set<string>;
  lastCuisine?: Cuisine;
  lastProtein?: Protein;
  lastProteinGroup?: ProteinGroup;
  preferredCuisines: Cuisine[];
}

export function recipeMentionsDislike(recipe: Recipe, dislikes: string[]): boolean {
  if (dislikes.length === 0) return false;
  const hay = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
  return dislikes.some((d) => {
    const term = d.trim().toLowerCase();
    return term.length > 0 && hay.includes(term);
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
  let score = 10;
  if (ctx.preferredCuisines.includes(recipe.cuisine)) score += 4;
  if (ctx.lastCuisine && recipe.cuisine !== ctx.lastCuisine) score += 6;
  if (ctx.lastProtein && recipe.protein !== ctx.lastProtein) score += 3;
  if (ctx.lastProteinGroup && proteinGroup(recipe.protein) !== ctx.lastProteinGroup) score += 8;
  if (recipe.protein === "veg") score -= 1;
  if (recipe.batchFriendly) score += 1;
  return score;
}

export function pickVariedRecipe(candidates: Recipe[], ctx: VarietyContext): Recipe | null {
  const open = candidates.filter((r) => !ctx.usedIds.has(r.id));
  if (open.length === 0) return null;
  const ranked = [...open].sort((a, b) => {
    const diff = scoreRecipe(b, ctx) - scoreRecipe(a, ctx);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
  return ranked[0] ?? null;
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
