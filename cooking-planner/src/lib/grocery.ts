import { AISLES, type Aisle, type DayPlan, type GroceryItem, type Ingredient, type Recipe } from "./types";
import { RECIPES, recipeById } from "../data/recipes";
import { sideById } from "../data/sides";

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

/** Counted items that are awkward to split in the kitchen. */
const WHOLE_ONLY = new Set(["eggs", "burger buns", "corn tortillas", "whole wheat roti", "salmon fillets", "cod fillets", "bay leaf", "dried red chili"]);
const WHOLE_ONLY_UNITS = new Set(["clove", "slice", "leaf", "stalk"]);

const VOLUME_TSP: Record<string, number> = { tsp: 1, tbsp: 3, cup: 48 };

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

/** Servings actually cooked on a night, including a double batch or extra lunch portions. */
export function cookServings(day: DayPlan): number {
  return (day.batchCook ? day.servings * 2 : day.servings) + (day.extraServings ?? 0);
}

function nearest(qty: number, step: number): number {
  return Math.round(qty / step) * step;
}

function ceilTo(qty: number, step: number): number {
  return Math.max(step, Math.ceil(qty / step - 1e-9) * step);
}

function isCanUnit(unit: string): boolean {
  return unit.toLowerCase().startsWith("can");
}

function isCountUnit(unit: string): boolean {
  return COUNT_UNITS.has(unit.toLowerCase());
}

function packSizeG(name: string): number | null {
  const n = normalizeName(name);
  if (n.includes("ground beef")) return 450;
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
  if (!(qty > 0)) return 0;
  const u = unit.toLowerCase();

  if (u === "g" || u === "ml") {
    if (mode === "grocery") {
      const pack = packSizeG(name);
      // Allow a little slack so 360 g of tofu does not mean buying two blocks.
      if (pack) return Math.max(1, Math.ceil(qty / pack - 0.05)) * pack;
      return ceilTo(qty, qty < 100 ? 10 : 25);
    }
    const step = qty < 100 ? 5 : 25;
    return Math.max(step, nearest(qty, step));
  }

  if (isCanUnit(u)) {
    return mode === "grocery" ? ceilTo(qty, 1) : Math.max(0.25, nearest(qty, 0.25));
  }

  if (u === "tsp" || u === "tbsp") {
    const step = qty < 0.2 ? 0.125 : 0.25;
    return mode === "grocery" ? ceilTo(qty, 0.25) : Math.max(step, nearest(qty, step));
  }

  if (u === "cup") {
    if (mode === "grocery") return ceilTo(qty, 0.25);
    if (Math.abs(qty - 1 / 3) < 0.03) return 1 / 3;
    if (Math.abs(qty - 2 / 3) < 0.03) return 2 / 3;
    const step = qty < 0.2 ? 0.125 : 0.25;
    return Math.max(step, nearest(qty, step));
  }

  if (isCountUnit(u)) {
    if (mode === "grocery") return ceilTo(qty, 1);
    if (WHOLE_ONLY.has(normalizeName(name)) || WHOLE_ONLY_UNITS.has(u)) return Math.max(1, Math.round(qty));
    const step = qty < 0.4 ? 0.25 : 0.5;
    return Math.max(step, nearest(qty, step));
  }

  if (qty >= 10) return Math.round(qty);
  return nearest(qty, 0.25) || 0.25;
}

const PLURALS: Record<string, string> = {
  clove: "cloves",
  slice: "slices",
  leaf: "leaves",
  stalk: "stalks",
  head: "heads",
  can: "cans",
  cup: "cups",
};

export function formatUnit(unit: string, qty: number): string {
  if (qty > 1 && PLURALS[unit]) return PLURALS[unit]!;
  if (unit.startsWith("can ") && qty > 1) return unit.replace(/^can/, "cans");
  if (unit === "small head" && qty > 1) return "small heads";
  return unit;
}

const FRACTIONS: [number, string][] = [
  [0.125, "1/8"],
  [0.25, "1/4"],
  [1 / 3, "1/3"],
  [0.5, "1/2"],
  [2 / 3, "2/3"],
  [0.75, "3/4"],
];

export function formatQty(qty: number): string {
  const whole = Math.floor(qty + 1e-9);
  const frac = qty - whole;
  const fracLabel = FRACTIONS.find(([value]) => Math.abs(frac - value) < 0.02)?.[1] ?? "";
  if (fracLabel && whole === 0) return fracLabel;
  if (fracLabel) return `${whole} ${fracLabel}`;
  if (Math.abs(qty - Math.round(qty)) < 0.02) return String(Math.round(qty));
  return String(Math.round(qty * 100) / 100);
}

