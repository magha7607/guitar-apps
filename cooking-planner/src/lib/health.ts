import { recipeById } from "../data/recipes";
import { sideById, type Side } from "../data/sides";
import { recipeMentionsDislike } from "./variety";
import type { DayPlan, Recipe } from "./types";

const NOT_VEG = /garlic|ginger|onion|lemon|lime|chili|cilantro|parsley|mint|dill|potato|tofu/;
const PANTRY_VEG = /tomato/;

/** Rough count of the vegetables in a dish, ignoring aromatics, herbs, and potatoes. */
export function vegetableCount(recipe: Recipe): number {
  let count = 0;
  for (const ing of recipe.ingredients) {
    const name = ing.name.toLowerCase();
    if (name.includes("vegetable mix")) count += 3;
    else if (ing.aisle === "produce") count += NOT_VEG.test(name) ? 0 : 1;
    else if (ing.aisle === "frozen" || (ing.aisle === "pantry" && PANTRY_VEG.test(name))) count += 1;
  }
  return count;
}

const PAIRINGS: Record<Recipe["cuisine"], string[]> = {
  pakistani: ["kachumber", "carrots"],
  indian: ["kachumber", "carrots"],
  italian: ["greens-oil", "broccoli"],
  mexican: ["slaw", "pepper"],
  "middle-eastern": ["chopped", "carrots"],
  "east-asian": ["broccoli", "smashed"],
  mediterranean: ["greens-oil", "chopped"],
  american: ["greens", "carrots"],
  canadian: ["peas", "carrots"],
};

/** A two-minute vegetable side for dishes that are light on vegetables. */
export function suggestSide(recipe: Recipe, dislikes: string[] = []): Side | null {
  if (vegetableCount(recipe) >= 3) return null;
  const avoid = dislikes.map((d) => d.trim().toLowerCase()).filter(Boolean);
  const options = [...PAIRINGS[recipe.cuisine], "cherry"].map((id) => sideById(id)!);
  const dish = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
  const safe = options.filter((side) =>
    !side.words.some((w) => avoid.some((d) => d.includes(w) || w.includes(d))) &&
    !recipeMentionsDislike({ ...recipe, title: side.label, ingredients: side.ingredients }, avoid));
  // Prefer a side whose main vegetable is not already in the dish.
  const overlap = (side: Side) => (new RegExp(`\\b${side.words[0]}`).test(dish) ? 1 : 0);
  return [...safe].sort((a, b) => overlap(a) - overlap(b))[0] ?? null;
}

export function easySide(recipe: Recipe, dislikes: string[] = []): string | null {
  return suggestSide(recipe, dislikes)?.label ?? null;
}

/** The side already on the grocery list for this night, or else the suggestion. */
export function sideForDay(day: DayPlan | undefined, recipe: Recipe, dislikes: string[]): Side | null {
  return sideById(day?.sideId) ?? suggestSide(recipe, dislikes);
}

export interface WeekSummary {
  meals: number;
  cooked: number;
  avgProteinG: number;
  cookMinutes: number;
}

export function weekSummary(plan: DayPlan[]): WeekSummary {
  const rows = plan.flatMap((day) => {
    const recipe = recipeById(day.recipeId);
    return recipe ? [{ day, recipe }] : [];
  });
  return {
    meals: rows.length,
    cooked: rows.filter((r) => r.day.cooked).length,
    avgProteinG: Math.round(rows.reduce((sum, r) => sum + r.recipe.nutrition.proteinG, 0) / (rows.length || 1)),
    cookMinutes: rows.reduce((sum, r) => sum + (r.day.leftoverFrom ? 0 : r.recipe.activeMin), 0),
  };
}
