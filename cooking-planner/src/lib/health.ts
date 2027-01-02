import { recipeById } from "../data/recipes";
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

const SIDES: Record<Recipe["cuisine"], [string, string[]][]> = {
  pakistani: [["sliced cucumber and tomato with lemon", ["cucumber", "tomato", "lemon"]], ["a handful of baby carrots", ["carrot"]]],
  indian: [["sliced cucumber and tomato with lemon", ["cucumber", "tomato", "lemon"]], ["a handful of baby carrots", ["carrot"]]],
  italian: [["bagged greens with olive oil and lemon", ["greens", "lettuce", "lemon"]], ["steamed frozen broccoli", ["broccoli"]]],
  mexican: [["bagged coleslaw mix with lime", ["coleslaw", "cabbage", "lime"]], ["sliced bell pepper", ["pepper"]]],
  "middle-eastern": [["chopped cucumber and tomato", ["cucumber", "tomato"]], ["a handful of baby carrots", ["carrot"]]],
  "east-asian": [["steamed frozen broccoli", ["broccoli"]], ["smashed cucumber with rice vinegar", ["cucumber"]]],
  mediterranean: [["bagged greens with olive oil and lemon", ["greens", "lettuce", "lemon"]], ["chopped cucumber and tomato", ["cucumber", "tomato"]]],
  american: [["bagged greens with a squeeze of lemon", ["greens", "lettuce", "lemon"]], ["a handful of baby carrots", ["carrot"]]],
  canadian: [["steamed frozen peas", ["pea"]], ["a handful of baby carrots", ["carrot"]]],
};

/** A two-minute vegetable side for dishes that are light on vegetables. */
export function easySide(recipe: Recipe, dislikes: string[] = []): string | null {
  if (vegetableCount(recipe) >= 3) return null;
  const avoid = dislikes.map((d) => d.trim().toLowerCase()).filter(Boolean);
  const options = [...SIDES[recipe.cuisine], ["a handful of cherry tomatoes", ["tomato"]] as [string, string[]]];
  const dish = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
  const safe = options.filter(([, words]) => !words.some((w) => avoid.some((d) => d.includes(w) || w.includes(d))));
  // Prefer a side whose main vegetable is not already in the dish.
  const overlap = (words: string[]) => (new RegExp(`\\b${words[0]}`).test(dish) ? 1 : 0);
  const ok = [...safe].sort((a, b) => overlap(a[1]) - overlap(b[1]))[0];
  return ok ? ok[0] : null;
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
