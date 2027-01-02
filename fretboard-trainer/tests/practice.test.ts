import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_MIDI, pcOf } from "../src/music/theory";
import { LESSONS, ROUTINE, isLessonId } from "../src/practice/content";
import { BENDS, ROUTINE_SECONDS, blockStart, clock, powerChord, routineAt, triads } from "../src/practice/drills";
import { routineTimer } from "../src/practice/routineTimer";
import { MORE_NAV, NAV, TAB_NAV, hrefFor, parseHash } from "../src/router";

const audio = vi.hoisted(() => ({ ctx: { currentTime: 0 }, clicks: [] as { t: number; accent: boolean; soft: boolean }[] }));
vi.mock("../src/audio/engine", () => ({
  getAudioContext: () => audio.ctx,
  clickAt: (t: number, accent: boolean, soft = false) => audio.clicks.push({ t, accent, soft }),
}));
import { MetronomeClock, clampBpm, nextTrainerBpm } from "../src/audio/metronome";

describe("drills", () => {
  it("builds power chords and triads for every root", () => {
    for (let pc = 0; pc < 12; pc++) {
      for (const s of [0, 1] as const) {
        const [r, fifth, oct] = powerChord(pc, s).map((n) => OPEN_MIDI[n.s] + n.f);
        expect([r % 12, fifth - r, oct - r]).toEqual([pc, 7, 12]);
      }
      for (const minor of [false, true]) {
        const shapes = triads(pc, minor);
        expect(shapes.length).toBeGreaterThanOrEqual(3);
        for (const shape of shapes) expect(shape.map((n) => pcOf(n.s, n.f)).sort()).toEqual([pc, (pc + (minor ? 3 : 4)) % 12, (pc + 7) % 12].sort());
      }
    }
  });

  it("keeps bends on the neck and in key", () => {
    const roots: Record<string, number> = { A: 9, E: 4, D: 2 };
    for (const b of BENDS) {
      expect(b.f + b.steps).toBeLessThanOrEqual(15);
      const root = roots[b.label[0]];
      if (root == null) continue;
      for (const f of [b.f, b.f + b.steps]) expect([0, 3, 5, 7, 10], b.id).toContain((pcOf(b.s, f) - root + 12) % 12);
    }
    expect(LESSONS.every((l) => isLessonId(l.id))).toBe(true);
    expect(isLessonId("nope")).toBe(false);
  });
});

describe("routine timer", () => {
  it("finds the active block", () => {
    expect(routineAt(0)).toEqual({ index: 0, remaining: ROUTINE[0].minutes * 60, done: false });
    expect(routineAt(blockStart(2)).index).toBe(2);
    expect(routineAt(ROUTINE_SECONDS).done).toBe(true);
    expect(clock(65)).toBe("1:05");
  });

  it("pauses, resumes, seeks, and restarts", () => {
    routineTimer.start(0);
    routineTimer.pause(10_000);
    expect(routineTimer.elapsed(50_000)).toBe(10);
    routineTimer.start(50_000);
    expect(routineTimer.elapsed(55_000)).toBe(15);
    routineTimer.seek(ROUTINE_SECONDS + 100, 55_000);
    routineTimer.pause(55_000);
    expect(routineTimer.elapsed()).toBe(ROUTINE_SECONDS);
    routineTimer.start(60_000);
    expect(routineTimer.elapsed(60_000)).toBe(0);
    routineTimer.pause(60_000);
  });
});

describe("metronome", () => {
  afterEach(() => {
    vi.useRealTimers();
    audio.clicks.length = 0;
    audio.ctx.currentTime = 0;
  });
  const advance = (ms: number) => {
    for (let i = 0; i < ms; i += 25) {
      audio.ctx.currentTime += 0.025;
      vi.advanceTimersByTime(25);
    }
  };

  it("clamps tempo and steps the trainer", () => {
    expect([clampBpm(10), clampBpm(999), clampBpm(NaN), clampBpm(90.4)]).toEqual([40, 240, 70, 90]);
    const t = { step: 5, everyBars: 2, target: 108 };
    expect([0, 1, 2].map((b) => nextTrainerBpm(100, b, t))).toEqual([100, 100, 105]);
    expect(nextTrainerBpm(105, 4, t)).toBe(108);
    expect(nextTrainerBpm(120, 4, t)).toBe(120);
  });

  it("averages taps and forgets old ones", () => {
    const m = new MetronomeClock();
    [0, 500, 1000].forEach((t) => m.tap(t));
    expect(m.bpm).toBe(120);
    expect(m.tap(9000)).toBe(120);
    expect(m.tap(10000)).toBe(60);
  });

  it("schedules subdivisions, raises tempo, and stops cleanly", () => {
    vi.useFakeTimers();
    const m = new MetronomeClock();
    m.setBpm(120);
    m.meter = 2;
    m.subdivision = 2;
    m.trainer = { step: 10, everyBars: 1, target: 130 };
    const beats: number[] = [];
    const tempos: number[] = [];
    const states: boolean[] = [];
    m.onBeat((b) => beats.push(b));
    m.onTempo((t) => tempos.push(t));
    m.onState(() => states.push(m.running));
    m.start();
    advance(2500);
    expect(beats.slice(0, 4)).toEqual([1, 2, 1, 2]);
    expect(tempos).toEqual([130]);
    expect(audio.clicks.slice(0, 4).map((c) => [c.accent, c.soft])).toEqual([[true, false], [false, true], [false, false], [false, true]]);
    expect(audio.clicks[1].t - audio.clicks[0].t).toBeCloseTo(0.25);
    m.pause();
    const n = audio.clicks.length;
    advance(1000);
    expect(audio.clicks.length).toBe(n);
    expect(states).toEqual([true, false]);
    expect(m.beat).toBe(0);
  });
});

describe("router", () => {
  it("parses and builds routes", () => {
    expect(parseHash("")).toEqual({ dest: "explore", param: null });
    expect(parseHash("#/metronome")).toEqual({ dest: "metronome", param: null });
    expect(parseHash(hrefFor("chords", "F#m"))).toEqual({ dest: "chords", param: "F#m" });
    expect(parseHash("#/chords/%E0%A4%A")).toEqual({ dest: "chords", param: null });
    expect(parseHash("#/nowhere")).toEqual({ dest: "explore", param: null });
  });

  it("reaches every destination from the phone navigation", () => {
    const reachable = [...TAB_NAV, ...MORE_NAV.map((m) => m.dest)];
    for (const d of NAV) expect(reachable).toContain(d);
  });
});
