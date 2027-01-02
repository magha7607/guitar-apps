import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isTuningId, loadTunerPrefs, saveTunerPrefs } from "../src/music/tunings";
import {
  BACKUP_KEY, SCHEMA_VERSION, STORAGE_KEY, addPracticeTime, cellIndex, currentStreakDays, defaultPrefs, emptyStore,
  exportStore, importStore, loadStore, migrateStore, recordAnswer, recordDrill, recordSession, saveStore,
} from "../src/storage/progress";

/** Data exactly as the previous release saved it. */
function legacy() {
  const cells = (fn: (i: number) => number) => Array.from({ length: 96 }, (_, i) => fn(i));
  return {
    prefs: { theme: "light", textSize: "large", spelling: "both", sound: false, haptics: false, orientation: "vertical", showNotes: "natural", strings: [true, true, false, false, false, true], range: "5-12", dailyGoalMin: 30, metroBpm: 132, metroMeter: 6, metroAccent: false, metroVolume: 0.35, noteVolume: 0.5 },
    sessions: [
      { id: "1767000000000", at: 1767000000000, mode: "reverse", asked: 20, right: 17, bestStreak: 8, seconds: 95 },
      { id: "1766000000000", at: 1766000000000, mode: "quiz", asked: 0, right: 0, bestStreak: 0, seconds: 4 },
    ],
    mastery: cells((i) => i % 2),
    asked: cells((i) => i % 7),
    right: cells((i) => Math.floor((i % 7) / 2)),
    misses: cells((i) => (i % 7) - Math.floor((i % 7) / 2)),
    bestStreak: 14,
    bestAccuracy: 0.85,
    totalSeconds: 12345,
    days: { "2026-12-30": 600, "2026-12-31": 1215 },
    lastPractice: { dest: "train", trainMode: "reverse" },
  };
}

let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("storage migration", () => {
  it("keeps the storage key the previous release used", () => {
    expect(STORAGE_KEY).toBe("fretboard-trainer.studio.v1");
  });

  it("carries every saved value from the previous release over unchanged", () => {
    data.set(STORAGE_KEY, JSON.stringify(legacy()));
    const store = loadStore();
    expect(store).toEqual({ ...legacy(), version: SCHEMA_VERSION, drills: {} });
    expect(saveStore(store)).toBe(true);
    expect(loadStore()).toEqual(store);
  });

  it("fills in preferences that older saves did not have", () => {
    const store = migrateStore({ prefs: { theme: "dark" }, totalSeconds: 90 });
    expect(store.prefs).toEqual({ ...defaultPrefs, theme: "dark" });
    expect(store.totalSeconds).toBe(90);
    expect(store.asked).toHaveLength(96);
  });

  it("preserves fields written by a newer release", () => {
    const store = migrateStore({ ...legacy(), version: 9, future: { a: 1 }, prefs: { ...legacy().prefs, extra: true } });
    expect(store).toMatchObject({ version: 9, future: { a: 1 }, prefs: { extra: true } });
  });

  it("repairs damaged fields without dropping the rest", () => {
    const store = migrateStore({ ...legacy(), prefs: { range: "99", strings: [false, false, false, false, false, false], metroBpm: "fast" }, sessions: [null, legacy().sessions[0]], asked: [3] });
    expect(store.prefs.range).toBe("0-15");
    expect(store.prefs.strings.every(Boolean)).toBe(true);
    expect(store.prefs.metroBpm).toBe(defaultPrefs.metroBpm);
    expect(store.sessions).toHaveLength(1);
    expect(store.asked[0]).toBe(3);
    expect(store.asked).toHaveLength(96);
    expect(store.bestStreak).toBe(14);
  });

  it("sets unreadable data aside before overwriting it", () => {
    data.set(STORAGE_KEY, "{broken");
    expect(loadStore()).toEqual(emptyStore());
    expect(data.get(BACKUP_KEY)).toBe("{broken");
  });

  it("survives blocked storage", () => {
    const fail = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail });
    expect(loadStore()).toEqual(emptyStore());
    expect(saveStore(emptyStore())).toBe(false);
    expect(loadTunerPrefs()).toEqual({ a4: 440, tuning: "standard" });
    expect(() => saveTunerPrefs({ a4: 440, tuning: "drop-d" })).not.toThrow();
  });

  it("reads tuner settings from the previous release", () => {
    data.set("fretboard-trainer.tuner.v1", JSON.stringify({ a4: 442, tuning: "half-step" }));
    expect(loadTunerPrefs()).toEqual({ a4: 442, tuning: "half-step" });
    expect(isTuningId("drop-d")).toBe(true);
    expect(isTuningId("nope")).toBe(false);
  });
});

describe("backup files", () => {
  it("round-trips progress", () => {
    const store = recordDrill(migrateStore(legacy()), "hr-bends", 80, 5);
    expect(importStore(exportStore(store))).toEqual(store);
  });

  it("rejects unrelated files", () => {
    for (const text of ["", "nope", "{}", "[]", JSON.stringify({ app: "fretboard-trainer", data: {} })]) expect(importStore(text)).toBeNull();
  });
});

describe("recording progress", () => {
  it("records answers without mutating the old store", () => {
    const before = emptyStore();
    const after = recordAnswer(recordAnswer(before, 1, 3, true, 1, "quiz"), 1, 3, false, 2, "reverse");
    const i = cellIndex(1, 3);
    expect([after.asked[i], after.right[i], after.misses[i], after.bestStreak]).toEqual([2, 1, 1, 1]);
    expect(after.lastPractice).toEqual({ dest: "train", trainMode: "reverse" });
    expect(before.asked[i]).toBe(0);
  });

  it("saves sessions newest first and skips empty ones", () => {
    const session = { id: "a", at: 1, mode: "quiz" as const, asked: 4, right: 3, bestStreak: 2, seconds: 60 };
    let store = recordSession(emptyStore(), session);
    store = recordSession(store, { ...session, id: "b", right: 1 });
    expect(store.sessions.map((s) => s.id)).toEqual(["b", "a"]);
    expect(store.bestAccuracy).toBe(0.75);
    expect(recordSession(store, { ...session, asked: 0, right: 0 })).toBe(store);
  });

  it("keeps the fastest clean tempo for each drill", () => {
    const store = recordDrill(recordDrill(emptyStore(), "x", 90, 1), "x", 80, 2);
    expect(store.drills?.x).toEqual({ bestBpm: 90, passes: 2, lastAt: 2 });
  });

  it("adds practice time to the day and the total", () => {
    const store = addPracticeTime(addPracticeTime(emptyStore(), 15, "2027-01-02"), 15, "2027-01-02");
    expect(store.totalSeconds).toBe(30);
    expect(store.days["2027-01-02"]).toBe(30);
  });

  it("keeps a streak alive until the end of the following day", () => {
    const store = { ...emptyStore(), days: { "2026-12-30": 60, "2026-12-31": 60 } };
    expect(currentStreakDays(store, new Date(2026, 11, 31, 9))).toBe(2);
    expect(currentStreakDays(store, new Date(2027, 0, 1, 9))).toBe(2);
    expect(currentStreakDays(store, new Date(2027, 0, 2, 9))).toBe(0);
  });
});
