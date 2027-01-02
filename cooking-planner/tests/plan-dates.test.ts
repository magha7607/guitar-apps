import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "../src/lib/types";
import { buildPlan, datesForPlan, nextShopDate } from "../src/lib/plan";

describe("plan dates", () => {
  it("starts a week plan on today and skips past dates", () => {
    const dates = datesForPlan(
      { ...DEFAULT_PREFS, cookingDays: [0, 1, 2, 3, 4, 5, 6] },
      "2027-01-02",
      "2026-12-27",
    );
    expect(dates[0]).toBe("2027-01-02");
    expect(dates).toEqual([
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
    ]);
    expect(dates.every((d) => d >= "2027-01-02")).toBe(true);
  });

  it("builds meals only for today and the upcoming selected days", () => {
    const plan = buildPlan(
      { ...DEFAULT_PREFS, cookingDays: [0, 1, 2, 3, 4, 5, 6] },
      "2027-01-02",
      "2026-12-27",
    );
    expect(plan[0]?.date).toBe("2027-01-02");
    expect(plan.every((day) => day.date >= "2027-01-02")).toBe(true);
    expect(plan.some((day) => day.date === "2026-12-27")).toBe(false);
  });

  it("schedules shopping on the next matching day, including today", () => {
    expect(nextShopDate("2027-01-02", 0)).toBe("2027-01-03");
    expect(nextShopDate("2027-01-03", 0)).toBe("2027-01-03");
  });
});
