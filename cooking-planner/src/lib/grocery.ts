import type { Aisle, DayPlan, GroceryItem, Recipe } from "./types";
import { recipeById } from "../data/recipes";

export type RoundMode = "recipe" | "grocery";

const COUNT_UNITS = new Set([
  "medium",
  "large",
  "small",
  "whole",
  "clove",
  "leaf",
  "slice",
  "stalk",
  "head",
  "small head",
]);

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

function nearest(qty: number, step: number): number {
  return Math.round(qty / step) * step;
}

function isCanUnit(unit: string): boolean {
  return unit.toLowerCase().startsWith("can");
}

function isCountUnit(unit: string): boolean {
  return COUNT_UNITS.has(unit.toLowerCase());
}

function packSizeG(name: string): number | null {
  const n = normalizeName(name);
  if (n.includes("ground beef") || n.includes("ground lamb")) return 450;
  if (n === "paneer") return 300;
  if (n.includes("tofu")) return 350;
  if (n.includes("spinach")) return 250;
  if (n.includes("okra")) return 450;
  if (n.includes("mushroom")) return 227;
  return null;
}

export function roundKitchenQty(
  qty: number,
  unit: string,
  name = "",
  mode: RoundMode = "recipe",
): number {
  if (qty <= 0) return 0;
  const u = unit.toLowerCase();

  if (u === "g" || u === "ml") {
    const tidy = Math.max(25, nearest(qty, 25));
    if (mode === "grocery") {
      const pack = packSizeG(name);
      if (pack) return Math.ceil(tidy / pack) * pack;
    }
    return tidy;
  }

  if (isCanUnit(u)) {
    return Math.max(1, Math.ceil(qty - 1e-9));
  }

  if (u === "tsp" || u === "tbsp") {
    const rounded = nearest(qty, 0.25);
    return rounded === 0 ? 0.25 : rounded;
  }

  if (u === "cup") {
    const rounded = nearest(qty, 0.25);
    return rounded === 0 ? 0.25 : rounded;
  }

  if (isCountUnit(u)) {
    let rounded = nearest(qty, 0.5);
    if (rounded === 0) rounded = 0.5;
    if (mode === "grocery") {
      const wholeProduce = ["onion", "tomato", "lemon", "lime", "cucumber", "eggplant", "pepper", "avocado", "potato", "carrot", "cabbage", "cauliflower", "lettuce", "bok choy"];
      if (wholeProduce.some((item) => normalizeName(name).includes(item))) {
        rounded = Math.max(1, Math.ceil(qty - 1e-9));
      } else if (u === "clove" || u === "large" || u === "whole" || u === "slice") {
        rounded = Math.max(1, Math.round(qty));
      }
    } else if (rounded < 1 && qty >= 0.4) {
      rounded = Math.max(rounded, 0.5);
    }
    if (mode === "recipe" && ["lemon", "lime", "onion", "tomato"].some((item) => normalizeName(name).includes(item)) && qty > 0 && rounded < 0.5) {
      rounded = 0.5;
    }
    return rounded;
  }

  if (qty >= 10) return Math.round(qty);
  return nearest(qty, 0.25) || 0.25;
}

/** @deprecated Use roundKitchenQty. Kept for older call sites that only pass a unit. */
export function roundQty(qty: number, unit = ""): number {
  return roundKitchenQty(qty, unit);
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
  if (unit === "small head" && qty > 1) return "small heads";
  return unit;
}

export function formatQty(qty: number): string {
  const rounded = qty;
  const whole = Math.floor(rounded + 1e-9);
  const frac = rounded - whole;
  const fracLabel =
    Math.abs(frac - 0.25) < 0.02 ? "1/4" :
    Math.abs(frac - 0.5) < 0.02 ? "1/2" :
    Math.abs(frac - 0.75) < 0.02 ? "3/4" :
    "";
  if (fracLabel && whole === 0) return fracLabel;
  if (fracLabel) return `${whole} ${fracLabel}`;
  if (Math.abs(rounded - Math.round(rounded)) < 0.02) return String(Math.round(rounded));
  return String(rounded);
}

const UNCOUNTABLE = new Set([
  "garlic", "ginger", "spinach", "cilantro", "parsley", "mint", "rice", "pasta",
  "flour", "salt", "pepper", "oil", "butter", "yogurt", "paneer", "tofu", "beef",
  "lamb", "mince", "keema", "okra", "corn", "cabbage", "lettuce", "broccoli",
]);

export function pluralizeName(name: string, qty: number): string {
  if (qty <= 1) return name;
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? name;
  const lower = last.toLowerCase();
  if (UNCOUNTABLE.has(lower) || lower.endsWith("s")) return name;
  let plural = last;
  if (/(ch|sh|x|z|o)$/i.test(last)) plural = `${last}es`;
  else if (/[^aeiou]y$/i.test(last)) plural = `${last.slice(0, -1)}ies`;
  else plural = `${last}s`;
  parts[parts.length - 1] = last[0] === last[0]?.toUpperCase() ? plural[0]!.toUpperCase() + plural.slice(1) : plural;
  return parts.join(" ");
}

export function formatIngredient(
  qty: number,
  unit: string,
  name: string,
  mode: RoundMode = "recipe",
): string {
  const rounded = roundKitchenQty(qty, unit, name, mode);
  return `${formatQty(rounded)} ${formatUnit(unit, rounded)} ${pluralizeName(name, rounded)}`.replace(/\s+/g, " ").trim();
}

function herbBunchLabel(name: string): string | null {
  const n = normalizeName(name);
  if (n.includes("cilantro")) return "cilantro";
  if (n.includes("parsley")) return "parsley";
  if (n.includes("mint")) return "mint";
  return null;
}

export function formatGroceryItem(item: GroceryItem): string {
  const n = normalizeName(item.name);
  const herb = herbBunchLabel(item.name);
  if (herb && (item.unit === "cup" || item.unit === "tbsp")) {
    const cups = item.unit === "tbsp" ? item.qty / 16 : item.qty;
    const bunches = Math.max(1, Math.ceil(cups / 1.5 - 1e-9));
    return bunches === 1 ? `1 bunch ${herb}` : `${bunches} bunches ${herb}`;
  }
  if (n.includes("ginger") && (item.unit === "tbsp" || item.unit === "tsp")) {
    const tbsp = item.unit === "tsp" ? item.qty / 3 : item.qty;
    const pieces = Math.max(1, Math.ceil(tbsp / 3 - 1e-9));
    return pieces === 1 ? "1 small piece ginger" : `${pieces} small pieces ginger`;
  }
  if (n === "garlic" && item.unit === "clove" && item.qty >= 10) {
    const heads = Math.max(1, Math.ceil(item.qty / 10));
    return heads === 1 ? "1 head garlic" : `${heads} heads garlic`;
  }
  return formatIngredient(item.qty, item.unit, item.name, "grocery");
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
    .map((item) => ({ ...item, qty: roundKitchenQty(item.qty, item.unit, item.name, "grocery") }))
    .sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
}

export function groupByAisle(items: GroceryItem[]): Record<Aisle, GroceryItem[]> {
  const groups: Record<Aisle, GroceryItem[]> = {
    produce: [],
    dairy: [],
    meat: [],
    seafood: [],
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
      lines.push(`- ${formatGroceryItem(item)}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}