const UNCOUNTABLE = new Set([
  "garlic", "ginger", "spinach", "cilantro", "parsley", "mint", "rice", "pasta",
  "flour", "salt", "pepper", "oil", "butter", "yogurt", "paneer", "tofu", "beef",
  "lamb", "mince", "keema", "okra", "corn", "cabbage", "lettuce", "broccoli",
  "roti", "choy", "cauliflower", "celery", "bread",
]);

const IRREGULAR: Record<string, string> = {
  leaf: "leaves",
  avocado: "avocados",
  chili: "chilies",
};

const SINGULAR: Record<string, string> = {
  eggs: "egg",
  "burger buns": "burger bun",
  "corn tortillas": "corn tortilla",
  "salmon fillets": "salmon fillet",
  "cod fillets": "cod fillet",
};

export function pluralizeName(name: string, qty: number): string {
  if (qty <= 1) return SINGULAR[normalizeName(name)] ?? name;
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? name;
  const lower = last.toLowerCase();
  if (lower === "pepper" && parts.includes("bell")) parts[parts.length - 1] = "peppers";
  if (UNCOUNTABLE.has(lower) || lower.endsWith("s")) return parts.join(" ");
  let plural = last;
  if (IRREGULAR[lower]) plural = IRREGULAR[lower]!;
  else if (/(ch|sh|x|z|o)$/i.test(last)) plural = `${last}es`;
  else if (/[^aeiou]y$/i.test(last)) plural = `${last.slice(0, -1)}ies`;
  else plural = `${last}s`;
  parts[parts.length - 1] = plural;
  return parts.join(" ");
}

export function formatIngredient(
  qty: number,
  unit: string,
  name: string,
  mode: RoundMode = "recipe",
): string {
  const rounded = roundKitchenQty(qty, unit, name, mode);
  const label = isCountUnit(unit) ? pluralizeName(name, rounded) : isCanUnit(unit) ? name.replace(/^canned /, "") : name;
  const shownUnit = unit === "whole" ? "" : formatUnit(unit, rounded);
  return `${formatQty(rounded)} ${shownUnit} ${label}`.replace(/\s+/g, " ").trim();
}

function herbBunchLabel(name: string): string | null {
  const n = normalizeName(name);
  return ["cilantro", "parsley", "mint", "dill"].find((herb) => n.includes(herb)) ?? null;
}

function counted(n: number, one: string, many: string, what: string): string {
  return `${n} ${n === 1 ? one : many} ${what}`;
}

export function formatGroceryItem(item: GroceryItem): string {
  const n = normalizeName(item.name);
  const perUnit = VOLUME_TSP[item.unit];
  const tsp = perUnit ? item.qty * perUnit : 0;
  const herb = herbBunchLabel(item.name);
  if (herb && perUnit) {
    return counted(ceilTo(tsp / 48 / 1.5, 1), "bunch", "bunches", herb);
  }
  if (n.includes("ginger") && perUnit) {
    return counted(ceilTo(tsp / 3 / 3, 1), "small piece", "small pieces", "ginger");
  }
  if (n === "garlic" && item.unit === "clove" && item.qty >= 10) {
    return counted(ceilTo(item.qty / 10, 1), "head", "heads", "garlic");
  }
  if (n === "green onion" && item.unit === "stalk") {
    return counted(ceilTo(item.qty / 6, 1), "bunch", "bunches", "green onion");
  }
  if (n.includes("broth") && perUnit) {
    return counted(ceilTo(tsp / 48 / 3.75, 1), "carton (900 ml)", "cartons (900 ml)", item.name);
  }
  if (perUnit && item.unit !== "cup") {
    if (tsp >= 12) return formatIngredient(tsp / 48, "cup", item.name, "grocery");
    if (item.unit === "tsp" && tsp >= 3) return formatIngredient(tsp / 3, "tbsp", item.name, "grocery");
  }
  return formatIngredient(item.qty, item.unit, item.name, "grocery");
}

/**
 * One grocery unit per ingredient, so "1 tsp oil" and "2 tbsp oil" land on the same row.
 * The most common unit in the library wins, which keeps most saved keys unchanged.
 */
let canonicalUnits: Map<string, string> | null = null;

