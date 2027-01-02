import { describe, expect, it } from "vitest";
import { NAV, NAV_LABEL, hrefFor, parseHash } from "../src/app/router";
import { RANGE_IDS, boundsOf } from "../src/music/theory";
import { EMPTY_SCORE, accuracyOf, focusWindow, pickFrom, pitchForKey, scoreAnswer, secondsLeft } from "../src/music/training";

describe("router", () => {
  it("round-trips every destination", () => {
    for (const dest of [...NAV, "metronome"] as const) {
      expect(parseHash(hrefFor(dest))).toEqual({ dest, param: null });
      expect(NAV_LABEL[dest]).toBeTruthy();
    }
    expect(parseHash(hrefFor("chords", "F#m/A"))).toEqual({ dest: "chords", param: "F#m/A" });
  });

  it("falls back safely on unknown or malformed hashes", () => {
    expect(parseHash("")).toEqual({ dest: "explore", param: null });
    expect(parseHash("#/nowhere/x")).toEqual({ dest: "explore", param: null });
    expect(parseHash("#/chords/%E0%A4%A")).toEqual({ dest: "chords", param: null });
  });
});

describe("training helpers", () => {
  it("scores answers", () => {
    const score = [true, true, false, true].reduce(scoreAnswer, EMPTY_SCORE);
    expect(score).toEqual({ asked: 4, right: 3, streak: 1, best: 2 });
    expect(accuracyOf(score)).toBe(75);
    expect(accuracyOf(EMPTY_SCORE)).toBe(0);
  });

  it("keeps the question inside the focus window and the chosen range", () => {
    for (const range of RANGE_IDS) {
      const [lo, hi] = boundsOf(range);
      for (let f = lo; f <= hi; f++) {
        for (let offset = 0; offset < 6; offset++) {
          const win = focusWindow(f, range, offset);
          expect(win).toContain(f);
          expect(win[0]).toBeGreaterThanOrEqual(lo);
          expect(win[win.length - 1]).toBeLessThanOrEqual(hi);
        }
      }
    }
  });

  it("avoids repeating the previous question", () => {
    const pool = [{ s: 0, f: 1 }, { s: 1, f: 2 }];
    expect(pickFrom(pool, pool[0], () => 0)).toEqual(pool[1]);
    expect(pickFrom([pool[0]], pool[0])).toEqual(pool[0]);
  });

  it("maps keys to notes and leaves browser shortcuts alone", () => {
    expect(pitchForKey({ key: "c", shiftKey: false })).toBe(0);
    expect(pitchForKey({ key: "A", shiftKey: true })).toBe(10);
    expect(pitchForKey({ key: "B", shiftKey: true })).toBe(0);
    expect(pitchForKey({ key: "c", shiftKey: false, ctrlKey: true })).toBeNull();
    expect(pitchForKey({ key: "f", shiftKey: false, metaKey: true })).toBeNull();
    expect(pitchForKey({ key: "Enter", shiftKey: false })).toBeNull();
  });

  it("counts down without going negative", () => {
    expect(secondsLeft(60000, 0)).toBe(60);
    expect(secondsLeft(60000, 59500)).toBe(1);
    expect(secondsLeft(60000, 70000)).toBe(0);
  });
});
