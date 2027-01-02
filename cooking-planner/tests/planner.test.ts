import { describe, expect, it } from "vitest";
import { recipeById } from "../src/data/recipes";
import { cookServings, formatStep } from "../src/lib/grocery";
import { buildPlan, focusDay, matchingRecipeCount, parseDislikes, placeMeal, repairLeftovers, replan, setCooked, swapMeal } from "../src/lib/plan";
import { proteinGroup } from "../src/lib/protein";
import { mealTiming } from "../src/lib/schedule";
import { daysBetween, isValidISODate, isValidTime } from "../src/lib/time";
import { formatTimer, secondsLeft, startTimer, stepMinutes, toggleTimer } from "../src/lib/timer";
import { DEFAULT_PREFS, type DayPlan } from "../src/lib/types";
import { recipeMentionsDislike } from "../src/lib/variety";

const MON = "2027-01-04";
const day = (date: string, recipeId: string, extra: Partial<DayPlan> = {}): DayPlan => ({ date, weekday: 1, recipeId, locked: false, cooked: false, servings: 2, ...extra });
const group = (d: DayPlan) => proteinGroup(recipeById(d.recipeId)!.protein);

describe("planner", () => {
  it("never breaks diet rules, even with no time to cook", () => {
    const prefs = { ...DEFAULT_PREFS, proteins: ["tofu" as const], dislikes: ["tomato"], workHomeTime: "19:55", offHomeTime: "19:55" };
    const plan = buildPlan(prefs, MON, MON);
    expect(plan).toHaveLength(7);
    for (const d of plan) {
      expect(group(d)).toBe("tofu");
      expect(recipeMentionsDislike(recipeById(d.recipeId)!, ["tomato"])).toBe(false);
    }
  });

  it("returns nothing when no recipe matches", () => {
    const prefs = { ...DEFAULT_PREFS, proteins: ["tofu" as const], dislikes: ["tofu"] };
    expect(matchingRecipeCount(prefs)).toBe(0);
    expect(buildPlan(prefs, MON, MON)).toEqual([]);
  });

  it("keeps beef to about two nights in a mixed week", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      expect(buildPlan(DEFAULT_PREFS, MON, MON, [], { seed }).filter((d) => group(d) === "beef").length).toBeLessThanOrEqual(2);
    }
  });

  it("matches dislikes as whole words", () => {
    const eggplant = recipeById("baingan-bharta")!;
    expect(recipeMentionsDislike(eggplant, ["egg"])).toBe(false);
    expect(recipeMentionsDislike(eggplant, ["eggplants"])).toBe(true);
    expect(recipeMentionsDislike(recipeById("chana-masala")!, ["peas"])).toBe(false);
    expect(recipeMentionsDislike(eggplant, ["(.*"])).toBe(false);
    expect(parseDislikes(" egg, ,okra,egg ")).toEqual(["egg", "okra"]);
  });

  it("keeps locked meals and changes the rest on replan", () => {
    const plan = buildPlan(DEFAULT_PREFS, MON, MON).map((d, i) => (i === 2 ? { ...d, locked: true } : d));
    const next = replan(plan, DEFAULT_PREFS, MON, [], "again");
    expect(next[2]).toMatchObject({ recipeId: plan[2]!.recipeId, locked: true });
    const same = next.filter((d, i) => i !== 2 && d.recipeId === plan[i]!.recipeId);
    expect(same.length).toBeLessThan(2);
  });

  it("replaces only today for a one-day plan", () => {
    const plan = buildPlan(DEFAULT_PREFS, MON, MON);
    const next = replan(plan, { ...DEFAULT_PREFS, scope: "today" }, MON);
    expect(next).toHaveLength(7);
    expect(next[0]!.recipeId).not.toBe(plan[0]!.recipeId);
    expect(next.slice(1).map((d) => d.recipeId)).toEqual(plan.slice(1).map((d) => d.recipeId));
  });

  it("offers a quicker meal and cycles through swaps", () => {
    const plan = [day(MON, "daal-mash")];
    const quick = swapMeal(plan, MON, DEFAULT_PREFS, undefined, { quicker: true });
    expect(recipeById(quick[0]!.recipeId)!.totalMin).toBeLessThan(recipeById("daal-mash")!.totalMin);
    const seen: string[] = [];
    let cur = plan;
    for (let i = 0; i < 6; i++) {
      seen.push(cur[0]!.recipeId);
      cur = swapMeal(cur, MON, DEFAULT_PREFS, undefined, { seen });
      expect(seen).not.toContain(cur[0]!.recipeId);
    }
  });

  it("unlinks leftovers when their source is replaced", () => {
    const plan = [day(MON, "masoor-daal", { batchCook: true }), day("2027-01-05", "masoor-daal", { leftoverFrom: MON })];
    const next = placeMeal(plan, MON, "rajma", 4);
    expect(next[0]).toMatchObject({ recipeId: "rajma", locked: true, servings: 2 });
    expect(next[1]!.leftoverFrom).toBeUndefined();
    expect(repairLeftovers([plan[0]!])[0]!.batchCook).toBe(false);
    expect(placeMeal(plan, "2027-01-03", "rajma", 3)[0]!.date).toBe("2027-01-03");
  });

  it("focuses on today or the next meal, never the past", () => {
    const plan = [day("2027-01-03", "rajma"), day("2027-01-06", "rajma")];
    expect(focusDay(plan, MON)?.date).toBe("2027-01-06");
    expect(focusDay(plan, "2027-01-07")).toBeUndefined();
  });

  it("records cooked history and counts an extra lunch", () => {
    const plan = [day(MON, "rajma", { extraLunch: true })];
    expect(cookServings(plan[0]!)).toBe(3);
    const done = setCooked(plan, [], MON, true);
    expect(done.history).toEqual([{ recipeId: "rajma", date: MON }]);
    expect(setCooked(done.plan, done.history, MON, false).history).toEqual([]);
  });

  it("scales amounts inside steps", () => {
    expect(formatStep("Add {4 cup} water", 0.5)).toBe("Add 2 cups water");
    expect(formatStep("Shape {2} patties", 0.5)).toBe("Shape 1 patty");
  });
});

describe("timing", () => {
  it("pushes dinner later when a meal cannot fit", () => {
    expect(mealTiming({ weekday: 1 }, 30, DEFAULT_PREFS)).toMatchObject({ start: "19:30", eat: "20:00", fits: true });
    expect(mealTiming({ weekday: 1 }, 45, DEFAULT_PREFS)).toMatchObject({ start: "19:25", eat: "20:10", fits: false, lateMin: 10 });
    expect(mealTiming({ weekday: 1, leftoverFrom: MON }, 45, DEFAULT_PREFS)).toMatchObject({ start: "19:50", eat: "20:00" });
  });

  it("validates dates and times", () => {
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("")).toBe(false);
    expect(isValidISODate("2027-02-30")).toBe(false);
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(2);
  });

  it("runs timers on the wall clock", () => {
    expect(stepMinutes("Simmer 8–10 minutes")).toBe(8);
    expect(stepMinutes("Stir")).toBeNull();
    const t = startTimer(0, 2, 1000);
    expect(secondsLeft(t, 61_000)).toBe(60);
    const paused = toggleTimer(t, 61_000);
    expect(secondsLeft(paused, 999_000)).toBe(60);
    expect(secondsLeft(toggleTimer(paused, 100_000), 200_000)).toBe(0);
    expect(formatTimer(65)).toBe("1:05");
  });
});
