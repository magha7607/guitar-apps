import { describe, expect, it } from "vitest";
import {
  SETTLE_MINUTES,
  cookWindowMinutes,
  explainTimeFit,
  homeTimeForDay,
  recipeFitsWindow,
  startCookBy,
} from "../src/lib/schedule";

describe("time-fit scheduling", () => {
  it("gives 35 minutes when home at 7:15 and dinner is 8:00 with a 10-minute settle", () => {
    expect(SETTLE_MINUTES).toBe(10);
    expect(cookWindowMinutes("19:15", "20:00")).toBe(35);
  });

  it("fits a 30-minute meal and rejects a 40-minute meal in that window", () => {
    expect(recipeFitsWindow(30, "19:15", "20:00")).toBe(true);
    expect(recipeFitsWindow(35, "19:15", "20:00")).toBe(true);
    expect(recipeFitsWindow(40, "19:15", "20:00")).toBe(false);
  });

  it("asks to start a 30-minute meal by 7:30 to eat at 8:00", () => {
    expect(startCookBy("20:00", 30)).toBe("19:30");
    const fit = explainTimeFit("19:15", "20:00", 30);
    expect(fit.fits).toBe(true);
    expect(fit.recipeLine).toContain("Start cooking by 7:30 PM");
    expect(fit.recipeLine).toContain("eat at 8:00 PM");
    expect(fit.summary).toContain("ready at 7:25 PM");
    expect(fit.summary).not.toMatch(/left/i);
  });

  it("explains the settle window even before a recipe is chosen", () => {
    const fit = explainTimeFit("19:15", "20:00");
    expect(fit.readyAt).toBe("19:25");
    expect(fit.recipeLine).toContain("Start cooking by 7:25 PM");
    expect(fit.recipeLine).toContain("8:00 PM");
  });

  it("returns no cooking time when home is too close to dinner", () => {
    expect(cookWindowMinutes("19:55", "20:00")).toBe(-5);
    expect(recipeFitsWindow(15, "19:55", "20:00")).toBe(false);
    expect(explainTimeFit("19:55", "20:00").summary).toMatch(/no cooking time/i);
  });

  it("uses the later home time on work days", () => {
    expect(homeTimeForDay(1, [1, 2, 3, 4], "19:15", "18:00")).toBe("19:15");
    expect(homeTimeForDay(6, [1, 2, 3, 4], "19:15", "18:00")).toBe("18:00");
  });
});
