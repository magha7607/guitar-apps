import { describe, expect, it } from "vitest";
import { RECIPES, recipeById } from "../src/data/recipes";
import { stepMinutes } from "../src/lib/cook";
import { recipeViolations } from "../src/lib/diet";
import { formatIngredient, groceryKey } from "../src/lib/grocery";
import { proteinGroup } from "../src/lib/protein";
import { PROTEIN_GROUPS, type Recipe } from "../src/lib/types";

const withIngredients = (base: Recipe, names: string[], patch: Partial<Recipe> = {}): Recipe => ({
  ...base,
  ...patch,
  ingredients: names.map((name) => ({ name, qty: 1, unit: "g", aisle: "pantry" })),
});

describe("recipe quality", () => {
  it("has unique ids and ignores unknown lookups", () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    expect(recipeById("constructor")).toBeUndefined();
  });

  it("gives every recipe a realistic time", () => {
    for (const r of RECIPES) {
      expect(r.activeMin, r.id).toBeLessThanOrEqual(r.totalMin);
      const longest = Math.max(0, ...r.steps.map((s) => stepMinutes(s) ?? 0));
      expect(longest, r.id).toBeLessThan(r.totalMin);
      const names = r.ingredients.map((i) => i.name);
      if (names.some((n) => n === "basmati rice" || n === "jasmine rice")) expect(r.totalMin, r.id).toBeGreaterThanOrEqual(25);
      if (names.includes("brown lentils")) expect(r.totalMin, r.id).toBeGreaterThanOrEqual(35);
    }
  });

  it("keeps nutrition in a sensible dinner range", () => {
    for (const r of RECIPES) {
      expect(r.nutrition.kcal, r.id).toBeGreaterThanOrEqual(450);
      expect(r.nutrition.kcal, r.id).toBeLessThanOrEqual(650);
      expect(r.nutrition.proteinG, r.id).toBeGreaterThanOrEqual(22);
      expect(r.nutrition.proteinG, r.id).toBeLessThanOrEqual(55);
    }
  });

  it("states safe cooking temperatures for chicken and burgers", () => {
    for (const r of RECIPES) {
      if (r.protein === "chicken") expect(r.steps.join(" "), r.id).toContain("74°C");
      if (r.protein === "burger") expect(r.steps.join(" "), r.id).toContain("71°C");
    }
  });

  it("keeps fixed amounts out of steps so scaling works", () => {
    for (const r of RECIPES) {
      for (const step of r.steps) {
        expect(step, r.id).not.toMatch(/Serve [^.]*\. Serve/);
        expect(step, r.id).not.toMatch(/\d+ (patties|eggs|small meatballs)|\d\.\d+ (cup|tsp)/);
      }
    }
  });

  it("describes each ingredient consistently across recipes", () => {
    const seen = new Map<string, string>();
    for (const r of RECIPES) {
      const keys = r.ingredients.map((i) => groceryKey(i.name, i.unit));
      expect(new Set(keys).size, r.id).toBe(keys.length);
      for (const i of r.ingredients) {
        expect(i.qty).toBeGreaterThan(0);
        const shape = `${i.aisle}|${Boolean(i.staple)}`;
        expect(seen.get(i.name) ?? shape, i.name).toBe(shape);
        seen.set(i.name, shape);
        expect(formatIngredient(i.qty * 2, i.unit, i.name)).not.toMatch(/cauliflowers/);
        expect(formatIngredient(i.qty, i.unit, i.name)).not.toMatch(/\d\.\d|avocadoes|leafs|^1 large eggs/);
      }
    }
  });

  it("has quick options for every protein", () => {
    for (const g of PROTEIN_GROUPS) {
      expect(RECIPES.filter((r) => proteinGroup(r.protein) === g.id && r.totalMin <= 35).length, g.id).toBeGreaterThanOrEqual(6);
    }
  });
});

describe("protein tags", () => {
  const beef = recipeById("keema-matar")!;
  const veg = recipeById("chana-masala")!;
  const chicken = recipeById("chicken-karahi")!;

  it("accepts only beef mince or burgers under Beef", () => {
    expect(recipeViolations(withIngredients(beef, ["lean ground lamb"]))).not.toEqual([]);
    expect(recipeViolations(withIngredients(beef, ["ground pork"]))).not.toEqual([]);
    expect(recipeViolations(withIngredients(beef, ["burger buns"]))).toContain("missing-mince-or-burger");
    expect(recipeViolations(withIngredients(beef, ["lean ground beef"]))).toEqual([]);
  });

  it("requires the tagged ingredient", () => {
    expect(recipeViolations(withIngredients(veg, ["tofu", "chickpeas"]))).toContain("tofu-tagged-as-vegetarian");
    expect(recipeViolations(withIngredients(veg, ["green beans"]))).toContain("missing-beans");
    expect(recipeViolations(withIngredients(veg, ["eggplant"], { protein: "eggs" }))).toContain("missing-eggs");
    expect(recipeViolations(withIngredients(chicken, ["chicken broth"]))).toContain("missing-chicken");
    expect(recipeViolations(withIngredients(chicken, ["chicken breast", "turkey"]))).toContain("turkey");
  });
});
