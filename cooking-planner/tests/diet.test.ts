import { describe, expect, it } from "vitest";
import { RECIPES } from "../src/data/recipes";
import { libraryDietReport, recipeIsDietSafe, recipeViolations, textViolations } from "../src/lib/diet";

describe("diet filter", () => {
  it("keeps at least 40 original recipes", () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(40);
  });

  it("flags chicken, fish, shrimp, and other seafood", () => {
    expect(textViolations("grilled chicken breast", true)).toEqual(expect.arrayContaining(["chicken"]));
    expect(textViolations("salmon fillet", true)).toEqual(expect.arrayContaining(["salmon"]));
    expect(textViolations("shrimp fried rice", true)).toEqual(expect.arrayContaining(["shrimp"]));
    expect(textViolations("fish sauce", true).length).toBeGreaterThan(0);
  });

  it("flags whole cuts of meat", () => {
    expect(textViolations("ribeye steak", true)).toEqual(expect.arrayContaining(["steak"]));
    expect(textViolations("lamb chops", true)).toEqual(expect.arrayContaining(["chops"]));
    expect(textViolations("pork bacon", true)).toEqual(expect.arrayContaining(["bacon"]));
  });

  it("does not treat chickpeas as chicken", () => {
    expect(textViolations("chickpeas", true)).toEqual([]);
  });

  it("asserts every library recipe is free of chicken, seafood, and whole cuts", () => {
    const report = libraryDietReport(RECIPES);
    expect(report).toEqual([]);
    for (const recipe of RECIPES) {
      expect(recipeIsDietSafe(recipe)).toBe(true);
      const blob = `${recipe.title} ${recipe.ingredients.map((i) => i.name).join(" ")} ${recipe.steps.join(" ")}`.toLowerCase();
      expect(blob).not.toMatch(/\bchicken\b/);
      expect(blob).not.toMatch(/\bfish\b/);
      expect(blob).not.toMatch(/\bshrimp\b/);
      expect(blob).not.toMatch(/\bseafood\b/);
      expect(recipeViolations(recipe)).toEqual([]);
    }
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
