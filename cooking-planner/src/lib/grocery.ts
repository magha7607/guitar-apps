import { AISLES, type Aisle, type DayPlan, type GroceryItem, type Recipe } from "./types";
import { recipeById } from "../data/recipes";

export type RoundMode = "recipe" | "grocery";

const COUNT_UNITS = new Set(["medium", "large", "small", "whole", "clove", "leaf", "slice", "stalk", "head", "small head"]);
const SIZE_UNITS = new Set(["medium", "large", "small", "whole"]);
/** Items that are only sensible whole, even inside a recipe. */
const WHOLE_ONLY = /\b(eggs?|buns?|tortillas?|fillets?|bay leaf|roti|pita|chili)\b/;
const WHOLE_UNITS = new Set(["clove", "slice", "leaf"]);

const TSP_PER: Record<string, number> = { tsp: 1, tbsp: 3, cup: 48 };

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function groceryKey(name: string, unit: string): string {
  return `${normalizeName(name)}|${unit.trim().toLowerCase()}`;
}

/** Servings to cook on a given night: a double batch, or an extra portion for lunch. */
export function cookServings(day: DayPlan): number {
  if (day.batchCook) return day.servings * 2;
  return day.servings + (day.extraLunch && !day.leftoverFrom ? 1 : 0);
}

export function scaleQty(qty: number, recipeServings: number, planServings: number): number {
  if (recipeServings <= 0) return qty;
  return (qty * planServings) / recipeServings;
}

function nearest(qty: number, step: number): number {
  return Math.round(qty / step + 1e-9) * step;
}

function ceilWhole(qty: number): number {
  return Math.max(1, Math.ceil(qty - 1e-6));
}

