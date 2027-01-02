import { recipeById } from "../data/recipes";
import { proteinGroup } from "./protein";
import type { Cuisine, DayPlan, Recipe } from "./types";

const AROMATICS = /garlic|ginger|chili|lemon|lime|cilantro|parsley|mint|dill|onion|tofu/;
const VEGETABLES = /spinach|peas|pepper|carrot|broccoli|cabbage|cucumber|tomato|lettuce|greens|mushroom|bok choy|green beans|okra|cauliflower|eggplant|vegetable mix|celery|edamame/;

/** Distinct vegetables in a dish, ignoring aromatics and garnishes. */
export function vegetablesIn(recipe: Recipe): string[] {
  const found = new Set<string>();
  for (const ing of recipe.ingredients) {
    const name = ing.name.toLowerCase();
    if (ing.aisle === "spices" || AROMATICS.test(name) || /paste|passata/.test(name)) continue;
    const hit = name.match(VEGETABLES)?.[0];
    if (hit) found.add(hit === "lettuce" ? "greens" : hit);
  }
  return [...found];
}

const SIDES: Record<Cuisine, string> = {
  pakistani: "Sliced cucumber, tomato, and onion with lemon",
  indian: "Sliced cucumber and carrot with lemon and a pinch of cumin",
  italian: "A handful of arugula or mixed greens with lemon",
  mexican: "Shredded cabbage or lettuce with lime",
  "middle-eastern": "Chopped cucumber and tomato with lemon",
  "east-asian": "Microwaved frozen broccoli or edamame with a dash of soy",
  mediterranean: "Cucumber, cherry tomatoes, and a little olive oil",
  american: "Baby carrots and snap peas, or a bagged salad",
  canadian: "Microwaved frozen peas or green beans",
};

const CARBS: Record<Cuisine, string> = {
  pakistani: "a whole wheat roti or a small scoop of rice",
  indian: "a whole wheat roti or a small scoop of rice",
  italian: "a slice of whole grain bread",
  mexican: "a couple of corn tortillas",
  "middle-eastern": "half a whole wheat pita",
  "east-asian": "a small scoop of rice",
  mediterranean: "half a whole wheat pita",
  american: "a slice of whole wheat toast",
  canadian: "a slice of whole grain bread",
};

const CARB_FOODS = /rice|pasta|bread|roti|pita|tortilla|buns|potato|couscous|wheat/;

/** One or two no-effort additions that round out the plate. */
export function plateTips(recipe: Recipe): string[] {
  const tips: string[] = [];
  if (vegetablesIn(recipe).length < 2) tips.push(`${SIDES[recipe.cuisine]}. About 2 minutes.`);
  if (recipe.nutrition.proteinG < 18) tips.push("Add half a cup of Greek yogurt or a boiled egg for more protein.");
  const hasCarb = recipe.ingredients.some((i) => CARB_FOODS.test(i.name) && !/vinegar|breadcrumbs/.test(i.name));
  if (!hasCarb && recipe.nutrition.kcal < 480) tips.push(`Round it out with ${CARBS[recipe.cuisine]}.`);
  return tips;
}

export interface WeekSummary {
  meals: number;
  cooked: number;
  avgProtein: number;
  avgKcal: number;
  avgMinutes: number;
  meatless: number;
  vegetables: number;
}

export function weekSummary(plan: DayPlan[]): WeekSummary {
  const rows = plan.flatMap((d) => {
    const r = recipeById(d.recipeId);
    return r ? [{ d, r }] : [];
  });
  const avg = (f: (r: Recipe) => number) => (rows.length ? Math.round(rows.reduce((sum, { r }) => sum + f(r), 0) / rows.length) : 0);
  const veg = new Set(rows.flatMap(({ r }) => vegetablesIn(r)));
  const cooks = rows.filter(({ d }) => !d.leftoverFrom);
  return {
    meals: rows.length,
    cooked: rows.filter(({ d }) => d.cooked).length,
    avgProtein: avg((r) => r.nutrition.proteinG),
    avgKcal: Math.round(avg((r) => r.nutrition.kcal) / 10) * 10,
    avgMinutes: cooks.length ? Math.round(cooks.reduce((s, { r }) => s + r.totalMin, 0) / cooks.length) : 0,
    meatless: rows.filter(({ r }) => ["vegetarian", "tofu"].includes(proteinGroup(r.protein))).length,
    vegetables: veg.size,
  };
}

/** A heads-up for tomorrow's dinner, when something needs doing tonight. */
export function prepAhead(recipe: Recipe): string | null {
  const frozen = recipe.ingredients.find((i) => (i.aisle === "meat" || i.aisle === "seafood"));
  if (!frozen) return null;
  const name = frozen.name.replace(/^(raw|lean|boneless) /, "");
  return `If the ${name} ${name.endsWith("s") ? "are" : "is"} frozen, move ${name.endsWith("s") ? "them" : "it"} to the fridge tonight.`;
}
