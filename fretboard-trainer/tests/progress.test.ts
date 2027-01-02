import { describe, expect, it } from "vitest";
import { cellIndex, defaultPrefs, masteryPercent, normalizeTextSize, todayKey, weakestCells, type Store } from "../src/storage/progress";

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

  it("recommends missed positions and skips perfect ones", () => {
    const store = blank();
    store.asked[cellIndex(1, 2)] = 2;
    store.right[cellIndex(1, 2)] = 2;
    store.asked[cellIndex(4, 13)] = 2;
    store.right[cellIndex(4, 13)] = 1;
    store.misses[cellIndex(4, 13)] = 1;
    expect(weakestCells(store)).toEqual([{ s: 4, f: 13, acc: 0.5 }]);
  });

  it("defaults text size and keeps the four named steps", () => {
    expect(defaultPrefs.textSize).toBe("default");
    expect(normalizeTextSize("xlarge")).toBe("xlarge");
    expect(normalizeTextSize("huge")).toBe("default");
  });
});