function isPackUnit(unit: string): boolean {
  return /^(can|pouch)\b/.test(unit.toLowerCase());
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

/** Nearest kitchen fraction: quarters, plus thirds. */
function kitchenFraction(qty: number): number {
  const whole = Math.floor(qty + 1e-9);
  const frac = qty - whole;
  const options = [0, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1];
  let best = 0;
  for (const option of options) {
    if (Math.abs(frac - option) < Math.abs(frac - best) - 1e-9) best = option;
  }
  return Math.max(0.25, whole + best);
}

export function roundKitchenQty(qty: number, unit: string, name = "", mode: RoundMode = "recipe"): number {
  if (!(qty > 0)) return 0;
  const u = unit.toLowerCase();
  const n = normalizeName(name);

  if (u === "g" || u === "ml") {
    const step = qty < 100 ? 5 : qty < 250 ? 10 : 25;
    const tidy = Math.max(5, nearest(qty, step));
    if (mode === "grocery") {
      const pack = packSizeG(name);
      // A small shortfall (under 5%) is not worth a second pack.
      if (pack) return ceilWhole(qty / pack - 0.05) * pack;
      return Math.max(25, Math.ceil(qty / 25 - 1e-6) * 25);
    }
    return tidy;
  }

  if (isPackUnit(u)) {
    if (mode === "grocery") return ceilWhole(qty - 0.02);
    return kitchenFraction(qty);
  }

  if (u === "tsp" || u === "tbsp") {
    const step = qty >= 4 ? 0.5 : 0.25;
    return Math.max(0.25, nearest(qty, step));
  }

  if (u === "cup") return kitchenFraction(qty);

  if (isCountUnit(u)) {
    if (mode === "grocery") {
      if (WHOLE_UNITS.has(u) || u === "stalk") return Math.max(1, Math.ceil(qty - 0.1));
      return ceilWhole(qty - 0.05);
    }
    if (WHOLE_UNITS.has(u) || WHOLE_ONLY.test(n)) return Math.max(1, Math.round(qty + 1e-9));
    if (qty < 0.375) return 0.25;
    return nearest(qty, 0.5);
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
  pouch: "pouches",
};

export function formatUnit(unit: string, qty: number): string {
  if (qty <= 1) return unit;
  if (PLURALS[unit]) return PLURALS[unit]!;
  if (/^(can|pouch) /.test(unit)) return unit.replace(/^(can|pouch)/, (m) => PLURALS[m]!);
  if (unit === "small head") return "small heads";
  return unit;
}

const FRACTIONS: [number, string][] = [
  [0.25, "1/4"],
  [1 / 3, "1/3"],
  [0.5, "1/2"],
  [2 / 3, "2/3"],
  [0.75, "3/4"],
];

export function formatQty(qty: number): string {
  const whole = Math.floor(qty + 1e-9);
  const frac = qty - whole;
  if (frac < 0.02) return String(whole);
  if (frac > 0.98) return String(whole + 1);
  const label = FRACTIONS.find(([value]) => Math.abs(frac - value) < 0.02)?.[1];
  if (label) return whole === 0 ? label : `${whole} ${label}`;
  return String(Math.round(qty * 100) / 100);
}

const UNCOUNTABLE = new Set([
  "garlic", "ginger", "spinach", "cilantro", "parsley", "mint", "rice", "pasta",
  "flour", "salt", "oil", "butter", "yogurt", "paneer", "tofu", "beef",
  "lamb", "mince", "keema", "okra", "corn", "cabbage", "lettuce", "broccoli",
  "cauliflower", "choy", "celery", "bread",
]);

export function pluralizeName(name: string, qty: number): string {
  if (qty <= 1) return name;
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? name;
  const lower = last.toLowerCase();
  if (UNCOUNTABLE.has(lower) || lower.endsWith("s")) return name;
  let plural = `${last}s`;
  if (lower === "leaf") plural = `${last.slice(0, -1)}ves`;
  else if (lower === "avocado") plural = `${last}s`;
  else if (/(ch|sh|x|z|o)$/i.test(last)) plural = `${last}es`;
  else if (/[^aeiou]y$/i.test(last)) plural = `${last.slice(0, -1)}ies`;
  parts[parts.length - 1] = plural;
  return parts.join(" ");
}

function singularName(name: string): string {
  return name.replace(/\b(egg|bun|tortilla|fillet)s$/, "$1");
}

/** Move awkward spoon and cup amounts to the measure a cook would reach for. */
function tidyMeasure(qty: number, unit: string): { qty: number; unit: string } {
  if (unit === "cup" && qty < 0.24) return { qty: qty * 16, unit: "tbsp" };
  if (unit === "tbsp" && qty < 0.75) return { qty: qty * 3, unit: "tsp" };
  if (unit === "tsp" && qty >= 3) return { qty: qty / 3, unit: "tbsp" };
  if (unit === "tbsp" && qty >= 4) return { qty: qty / 16, unit: "cup" };
  return { qty, unit };
}

function label(qty: number, unit: string, name: string): string {
  if (SIZE_UNITS.has(unit)) {
    const noun = qty > 1 ? pluralizeName(name, qty) : singularName(name);
    const size = unit === "whole" ? "" : `${unit} `;
    return `${formatQty(qty)} ${size}${noun}`;
  }
  const noun = isPackUnit(unit) ? name.replace(/^canned /, "") : name;
  return `${formatQty(qty)} ${formatUnit(unit, qty)} ${noun}`.replace(/\s+/g, " ").trim();
}

export function formatIngredient(qty: number, unit: string, name: string, mode: RoundMode = "recipe"): string {
  const measure = mode === "recipe" ? tidyMeasure(qty, unit) : { qty, unit };
  return label(roundKitchenQty(measure.qty, measure.unit, name, mode), measure.unit, name);
}

/**
 * Fill in amounts written into recipe steps. `{4 cup}` scales with servings;
 * `{2}` is a count, and a following plural noun is made singular for one.
 */
export function formatStep(step: string, factor = 1): string {
  return step
    .replace(/\{([\d.]+) (cup|tbsp|tsp)\}/g, (_, n: string, unit: string) => {
      const measure = tidyMeasure(Number(n) * factor, unit);
      const qty = roundKitchenQty(measure.qty, measure.unit);
      return `${formatQty(qty)} ${formatUnit(measure.unit, qty)}`;
    })
    .replace(/\{(\d+)\}((?: small)?) (patties|meatballs)/g, (_, n: string, adj: string, noun: string) => {
      const count = Math.max(1, Math.round(Number(n) * factor));
      const word = count === 1 ? (noun === "patties" ? "patty" : "meatball") : noun;
      return `${count}${adj} ${word}`;
    });
}

function count(n: number, one: string, many: string, name: string): string {
  return `${n} ${n === 1 ? one : many} ${name}`;
}

function inCups(item: GroceryItem): number | null {
  const per = TSP_PER[item.unit];
  return per ? (item.qty * per) / 48 : null;
}

export function formatGroceryItem(item: GroceryItem): string {
  const n = normalizeName(item.name);
  const cups = inCups(item);
  if (cups != null) {
    const herb = n.match(/^fresh (cilantro|parsley|mint|dill)$/)?.[1];
    if (herb) return count(ceilWhole(cups / 1.5), "bunch", "bunches", herb);
    if (n.includes("ginger")) return count(ceilWhole((cups * 16) / 3), "small piece", "small pieces", "ginger");
    if (n.includes("broth")) return count(ceilWhole(cups / 3.8 - 0.06), "carton (900 ml)", "cartons (900 ml)", item.name);
  }
  if (n === "garlic" && item.unit === "clove" && item.qty >= 8) {
    return count(ceilWhole(item.qty / 10), "head", "heads", "garlic");
  }
  if (n === "green onion" && item.unit === "stalk") return count(ceilWhole(item.qty / 6), "bunch", "bunches", "green onion");
  if (n === "celery" && item.unit === "stalk") return count(ceilWhole(item.qty / 8), "bunch", "bunches", "celery");
  if (n === "lettuce" && item.unit === "leaf") return count(ceilWhole(item.qty / 12), "head", "heads", "lettuce");
  if (n === "eggs" && item.unit === "large") return count(ceilWhole(item.qty / 12), "dozen", "dozen", "eggs");
  if (n === "bay leaf") return "bay leaves";
  if (cups != null && item.unit !== "cup") {
    const measure = tidyMeasure(item.qty, item.unit);
    return label(roundKitchenQty(measure.qty, measure.unit, item.name), measure.unit, item.name);
  }
  return formatIngredient(item.qty, item.unit, item.name, "grocery");
}

/** The unit an ingredient is totalled in when recipes measure it differently. */
function canonicalUnit(name: string, unit: string): string {
  const n = normalizeName(name);
  if (TSP_PER[unit] == null) return unit;
  if (CANONICAL_UNITS[n]) return CANONICAL_UNITS[n]!;
  return unit;
}

const CANONICAL_UNITS: Record<string, string> = {
  "canola oil": "tbsp",
  "olive oil": "tbsp",
  "fresh ginger": "tbsp",
  "fresh cilantro": "cup",
  "cornstarch": "tbsp",
  "low-sodium soy sauce": "tbsp",
  "mustard": "tbsp",
  "chili powder": "tsp",
};

/** Keys used by earlier versions of the library, mapped to today's keys. */
const LEGACY_KEYS: Record<string, string> = {
  "cumin|tsp": "ground cumin|tsp",
  "turmeric|tsp": "ground turmeric|tsp",
  "yellow onion|large": "yellow onion|medium",
  "yellow onion|small": "yellow onion|medium",
  "bell pepper|whole": "bell pepper|medium",
  "cabbage|cup": "shredded cabbage|cup",
  "lean ground lamb|g": "lean ground beef|g",
  "cracked wheat or barley|cup": "cracked wheat (dalia)|cup",
  "whole black urad|cup": "canned lentils|can (540 ml)",
  "kidney beans|cup": "kidney beans|can (540 ml)",
  "crushed tomatoes|cup": "crushed tomatoes|can (796 ml)",
  "brown rice|cup": "microwave brown rice|pouch (250 g)",
  "cooked rice|cup": "microwave jasmine rice|pouch (250 g)",
};

export function migrateGroceryKey(key: string): string {
  if (LEGACY_KEYS[key]) return LEGACY_KEYS[key]!;
  const split = key.indexOf("|");
  if (split < 0) return key;
  return groceryKey(key.slice(0, split), canonicalUnit(key.slice(0, split), key.slice(split + 1)));
}

export function aggregateGroceries(plan: DayPlan[], recipes: Record<string, Recipe> = {}): GroceryItem[] {
  const lookup = (id: string) => recipes[id] ?? recipeById(id);
  const map = new Map<string, GroceryItem>();

  for (const day of plan) {
    if (day.leftoverFrom) continue;
    const recipe = lookup(day.recipeId);
    if (!recipe) continue;
    const servings = cookServings(day);
    for (const ing of recipe.ingredients) {
      const unit = canonicalUnit(ing.name, ing.unit);
      const key = groceryKey(ing.name, unit);
      let add = scaleQty(ing.qty, recipe.servings, servings);
      if (unit !== ing.unit) add = (add * TSP_PER[ing.unit]!) / TSP_PER[unit]!;
      const existing = map.get(key);
      if (existing) {
        existing.qty += add;
        existing.staple = existing.staple || Boolean(ing.staple);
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
  }

  const order = new Map(AISLES.map((a, i) => [a.id, i]));
  return [...map.values()]
    .map((item) => ({ ...item, qty: roundKitchenQty(item.qty, item.unit, item.name, "grocery") }))
    .sort((a, b) => (order.get(a.aisle) ?? 0) - (order.get(b.aisle) ?? 0) || a.name.localeCompare(b.name));
}

export function groupByAisle(items: GroceryItem[]): Record<Aisle, GroceryItem[]> {
  const groups = Object.fromEntries(AISLES.map((a) => [a.id, [] as GroceryItem[]])) as Record<Aisle, GroceryItem[]>;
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
  let any = false;
  for (const aisle of AISLES) {
    const visible = groups[aisle.id].filter((item) => !pantryHave[item.key]);
    if (visible.length === 0) continue;
    any = true;
    lines.push(aisle.label.toUpperCase());
    for (const item of visible) lines.push(`- ${formatGroceryItem(item)}`);
    lines.push("");
  }
  if (!any) lines.push("Nothing left to buy.");
  return lines.join("\n").trim() + "\n";
}
