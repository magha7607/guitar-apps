import { describe, expect, it } from "vitest";
import { cellIndex, defaultPrefs, masteryPercent, todayKey, type Store } from "../src/storage/progress";

function blank(): Store {
  return {
    prefs: defaultPrefs,
    sessions: [],
    mastery: Array(96).fill(0),
    asked: Array(96).fill(0),
    right: Array(96).fill(0),
    misses: Array(96).fill(0),
    bestStreak: 0,
    bestAccuracy: 0,
    totalSeconds: 0,
    days: {},
    lastPractice: null,
  };
}

describe("progress helpers", () => {
  it("maps string/fret to a stable 0-95 index", () => {
    expect(cellIndex(0, 0)).toBe(0);
    expect(cellIndex(5, 15)).toBe(95);
  });

  it("counts a cell mastered after two attempts at 80% or better", () => {
    const store = blank();
    store.asked[0] = 2;
    store.right[0] = 2;
    expect(masteryPercent(store)).toBe(1);
  });

  it("records the local calendar day", () => {
    expect(todayKey(new Date(2027, 0, 1, 23, 30))).toBe("2027-01-01");
  });
});
