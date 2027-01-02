import { describe, expect, it } from "vitest";
import { NUTRITION, estimateNutrition, ingredientFacts } from "../src/data/nutrition";
import { RECIPES, recipeById } from "../src/data/recipes";
import { recipeViolations } from "../src/lib/diet";
import { aggregateGroceries, formatGroceryItem, formatIngredient, formatStep } from "../src/lib/grocery";
import { plateTips, prepAhead, vegetablesIn, weekSummary } from "../src/lib/health";
import { stepMinutes } from "../src/lib/timer";
import { AISLES, CUISINES } from "../src/lib/types";

describe("recipe audit", () => {
  it("has unique, link-safe ids and titles", () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    expect(new Set(RECIPES.map((r) => r.title)).size).toBe(RECIPES.length);
    for (const r of RECIPES) expect(r.id).toMatch(/^[a-z0-9-]+$/);
    expect(recipeById("constructor")).toBeUndefined();
  });

  it.each(RECIPES.map((r) => [r.id, r] as const))("%s is consistent", (_, r) => {
    expect(CUISINES.some((c) => c.id === r.cuisine)).toBe(true);
    expect(recipeViolations(r)).toEqual([]);
    expect(r.activeMin).toBeGreaterThan(0);
    expect(r.activeMin).toBeLessThanOrEqual(r.totalMin);
    expect(r.totalMin).toBeLessThanOrEqual(75);
    const timed = r.steps.filter((s) => !/meanwhile|while/i.test(s)).reduce((sum, s) => sum + (stepMinutes(s) ?? 0), 0);
    expect(timed).toBeLessThanOrEqual(r.totalMin);

    const keys = r.ingredients.map((i) => `${i.name}|${i.unit}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const i of r.ingredients) {
      expect(i.qty, i.name).toBeGreaterThan(0);
      expect(AISLES.some((a) => a.id === i.aisle)).toBe(true);
      expect(ingredientFacts(i), `${i.name}|${i.unit}`).toBeDefined();
      for (const n of [1, 2, 3, 8]) {
        const text = formatIngredient((i.qty * n) / r.servings, i.unit, i.name);
        expect(text).not.toMatch(/^0 |\d\.\d|NaN|undefined| whole (?!wheat)/);
      }
    }
    for (const step of r.steps) for (const f of [0.25, 1, 3]) expect(formatStep(step, f)).not.toMatch(/[{}]/);

    expect({ kcal: r.nutrition.kcal, proteinG: r.nutrition.proteinG }).toEqual(estimateNutrition(r));
    expect(r.nutrition.kcal).toBeGreaterThanOrEqual(300);
    expect(r.nutrition.kcal).toBeLessThanOrEqual(700);
    expect(r.nutrition.proteinG).toBeGreaterThanOrEqual(10);
  });

  it("has no unused nutrition rows", () => {
    const used = new Set(RECIPES.flatMap((r) => r.ingredients.map((i) => `${i.name}|${i.unit}`)));
    expect(Object.keys(NUTRITION).filter((k) => !used.has(k))).toEqual([]);
  });

  it("merges spoon and cup measures of one ingredient on the grocery list", () => {
    const items = aggregateGroceries(RECIPES.map((r) => ({ date: "2027-01-04", weekday: 1, recipeId: r.id, locked: false, cooked: false, servings: 2 })));
    const measured = items.filter((i) => ["tsp", "tbsp", "cup"].includes(i.unit)).map((i) => i.name);
    expect(new Set(measured).size).toBe(measured.length);
    for (const i of items) expect(formatGroceryItem(i)).not.toMatch(/\d\.\d|NaN/);
  });
});

describe("health helpers", () => {
  it("suggests a side only when the dish is light on vegetables", () => {
    const daal = recipeById("masoor-daal")!;
    expect(vegetablesIn(daal)).not.toContain("onion");
    expect(plateTips(daal)[0]).toMatch(/cucumber/i);
    for (const r of RECIPES) {
      if (vegetablesIn(r).length >= 2) expect(plateTips(r).join()).not.toMatch(/About 2 minutes/);
    }
  });

  it("reminds about thawing meat and fish only", () => {
    expect(prepAhead(recipeById("keema-matar")!)).toMatch(/fridge/);
    expect(prepAhead(recipeById("masoor-daal")!)).toBeNull();
  });

  it("summarises a week", () => {
    const day = { date: "2027-01-04", weekday: 1, locked: false, cooked: true, servings: 2 };
    const s = weekSummary([{ ...day, recipeId: "masoor-daal" }, { ...day, date: "2027-01-05", cooked: false, recipeId: "keema-matar" }]);
    expect(s).toMatchObject({ meals: 2, cooked: 1, meatless: 1 });
    expect(weekSummary([]).avgProtein).toBe(0);
  });
});