function canonicalUnit(name: string, unit: string): string {
  if (!VOLUME_TSP[unit]) return unit;
  if (!canonicalUnits) {
    const counts = new Map<string, Map<string, number>>();
    for (const recipe of RECIPES) {
      for (const ing of recipe.ingredients) {
        if (!VOLUME_TSP[ing.unit]) continue;
        const n = normalizeName(ing.name);
        const byUnit = counts.get(n) ?? new Map<string, number>();
        byUnit.set(ing.unit, (byUnit.get(ing.unit) ?? 0) + 1);
        counts.set(n, byUnit);
      }
    }
    canonicalUnits = new Map();
    for (const [n, byUnit] of counts) {
      const [top] = [...byUnit.entries()].sort((a, b) => b[1] - a[1]);
      if (top) canonicalUnits.set(n, top[0]);
    }
  }
  return canonicalUnits.get(normalizeName(name)) ?? unit;
}

const RENAMED: Record<string, [string, string]> = {
  "cumin|tsp": ["ground cumin", "tsp"],
  "turmeric|tsp": ["ground turmeric", "tsp"],
  "bell pepper|medium": ["bell pepper", "whole"],
  "yellow onion|large": ["yellow onion", "medium"],
  "yellow onion|small": ["yellow onion", "medium"],
  "eggplant|large": ["eggplant", "medium"],
  "brown rice|cup": ["quick-cooking brown rice", "cup"],
  "lean ground lamb|g": ["lean ground beef", "g"],
  "kidney beans|cup": ["kidney beans", "can (540 ml)"],
  "crushed tomatoes|cup": ["crushed tomatoes", "can (796 ml)"],
  "lettuce|cup": ["shredded lettuce", "cup"],
};

/** Maps a grocery key saved by an older version to the key used today. */
export function migrateGroceryKey(key: string): string {
  const renamed = Object.hasOwn(RENAMED, key) ? RENAMED[key] : undefined;
  if (renamed) return groceryKey(renamed[0], canonicalUnit(renamed[0], renamed[1]));
  const split = key.lastIndexOf("|");
  if (split < 0) return key;
  const name = key.slice(0, split);
  return groceryKey(name, canonicalUnit(name, key.slice(split + 1)));
}

export function aggregateGroceries(
  plan: DayPlan[],
  recipes: Record<string, Recipe> = {},
): GroceryItem[] {
  const lookup = (id: string) => recipes[id] ?? recipeById(id);
  const map = new Map<string, GroceryItem>();

  const addAll = (ingredients: Ingredient[], base: number, servings: number) => {
    for (const ing of ingredients) {
      const unit = canonicalUnit(ing.name, ing.unit);
      const key = groceryKey(ing.name, unit);
      const scaled = scaleQty(ing.qty, base, servings);
      const add = unit === ing.unit ? scaled : (scaled * VOLUME_TSP[ing.unit]!) / VOLUME_TSP[unit]!;
      const existing = map.get(key);
      if (existing) {
        existing.qty += add;
        existing.staple ||= Boolean(ing.staple);
      } else {
        map.set(key, {
          key,
          name: ing.name,
          qty: add,
          unit,
          aisle: ing.aisle,
          staple: Boolean(ing.staple),
          search: ing.search ?? ing.name,
        });
      }
    }
  };

  for (const day of plan) {
    const recipe = lookup(day.recipeId);
    if (!recipe) continue;
    if (!day.leftoverFrom) addAll(recipe.ingredients, recipe.servings, cookServings(day));
    // A side goes with the people eating that night, leftover nights included.
    const side = sideById(day.sideId);
    if (side) addAll(side.ingredients, 1, day.servings);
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
  opts: { pantryHave?: Record<string, boolean>; checked?: Record<string, boolean>; storeName?: string } = {},
): string {
  const pantryHave = opts.pantryHave ?? {};
  const checked = opts.checked ?? {};
  const lines = [`Grocery list${opts.storeName ? ` — ${opts.storeName}` : ""}`, ""];
  const groups = groupByAisle(items);
  for (const aisle of AISLES) {
    const visible = groups[aisle.id].filter((item) => !pantryHave[item.key] && !checked[item.key]);
    if (visible.length === 0) continue;
    lines.push(aisle.label.toUpperCase());
    for (const item of visible) {
      lines.push(`- ${formatGroceryItem(item)}`);
    }
    lines.push("");
  }
  if (lines.length === 2) lines.push("Nothing left to buy.");
  return lines.join("\n").trim() + "\n";
}
