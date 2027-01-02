import { describe, expect, it } from "vitest";
import { RECIPES, recipeById } from "../src/data/recipes";
import { SIDES } from "../src/data/sides";
import { anyRunning, nextTimer, parseSessions, scaleStep, settleTimers, startTimer, type CookSessions } from "../src/lib/cook";
import { aggregateGroceries, formatGroceryItem } from "../src/lib/grocery";
import { sideForDay, suggestSide } from "../src/lib/health";
import { buildPlan, swapMeal } from "../src/lib/plan";
import { mealTimes } from "../src/lib/schedule";
import { migrateStore } from "../src/lib/storage";
import { normalizeSearchTemplate } from "../src/lib/stores";
import { DEFAULT_PREFS, type DayPlan } from "../src/lib/types";
import { recipeMentionsDislike } from "../src/lib/variety";

const day = (recipeId: string, patch: Partial<DayPlan> = {}): DayPlan => ({ date: "2027-01-04", weekday: 1, recipeId, locked: false, cooked: false, servings: 2, ...patch });

describe("migrated plans", () => {
  it("keeps every meal of up to 45 minutes on time with the default hours", () => {
    for (const r of RECIPES) {
      const store = migrateStore({ prefs: DEFAULT_PREFS, plan: [day(r.id)] });
      const t = mealTimes(store.prefs!.workHomeTime, store.prefs!.dinnerTime, recipeById(store.plan[0]!.recipeId)!.totalMin);
      expect(t.late, r.id).toBe(r.totalMin > 45);
      if (!t.late) expect(t.eat).toBe("20:00");
    }
  });

  it("prefers a meal that uses the buffer over a late dinner", () => {
    const prefs = { ...DEFAULT_PREFS, workHomeTime: "19:38", offHomeTime: "19:38", proteins: ["beef" as const] };
    for (const d of buildPlan(prefs, "2027-01-03", "2027-01-03")) {
      expect(mealTimes("19:38", "20:00", recipeById(d.recipeId)!.totalMin).late).toBe(false);
    }
  });

  it("restores cooking days lost by an old one-day plan", () => {
    const old = { ...DEFAULT_PREFS, scope: "today" as const, cookingDays: [3] };
    expect(migrateStore({ lastPrefs: old }).lastPrefs.cookingDays).toEqual(DEFAULT_PREFS.cookingDays);
    expect(migrateStore({ lastPrefs: old, recentRecipeIds: [] }).lastPrefs.cookingDays).toEqual([3]);
    expect(migrateStore({ lastPrefs: { ...DEFAULT_PREFS, dinnerTime: "19:45:00" } }).lastPrefs.dinnerTime).toBe("19:45");
  });

  it("keeps older dislike and store link habits working", () => {
    const r = RECIPES.find((x) => x.ingredients.some((i) => i.name.includes("cauliflower")))!;
    expect(recipeMentionsDislike(r, ["flower"])).toBe(true);
    expect(normalizeSearchTemplate("//shop.ca/s?q={q}")).toBe("https://shop.ca/s?q={q}");
    expect(normalizeSearchTemplate("shop.ca:8080/s")).toBe("https://shop.ca:8080/s");
    expect(normalizeSearchTemplate("javascript:alert(1)")).toBeUndefined();
  });
});

describe("cook sessions", () => {
  const sessions: CookSessions = { rajma: { step: 1, timers: { 1: startTimer(60, 0), 2: startTimer(120, 0) }, servings: 4, date: "2027-01-04", updatedAt: 0 } };
  const steps = (id: string) => recipeById(id)?.steps.length;

  it("round-trips and expires", () => {
    expect(parseSessions(JSON.parse(JSON.stringify(sessions)), 1000, steps)).toEqual(sessions);
    expect(parseSessions(sessions, 7 * 3600_000, steps)).toEqual({});
    expect(parseSessions({ nope: sessions.rajma, rajma: { step: 99, timers: { 50: startTimer(1, 0), 0: "x" }, servings: 2, updatedAt: 0 } }, 0, steps))
      .toEqual({ rajma: { step: steps("rajma")! - 1, timers: {}, servings: 2, updatedAt: 0 } });
  });

  it("settles finished timers and picks the most urgent", () => {
    expect(settleTimers(sessions, 1000)).toBe(sessions);
    const later = settleTimers(sessions, 61_000);
    expect(later.rajma!.timers[1]).toEqual({ endsAt: null, left: 0 });
    expect(anyRunning(later)).toBe(true);
    expect(nextTimer(later, 61_000)!.left).toBe(0);
    expect(anyRunning(settleTimers(sessions, 200_000))).toBe(false);
    expect(nextTimer({}, 0)).toBeNull();
  });

  it("scales mixed fractions", () => {
    expect(scaleStep("Add 1 1/2 cups water.", 2)).toBe("Add 3 cups water.");
  });
});

describe("sides on the grocery list", () => {
  it("adds one portion per person eating, on leftover nights too", () => {
    const items = aggregateGroceries([day("keema-aloo", { batchCook: true, sideId: "carrots" }), day("keema-aloo", { date: "2027-01-05", leftoverFrom: "2027-01-04", sideId: "carrots" })]);
    expect(items.find((i) => i.name === "baby carrots")!.qty).toBe(400);
  });

  it("merges with ingredients already on the list", () => {
    const plan = RECIPES.map((r, i) => day(r.id, { sideId: SIDES[i % SIDES.length]!.id }));
    const items = aggregateGroceries(plan);
    expect(new Set(items.map((i) => i.name)).size).toBe(items.length);
    for (const side of SIDES) {
      for (const item of aggregateGroceries([day("rajma", { sideId: side.id })])) expect(formatGroceryItem(item)).not.toMatch(/NaN|undefined/);
    }
  });

  it("survives saving and replanning, and resets on a swap", () => {
    const d = day("keema-aloo", { sideId: "peas", locked: true, extraServings: 2 });
    expect(migrateStore({ plan: [d] }).plan[0]!.sideId).toBe("peas");
    expect(migrateStore({ plan: [{ ...d, sideId: "bogus" }] }).plan[0]!.sideId).toBeUndefined();
    expect(sideForDay(d, recipeById("keema-aloo")!, [])!.id).toBe("peas");
    const kept = buildPlan({ ...DEFAULT_PREFS, servings: 3 }, "2027-01-04", "2027-01-04", [d])[0]!;
    expect(kept).toMatchObject({ sideId: "peas", extraServings: 3 });
    expect(swapMeal([{ ...d, locked: false }], d.date, DEFAULT_PREFS)[0]!.sideId).toBeUndefined();
    expect(suggestSide(recipeById("keema-aloo")!, ["cucumber", "carrot", "tomato"])).toBeNull();
  });
});
