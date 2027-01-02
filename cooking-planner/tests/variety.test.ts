import { describe, expect, it } from "vitest";
import { RECIPES, recipeById } from "../src/data/recipes";
import { proteinGroup } from "../src/lib/protein";
import { DEFAULT_PREFS } from "../src/lib/types";
import { buildPlan } from "../src/lib/plan";
import {
  cuisineRotationBreaks,
  pickVariedRecipe,
  proteinRotationBreaks,
  weekHasRepeats,
} from "../src/lib/variety";

describe("variety rule", () => {
  it("never repeats a cooked dish in the same week", () => {
    const plan = buildPlan(
      { ...DEFAULT_PREFS, cuisines: [], cookingDays: [0, 1, 2, 3, 4, 5, 6], workHomeTime: "18:00", offHomeTime: "18:00" },
      "2027-01-04",
      "2027-01-03",
    );
    const cookedIds = plan.filter((d) => !d.leftoverFrom).map((d) => d.recipeId);
    expect(weekHasRepeats(cookedIds)).toBe(false);
    expect(new Set(cookedIds).size).toBe(cookedIds.length);
  });

  it("rotates cuisine and protein when alternatives exist", () => {
    const used = new Set<string>();
    const picked = [];
    let lastCuisine;
    let lastProtein;
    for (let i = 0; i < 6; i++) {
      const recipe = pickVariedRecipe(RECIPES, {
        usedIds: used,
        lastCuisine,
        lastProtein,
        lastProteinGroup: lastProtein ? proteinGroup(lastProtein) : undefined,
        preferredCuisines: [],
      });
      expect(recipe).not.toBeNull();
      picked.push(recipe!);
      used.add(recipe!.id);
      lastCuisine = recipe!.cuisine;
      lastProtein = recipe!.protein;
    }
    expect(weekHasRepeats(picked.map((r) => r.id))).toBe(false);
    expect(cuisineRotationBreaks(picked.map((r) => r.cuisine))).toBe(0);
    expect(proteinRotationBreaks(picked.map((r) => proteinGroup(r.protein)))).toBe(0);
  });

  it("keeps leftover nights tied to an earlier batch instead of inventing a second cook", () => {
    const plan = buildPlan(
      {
        ...DEFAULT_PREFS,
        cuisines: [],
        cookingDays: [0, 1, 2, 3, 4],
        workDays: [1, 2, 3, 4],
        workHomeTime: "19:30",
        offHomeTime: "17:30",
        dinnerTime: "20:00",
      },
      "2027-01-03",
      "2027-01-03",
    );
    const leftovers = plan.filter((d) => d.leftoverFrom);
    expect(leftovers.length).toBeGreaterThan(0);
    for (const day of leftovers) {
      const source = plan.find((d) => d.date === day.leftoverFrom);
      expect(source).toBeTruthy();
      expect(day.recipeId).toBe(source!.recipeId);
      expect(recipeById(day.recipeId)?.batchFriendly).toBe(true);
    }
  });
});
