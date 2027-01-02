import { proteinGroup, recipeMatchesProteins } from "./protein";
import type { Cuisine, Protein, ProteinGroup, Recipe } from "./types";

export interface VarietyContext {
  usedIds: Set<string>;
  lastCuisine?: Cuisine;
  lastProtein?: Protein;
  lastProteinGroup?: ProteinGroup;
  preferredCuisines: Cuisine[];
  /** How often each protein group already appears in this plan. */
  groupCounts?: Partial<Record<ProteinGroup, number>>;
  /** Recipes from earlier plans, newest first. */
  recentIds?: string[];
}

const ALIASES: Record<string, string[]> = {
  coriander: ["cilantro"],
  aubergine: ["eggplant"],
  brinjal: ["eggplant"],
  okra: ["bhindi"],
  fish: ["salmon", "cod", "haddock", "tuna"],
  shellfish: ["shrimp", "prawn"],
  prawn: ["shrimp"],
  dairy: ["yogurt", "paneer", "feta", "parmesan", "cheddar", "milk", "butter", "ghee"],
  cheese: ["paneer", "feta", "parmesan", "cheddar"],
  chilli: ["chili"],
  chile: ["chili"],
  yoghurt: ["yogurt"],
  "plain yogurt": ["yogurt"],
  capsicum: ["bell pepper"],
};

function singular(term: string): string {
  if (term.length <= 3) return term;
  if (term.endsWith("chillies") || term.endsWith("chilies")) return "chili";
  if (term.endsWith("leaves")) return `${term.slice(0, -3)}f`;
  if (term.endsWith("ies")) return `${term.slice(0, -3)}y`;
  if (term.endsWith("oes")) return term.slice(0, -2);
  if (term.endsWith("s") && !term.endsWith("ss") && !term.endsWith("us")) return term.slice(0, -1);
  return term;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Short terms match from the start of a word, so "ham" skips "graham" but "egg" still finds "eggs". */
function mentions(hay: string, term: string): boolean {
  // Longer terms also match inside words, as they always have ("flower" finds "cauliflower").
  if (term.length > 3) return hay.includes(term);
  const tail = term === "egg" ? "(?:s)?(?![a-z])" : "";
  return new RegExp(`(?:^|[^a-z])${escapeRegExp(term)}${tail}`).test(hay);
}

export function recipeMentionsDislike(recipe: Recipe, dislikes: string[]): boolean {
  if (dislikes.length === 0) return false;
  const hay = `${recipe.title} ${recipe.ingredients.map((i) => `${i.name} ${i.search ?? ""}`).join(" | ")}`.toLowerCase();
  return dislikes.some((d) => {
    const term = singular(d.trim().toLowerCase());
    if (!term) return false;
    return [term, ...(Object.hasOwn(ALIASES, term) ? ALIASES[term]! : [])].some((t) => mentions(hay, t));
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
  const group = proteinGroup(recipe.protein);
  if (ctx.preferredCuisines.includes(recipe.cuisine)) score += 4;
  if (ctx.lastCuisine && recipe.cuisine !== ctx.lastCuisine) score += 6;
  if (ctx.lastProtein && recipe.protein !== ctx.lastProtein) score += 3;
  if (ctx.lastProteinGroup && group !== ctx.lastProteinGroup) score += 8;
  if (ctx.groupCounts) {
    const seen = ctx.groupCounts[group] ?? 0;
    score -= 5 * seen;
    // Lean toward other proteins once a week already has three red-meat dinners.
    if (group === "beef" && seen >= 3) score -= 8;
  }
  if (recipe.nutrition.proteinG < 25) score -= 1;
  if (recipe.batchFriendly) score += 1;
  const recent = ctx.recentIds?.indexOf(recipe.id) ?? -1;
  if (recent >= 0) score -= recent < 7 ? 12 : 6;
  return score;
}

export function pickVariedRecipe(candidates: Recipe[], ctx: VarietyContext): Recipe | null {
  let best: Recipe | null = null;
  let bestScore = -Infinity;
  for (const recipe of candidates) {
    if (ctx.usedIds.has(recipe.id)) continue;
    const score = scoreRecipe(recipe, ctx);
    if (score > bestScore || (score === bestScore && best && recipe.id.localeCompare(best.id) < 0)) {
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
