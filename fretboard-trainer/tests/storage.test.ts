import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BACKUP_KEY, STORE_KEY, STORE_VERSION, addPracticeTime, currentStreakDays, defaultPrefs, emptyStore, exportStore,
  importStore, loadStore, migrateStore, recentDays, recordAnswer, recordSession, saveStore,
} from "../src/storage/progress";
import { loadTunerPrefs, saveTunerPrefs } from "../src/music/tunings";

const cells = (fill: Record<number, number> = {}) => Array.from({ length: 96 }, (_, i) => fill[i] ?? 0);

/** Exactly what the previous release wrote. */
const legacy = {
  prefs: {
    theme: "light", textSize: "large", spelling: "both", sound: false, haptics: false, orientation: "vertical", showNotes: "natural",
    strings: [true, true, false, false, false, false], range: "5-12", dailyGoalMin: 30, metroBpm: 96, metroMeter: 6,
    metroAccent: false, metroVolume: 0.4, noteVolume: 0.5,
  },
  sessions: [{ id: "1700000000000", at: 1700000000000, mode: "reverse", asked: 20, right: 15, bestStreak: 6, seconds: 240 }],
  mastery: cells(),
  asked: cells({ 3: 10, 40: 4 }),
  right: cells({ 3: 9, 40: 1 }),
  misses: cells({ 3: 1, 40: 3 }),
  bestStreak: 12,
  bestAccuracy: 0.75,
  totalSeconds: 5400,
  days: { "2026-12-30": 1200, "2026-12-31": 900 },
  lastPractice: { dest: "train", trainMode: "reverse" },
};

let data: Map<string, string>;
beforeEach(() => {
  data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("storage migration", () => {
  it("keeps every value saved by the previous release", () => {
    data.set("fretboard-trainer.studio.v1", JSON.stringify(legacy));
    const store = loadStore();
    expect(store).toMatchObject(legacy);
    expect(store.version).toBe(STORE_VERSION);
    expect(store.songs).toEqual({});
    expect(store.tempos).toEqual({});
    expect(store.prefs.halfStepDown).toBe(false);
    expect(store.prefs.metroSubdivision).toBe(1);
  });

  it("round-trips new fields and is idempotent", () => {
    const store = { ...migrateStore(legacy), songs: { Black: "learned" as const }, tempos: { "pedal-riff": 100 }, lastPractice: { dest: "practice", trainMode: "interval" as const, lesson: "bends" } };
    expect(saveStore(store)).toBe(true);
    expect(loadStore()).toEqual(store);
    expect(migrateStore(store)).toEqual(store);
  });

  it("preserves fields written by a newer version", () => {
    const store = migrateStore({ ...legacy, version: 9, future: 1, prefs: { ...legacy.prefs, later: true } }) as unknown as Record<string, any>;
    expect(store.version).toBe(9);
    expect(store.future).toBe(1);
    expect(store.prefs.later).toBe(true);
  });

  it("repairs damaged fields without dropping the rest", () => {
    const store = migrateStore({ ...legacy, asked: [1, 2], prefs: { theme: "neon", metroBpm: 9000, strings: Array(6).fill(false), range: "nope" }, sessions: [null, legacy.sessions[0]], days: { a: "x", b: 5 }, songs: { X: "maybe" } });
    expect(store.asked).toEqual(cells());
    expect(store.right[3]).toBe(9);
    expect(store.prefs).toMatchObject({ theme: "system", metroBpm: 240, strings: defaultPrefs.strings, range: "0-15" });
    expect(store.sessions).toHaveLength(1);
    expect(store.days).toEqual({ b: 5 });
    expect(store.songs).toEqual({});
    expect(migrateStore("junk")).toEqual(emptyStore());
  });

  it("sets unreadable data aside", () => {
    data.set(STORE_KEY, "{broken");
    expect(loadStore()).toEqual(emptyStore());
    expect(data.get(BACKUP_KEY)).toBe("{broken");
  });

  it("survives blocked storage", () => {
    const fail = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail });
    expect(loadStore()).toEqual(emptyStore());
    expect(saveStore(emptyStore())).toBe(false);
    expect(loadTunerPrefs()).toEqual({ a4: 440, tuning: "standard" });
    expect(() => saveTunerPrefs({ a4: 440, tuning: "standard" })).not.toThrow();
  });

  it("exports and imports backups, including raw legacy data", () => {
    const store = migrateStore(legacy);
    expect(importStore(exportStore(store))).toEqual(store);
    expect(importStore(JSON.stringify(legacy))).toEqual(store);
    expect(importStore("{}")).toBeNull();
    expect(importStore("not json")).toBeNull();
  });
});

describe("recording progress", () => {
  it("records answers and eases misses", () => {
    let s = recordAnswer(emptyStore(), 5, false, 0, "interval");
    expect(s.misses[5]).toBe(1);
    s = recordAnswer(s, 5, true, 3, "interval");
    expect([s.asked[5], s.right[5], s.misses[5], s.bestStreak]).toEqual([2, 1, 0, 3]);
    expect(s.lastPractice).toEqual({ dest: "train", trainMode: "interval" });
  });

  it("saves sessions newest first and skips empty ones", () => {
    const rec = { id: "a", at: 1, mode: "quiz" as const, asked: 4, right: 3, bestStreak: 2, seconds: 60 };
    let s = recordSession(emptyStore(), rec);
    s = recordSession(s, { ...rec, id: "b", right: 1 });
    expect(s.sessions.map((x) => x.id)).toEqual(["b", "a"]);
    expect(s.bestAccuracy).toBe(0.75);
    expect(recordSession(s, { ...rec, asked: 0 })).toBe(s);
  });

  it("keeps a streak alive through the next day", () => {
    const s = migrateStore(legacy);
    expect(currentStreakDays(s, new Date(2026, 11, 31, 20))).toBe(2);
    expect(currentStreakDays(s, new Date(2027, 0, 1, 8))).toBe(2);
    expect(currentStreakDays(s, new Date(2027, 0, 2, 8))).toBe(0);
  });

  it("adds practice time and lists the week", () => {
    const s = addPracticeTime(addPracticeTime(emptyStore(), 60, "2027-01-02"), 120, "2027-01-02");
    expect(s.totalSeconds).toBe(180);
    const week = recentDays(s, 7, new Date(2027, 0, 2));
    expect(week[0].key).toBe("2026-12-27");
    expect(week[6]).toMatchObject({ key: "2027-01-02", minutes: 3 });
  });
});
