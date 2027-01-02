import { describe, expect, it } from "vitest";
import { recipeById } from "../src/data/recipes";
import { aggregateGroceries, formatGroceryItem, formatIngredient, groceryKey, groceryListText, scaleQty } from "../src/lib/grocery";
import { FOOD_BASICS_SEARCH, LOBLAWS_SEARCH, storeSearchUrl } from "../src/lib/stores";
import type { DayPlan } from "../src/lib/types";

describe("grocery aggregation", () => {
  it("scales quantities to planned servings", () => {
    expect(scaleQty(1, 2, 4)).toBe(2);
    expect(scaleQty(300, 3, 2)).toBe(200);
  });

  it("merges the same ingredient across meals and skips leftover nights", () => {
    const daal = recipeById("masoor-daal")!;
    const palak = recipeById("aloo-palak")!;
    const plan: DayPlan[] = [
      { date: "2027-01-03", weekday: 0, recipeId: daal.id, locked: false, cooked: false, servings: 3 },
      { date: "2027-01-04", weekday: 1, recipeId: palak.id, locked: false, cooked: false, servings: 3 },
      { date: "2027-01-05", weekday: 2, recipeId: daal.id, locked: false, cooked: false, servings: 3, leftoverFrom: "2027-01-03" },
    ];
    const items = aggregateGroceries(plan);
    const onion = items.find((i) => i.key === groceryKey("yellow onion", "medium"));
    expect(onion?.qty).toBe(2);
    const lentils = items.filter((i) => i.name.includes("masoor"));
    expect(lentils).toHaveLength(1);
    expect(lentils[0]?.qty).toBe(1.25);
  });

  it("doubles ingredients on a batch-cook night", () => {
    const recipe = recipeById("keema-matar")!;
    const plan: DayPlan[] = [
      { date: "2027-01-03", weekday: 0, recipeId: recipe.id, locked: false, cooked: false, servings: 3, batchCook: true },
    ];
    const items = aggregateGroceries(plan);
    const beef = items.find((i) => i.name === "lean ground beef");
    expect(beef?.qty).toBe(900);
  });

  it("omits pantry staples the cook already has from the share text", () => {
    const recipe = recipeById("egg-bhurji")!;
    const items = aggregateGroceries([
      { date: "2027-01-04", weekday: 1, recipeId: recipe.id, locked: false, cooked: false, servings: 2 },
    ]);
    const salt = items.find((i) => i.name === "salt")!;
    const text = groceryListText(items, { pantryHave: { [salt.key]: true }, storeName: "Loblaws" });
    expect(text).toContain("Grocery list — Loblaws");
    expect(text).not.toMatch(/salt/i);
    expect(text).toMatch(/eggs/i);
  });

  it("rounds gram quantities to shop-friendly amounts", () => {
    const items = aggregateGroceries([
      { date: "2027-01-04", weekday: 1, recipeId: "palak-paneer", locked: false, cooked: false, servings: 2 },
    ]);
    const paneer = items.find((i) => i.name === "paneer");
    expect(paneer?.qty).toBe(300);
  });

  it("rounds scaled recipe amounts to kitchen-friendly units", () => {
    expect(formatIngredient(5 / 8, "medium", "yellow onion")).toBe("1/2 medium yellow onion");
    expect(formatIngredient(2.75, "clove", "garlic")).toBe("3 cloves garlic");
    expect(formatIngredient(1.25, "medium", "tomato")).toBe("1 1/2 medium tomatoes");
    expect(formatIngredient(5 / 8, "whole", "lemon")).toBe("1/2 whole lemon");
    expect(formatIngredient(3 / 8, "cup", "fresh cilantro")).toBe("1/2 cup fresh cilantro");
    expect(formatIngredient(3.5, "tbsp", "fresh ginger")).toBe("3 1/2 tbsp fresh ginger");
    expect(formatIngredient(167, "g", "baby spinach")).toBe("175 g baby spinach");
  });

  it("uses store-friendly grocery labels for herbs and ginger", () => {
    expect(formatGroceryItem({
      key: "fresh cilantro|cup",
      name: "fresh cilantro",
      qty: 0.5,
      unit: "cup",
      aisle: "produce",
      staple: false,
      search: "cilantro",
    })).toBe("1 bunch cilantro");
    expect(formatGroceryItem({
      key: "fresh ginger|tbsp",
      name: "fresh ginger",
      qty: 3.5,
      unit: "tbsp",
      aisle: "produce",
      staple: false,
      search: "ginger",
    })).toBe("2 small pieces ginger");
  });

  it("builds Loblaws and Food Basics search URLs", () => {
    expect(LOBLAWS_SEARCH).toBe("https://www.loblaws.ca/en/search?search-bar=");
    expect(FOOD_BASICS_SEARCH).toBe("https://www.foodbasics.ca/search?filter=");
    expect(storeSearchUrl("loblaws", "red lentils")).toBe("https://www.loblaws.ca/en/search?search-bar=red%20lentils");
    expect(storeSearchUrl("foodbasics", "paneer")).toBe("https://www.foodbasics.ca/search?filter=paneer");
  });
});
