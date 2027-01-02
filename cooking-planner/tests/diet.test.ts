import { describe, expect, it } from "vitest";
import { RECIPES } from "../src/data/recipes";
import { libraryDietReport, recipeViolations, textViolations } from "../src/lib/diet";
import { proteinGroup } from "../src/lib/protein";
import { DEFAULT_PREFS, RECIPE_PROTEINS } from "../src/lib/types";
import { buildPlan, swapMeal } from "../src/lib/plan";
import { aggregateGroceries } from "../src/lib/grocery";

describe("protein library and planner", () => {
  it("keeps at least 40 original recipes", () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(40);
  });

  it("flags chicken, fish, shrimp, and other seafood in free text", () => {
    expect(textViolations("grilled chicken breast", true)).toEqual(expect.arrayContaining(["chicken"]));
    expect(textViolations("salmon fillet", true)).toEqual(expect.arrayContaining(["salmon"]));
    expect(textViolations("shrimp fried rice", true)).toEqual(expect.arrayContaining(["shrimp"]));
    expect(textViolations("fish sauce", true).length).toBeGreaterThan(0);
  });

  it("does not treat chickpeas as chicken", () => {
    expect(textViolations("chickpeas", true)).toEqual([]);
  });

  it("tags every recipe with a valid protein and matching ingredients", () => {
    for (const recipe of RECIPES) {
      expect(RECIPE_PROTEINS).toContain(recipe.protein);
      expect(recipeViolations(recipe)).toEqual([]);
    }
    expect(libraryDietReport(RECIPES)).toEqual([]);
  });

  it("includes at least 10 chicken, 8 seafood, and 8 tofu recipes", () => {
    expect(RECIPES.filter((r) => r.protein === "chicken").length).toBeGreaterThanOrEqual(10);
    expect(RECIPES.filter((r) => r.protein === "seafood").length).toBeGreaterThanOrEqual(8);
    expect(RECIPES.filter((r) => r.protein === "tofu").length).toBeGreaterThanOrEqual(8);
    const titles = RECIPES.map((r) => r.title.toLowerCase()).join(" ");
    expect(titles).toMatch(/chicken karahi/);
    expect(titles).toMatch(/chicken tikka/);
    expect(titles).toMatch(/salmon/);
    expect(titles).toMatch(/shrimp/);
    expect(titles).toMatch(/fish curry/);
    expect(titles).toMatch(/tuna/);
  });

  it("keeps vegetarian recipes free of meat and fish, and beef as mince or burgers", () => {
    for (const recipe of RECIPES) {
      const group = proteinGroup(recipe.protein);
      const blob = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
      if (group === "vegetarian" || group === "tofu") {
        expect(blob).not.toMatch(/\bchicken\b/);
        expect(blob).not.toMatch(/\bsalmon\b|\bshrimp\b|\bfish\b|\btuna\b/);
        expect(blob).not.toMatch(/\bbeef\b|\blamb\b/);
      }
      if (group === "beef") {
        expect(["mince", "burger"]).toContain(recipe.protein);
      }
    }
  });

  it("defaults to vegetarian, tofu, and beef, with chicken and seafood off", () => {
    expect(DEFAULT_PREFS.proteins).toEqual(["vegetarian", "tofu", "beef"]);
    expect(DEFAULT_PREFS.proteins).not.toContain("chicken");
    expect(DEFAULT_PREFS.proteins).not.toContain("seafood");
  });

  it("never plans a protein that was not selected", () => {
    const prefs = {
      ...DEFAULT_PREFS,
      cuisines: [],
      proteins: ["vegetarian", "tofu"] as const,
      cookingDays: [0, 1, 2, 3, 4, 5, 6],
      workHomeTime: "18:00",
      offHomeTime: "18:00",
    };
    const plan = buildPlan({ ...prefs, proteins: [...prefs.proteins] }, "2027-01-04", "2027-01-03");
    for (const day of plan) {
      const recipe = RECIPES.find((r) => r.id === day.recipeId);
      expect(recipe).toBeTruthy();
      expect(["vegetarian", "tofu"]).toContain(proteinGroup(recipe!.protein));
    }
  });

  it("keeps chicken and seafood out of a default week and its grocery list", () => {
    const plan = buildPlan(
      { ...DEFAULT_PREFS, cuisines: [], cookingDays: [0, 1, 2, 3, 4, 5, 6], workHomeTime: "18:00", offHomeTime: "18:00" },
      "2027-01-04",
      "2027-01-03",
    );
    const groups = plan.map((day) => proteinGroup(RECIPES.find((r) => r.id === day.recipeId)!.protein));
    expect(groups.every((group) => group !== "chicken" && group !== "seafood")).toBe(true);
    const groceries = aggregateGroceries(plan).map((item) => item.name.toLowerCase()).join(" ");
    expect(groceries).not.toMatch(/\bchicken\b|\bsalmon\b|\bshrimp\b|\bcod\b|\btuna\b/);
  });

  it("can swap one meal to chicken even when chicken is off for the week", () => {
    const prefs = { ...DEFAULT_PREFS, cuisines: [], workHomeTime: "18:00", offHomeTime: "18:00" };
    const plan = buildPlan(prefs, "2027-01-04", "2027-01-03");
    const swapped = swapMeal(plan, plan[0]!.date, prefs, "chicken");
    const recipe = RECIPES.find((r) => r.id === swapped[0]!.recipeId);
    expect(proteinGroup(recipe!.protein)).toBe("chicken");
  });

  it("includes plenty of Pakistani and Desi home cooking", () => {
    const desi = RECIPES.filter((r) => r.cuisine === "pakistani" || r.cuisine === "indian");
    expect(desi.length).toBeGreaterThanOrEqual(16);
    const titles = desi.map((r) => r.title.toLowerCase()).join(" ");
    expect(titles).toMatch(/daal|dal/);
    expect(titles).toMatch(/aloo/);
    expect(titles).toMatch(/chana/);
    expect(titles).toMatch(/keema/);
  });
});
