import { describe, expect, it } from "vitest";
import { recipeById } from "../src/data/recipes";
import { buildPlan, hasQuickerMeal, rememberRecent, swapMeal, upcomingMeal } from "../src/lib/plan";
import { proteinGroup } from "../src/lib/protein";
import { mealTimes } from "../src/lib/schedule";
import { addDays } from "../src/lib/time";
import { DEFAULT_PREFS, PROTEIN_GROUPS, type DayPlan, type Preferences } from "../src/lib/types";
import { recipeMentionsDislike } from "../src/lib/variety";

const SUNDAY = "2027-01-03";
const tight: Preferences = { ...DEFAULT_PREFS, workHomeTime: "19:30" };
const rec = (d: DayPlan) => recipeById(d.recipeId)!;

function expectConsistent(plan: DayPlan[]) {
  for (const d of plan) {
    const children = plan.filter((c) => c.leftoverFrom === d.date);
    expect(Boolean(d.batchCook)).toBe(children.length > 0);
    if (d.batchCook) expect(rec(d).batchFriendly).toBe(true);
    for (const c of children) expect(c.recipeId).toBe(d.recipeId);
  }
}

describe("planner", () => {
  it("uses every selected protein in a default week", () => {
    for (let i = 0; i < 7; i++) {
      const plan = buildPlan(DEFAULT_PREFS, addDays(SUNDAY, i), SUNDAY);
      expect(new Set(plan.map((d) => proteinGroup(rec(d).protein)))).toEqual(new Set(DEFAULT_PREFS.proteins));
      expect(plan.filter((d) => proteinGroup(rec(d).protein) === "beef").length).toBeLessThanOrEqual(3);
    }
  });

  it("changes the plan when recent meals are known", () => {
    const first = buildPlan(DEFAULT_PREFS, SUNDAY, SUNDAY);
    const second = buildPlan(DEFAULT_PREFS, SUNDAY, SUNDAY, [], rememberRecent([], first));
    const overlap = second.filter((d) => first.some((f) => f.recipeId === d.recipeId));
    expect(overlap.length).toBeLessThanOrEqual(1);
  });

  it("never relaxes dislikes, even with no time to cook", () => {
    const prefs = { ...DEFAULT_PREFS, workHomeTime: "19:55", offHomeTime: "19:55", dislikes: ["onions", "eggs"] };
    const plan = buildPlan(prefs, SUNDAY, SUNDAY);
    expect(plan.length).toBeGreaterThan(0);
    for (const d of plan) {
      expect(recipeMentionsDislike(rec(d), prefs.dislikes)).toBe(false);
      expect(rec(d).totalMin).toBeLessThanOrEqual(25);
    }
  });

  it("returns an empty plan when nothing is allowed", () => {
    expect(buildPlan({ ...DEFAULT_PREFS, proteins: ["tofu"], dislikes: ["tofu"] }, SUNDAY, SUNDAY)).toEqual([]);
  });

  it("matches plural and alternate dislike names", () => {
    expect(recipeMentionsDislike(recipeById("spinach-mushroom-pasta")!, ["Mushrooms"])).toBe(true);
    expect(recipeMentionsDislike(recipeById("spinach-mushroom-pasta")!, ["constructor"])).toBe(false);
    expect(recipeMentionsDislike(recipeById("baingan-bharta")!, ["aubergine"])).toBe(true);
    expect(recipeMentionsDislike(recipeById("baingan-bharta")!, ["egg"])).toBe(false);
    expect(recipeMentionsDislike(recipeById("chana-masala")!, ["tomatoes"])).toBe(true);
    expect(recipeMentionsDislike(recipeById("chana-masala")!, ["(a+"])).toBe(false);
  });

  it("fills a week from a single protein without repeats when it can", () => {
    for (const g of PROTEIN_GROUPS) {
      const plan = buildPlan({ ...DEFAULT_PREFS, proteins: [g.id] }, SUNDAY, SUNDAY);
      expect(plan).toHaveLength(7);
      expect(new Set(plan.map((d) => d.recipeId)).size).toBe(7);
    }
  });

  it("does not schedule an overnight-soak recipe for today", () => {
    const prefs: Preferences = { ...DEFAULT_PREFS, scope: "today", cuisines: ["indian"], proteins: ["vegetarian"], dislikes: ["chickpeas", "egg", "biryani"] };
    expect(buildPlan(prefs, SUNDAY, SUNDAY).map((d) => d.recipeId)).not.toContain("dal-makhani");
  });

  it("keeps batches and leftovers paired through locks and replans", () => {
    const plan = buildPlan(tight, SUNDAY, SUNDAY);
    expect(plan[0]!.batchCook).toBe(true);
    expectConsistent(plan);
    for (const idx of [0, 1, 2]) {
      const locked = plan.map((d, i) => (i === idx ? { ...d, locked: true } : d));
      const next = buildPlan(tight, SUNDAY, SUNDAY, locked, rememberRecent([], plan));
      expect(next[idx]!.recipeId).toBe(plan[idx]!.recipeId);
      expectConsistent(next);
    }
  });

  it("keeps leftovers paired when a batch night is swapped", () => {
    let plan = buildPlan(tight, SUNDAY, SUNDAY);
    for (let i = 0; i < 6; i++) {
      plan = swapMeal(plan, SUNDAY, tight);
      expect(plan[0]!.batchCook).toBe(true);
      expectConsistent(plan);
    }
    const swapped = swapMeal(plan, SUNDAY, tight, "seafood");
    expect(proteinGroup(rec(swapped[0]!).protein)).toBe("seafood");
    expect(swapped[1]!.leftoverFrom).toBeUndefined();
    expectConsistent(swapped);
  });

  it("walks through several options on repeated swaps", () => {
    let plan = buildPlan(DEFAULT_PREFS, SUNDAY, SUNDAY);
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(plan[0]!.recipeId);
      plan = swapMeal(plan, SUNDAY, DEFAULT_PREFS, undefined, { avoid: seen, today: SUNDAY });
      expect(seen).not.toContain(plan[0]!.recipeId);
    }
  });

  it("finds a quicker meal", () => {
    const plan = buildPlan(DEFAULT_PREFS, SUNDAY, SUNDAY);
    expect(hasQuickerMeal(plan, SUNDAY, DEFAULT_PREFS)).toBe(true);
    const next = swapMeal(plan, SUNDAY, DEFAULT_PREFS, undefined, { quicker: true });
    expect(rec(next[0]!).totalMin).toBeLessThan(rec(plan[0]!).totalMin);
  });

  it("shows the next meal and never a past one", () => {
    const plan = buildPlan({ ...DEFAULT_PREFS, cookingDays: [1, 3] }, SUNDAY, SUNDAY);
    expect(upcomingMeal(plan, SUNDAY)?.date).toBe("2027-01-04");
    expect(upcomingMeal(plan, "2027-01-05")?.date).toBe("2027-01-06");
    expect(upcomingMeal(plan, "2027-01-10")).toBeUndefined();
  });

  it("moves dinner later when a meal cannot fit", () => {
    expect(mealTimes("19:15", "20:00", 30)).toMatchObject({ start: "19:30", eat: "20:00", late: false });
    expect(mealTimes("19:40", "20:00", 25)).toMatchObject({ start: "19:40", eat: "20:05", late: true });
  });

  it("keeps dinner on time by using the settling-in buffer", () => {
    expect(mealTimes("19:15", "20:00", 40)).toMatchObject({ start: "19:20", eat: "20:00", spare: 5, late: false });
    expect(mealTimes("19:15", "20:00", 45)).toMatchObject({ start: "19:15", eat: "20:00", spare: 0, late: false });
  });
});
