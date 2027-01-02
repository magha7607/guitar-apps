import type { Aisle, DayPlan, GroceryItem, Recipe } from "./types";
import { recipeById } from "../data/recipes";

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function groceryKey(name: string, unit: string): string {
  return `${normalizeName(name)}|${unit.trim().toLowerCase()}`;
}

export function scaleQty(qty: number, recipeServings: number, planServings: number): number {
  if (recipeServings <= 0) return qty;
  return (qty * planServings) / recipeServings;
}

export function roundQty(qty: number, unit = ""): number {
  const u = unit.toLowerCase();
  if (u === "g" || u === "ml") {
    if (qty >= 100) return Math.round(qty / 10) * 10;
    if (qty >= 20) return Math.round(qty / 5) * 5;
    return Math.round(qty);
  }
  if (qty >= 10) return Math.round(qty);
  if (qty >= 1) return Math.round(qty * 4) / 4;
  return Math.round(qty * 8) / 8;
}

const PLURALS: Record<string, string> = {
  clove: "cloves",
  slice: "slices",
  leaf: "leaves",
  stalk: "stalks",
  head: "heads",
  can: "cans",
};

export function formatUnit(unit: string, qty: number): string {
  if (qty > 1 && PLURALS[unit]) return PLURALS[unit]!;
  if (unit.startsWith("can ") && qty > 1) return unit.replace(/^can/, "cans");
  return unit;
}

export function formatIngredient(qty: number, unit: string, name: string): string {
  return `${formatQty(qty)} ${formatUnit(unit, qty)} ${name}`.replace(/\s+/g, " ").trim();
}

export function formatQty(qty: number): string {
  const rounded = roundQty(qty);
  const whole = Math.floor(rounded + 1e-9);
  const frac = rounded - whole;
  const fracLabel =
    Math.abs(frac - 0.25) < 0.02 ? "1/4" :
    Math.abs(frac - 0.5) < 0.02 ? "1/2" :
    Math.abs(frac - 0.75) < 0.02 ? "3/4" :
    Math.abs(frac - 0.125) < 0.02 ? "1/8" :
    Math.abs(frac - 0.375) < 0.02 ? "3/8" :
    Math.abs(frac - 0.625) < 0.02 ? "5/8" :
    Math.abs(frac - 0.875) < 0.02 ? "7/8" :
    "";
  if (fracLabel && whole === 0) return fracLabel;
  if (fracLabel) return `${whole} ${fracLabel}`;
  if (Math.abs(rounded - Math.round(rounded)) < 0.02) return String(Math.round(rounded));
  return String(rounded);
}

export function aggregateGroceries(
  plan: DayPlan[],
  recipes: Record<string, Recipe> = {},
): GroceryItem[] {
  const lookup = (id: string) => recipes[id] ?? recipeById(id);
  const map = new Map<string, GroceryItem>();

  for (const day of plan) {
    if (day.leftoverFrom) continue;
    const recipe = lookup(day.recipeId);
    if (!recipe) continue;
    const servings = day.batchCook ? day.servings * 2 : day.servings;
    for (const ing of recipe.ingredients) {
      const key = groceryKey(ing.name, ing.unit);
      const add = scaleQty(ing.qty, recipe.servings, servings);
      const existing = map.get(key);
      if (existing) {
        existing.qty += add;
      } else {
        map.set(key, {
          key,
          name: ing.name,
          qty: add,
          unit: ing.unit,
          aisle: ing.aisle,
          staple: Boolean(ing.staple),
          search: ing.search ?? ing.name,
        });
      }
    }
  }

  return [...map.values()]
    .map((item) => ({ ...item, qty: roundQty(item.qty, item.unit) }))
    .sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
}

export function groupByAisle(items: GroceryItem[]): Record<Aisle, GroceryItem[]> {
  const groups: Record<Aisle, GroceryItem[]> = {
    produce: [],
    dairy: [],
    meat: [],
    pantry: [],
    spices: [],
    frozen: [],
    bakery: [],
  };
  for (const item of items) groups[item.aisle].push(item);
  return groups;
}

export function groceryListText(
  items: GroceryItem[],
  opts: { pantryHave?: Record<string, boolean>; storeName?: string } = {},
): string {
  const pantryHave = opts.pantryHave ?? {};
  const lines = [`Grocery list${opts.storeName ? ` — ${opts.storeName}` : ""}`, ""];
  const groups = groupByAisle(items);
  for (const [aisle, rows] of Object.entries(groups)) {
    const visible = rows.filter((item) => !pantryHave[item.key]);
    if (visible.length === 0) continue;
    lines.push(aisle.toUpperCase());
    for (const item of visible) {
      lines.push(`- ${formatIngredient(item.qty, item.unit, item.name)}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}
