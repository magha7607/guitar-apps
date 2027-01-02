import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const audio = { currentTime: 0 };
const clicks: number[] = [];
vi.mock("../src/audio/engine", () => ({
  getAudioContext: () => audio,
  clickAt: (time: number) => void clicks.push(time),
}));

import { MetronomeClock, SPEED_BARS, SPEED_STEP, clampBpm } from "../src/audio/metronome";
import { MicTuner, statusForError } from "../src/audio/mic";
import { Sequencer } from "../src/audio/sequencer";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
  audio.currentTime = 0;
  clicks.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function advance(ms: number) {
  for (let t = 0; t < ms; t += 25) {
    audio.currentTime += 0.025;
    vi.advanceTimersByTime(25);
  }
}

describe("metronome", () => {
  it("clamps tempo", () => {
    expect(clampBpm(10)).toBe(40);
    expect(clampBpm(500)).toBe(200);
    expect(clampBpm(99.6)).toBe(100);
  });

  it("averages taps and restarts after a pause", () => {
    const m = new MetronomeClock();
    m.tap(0);
    expect(m.tap(500)).toBe(120);
    m.tap(10000);
    expect(m.tap(11000)).toBe(60);
  });

  it("reports beats and state changes", () => {
    const m = new MetronomeClock();
    m.setBpm(120);
    const beats: number[] = [];
    const states: boolean[] = [];
    m.onBeat((b) => beats.push(b));
    m.onState(() => states.push(m.running));
    m.start();
    advance(2600);
    expect(beats.slice(0, 5)).toEqual([1, 2, 3, 4, 1]);
    m.pause();
    expect(m.beat).toBe(0);
    expect(states).toEqual([true, false]);
  });

  it("skips missed beats after the tab was throttled", () => {
    const m = new MetronomeClock();
    m.setBpm(120);
    m.start();
    clicks.length = 0;
    audio.currentTime += 30;
    vi.advanceTimersByTime(25);
    expect(clicks.length).toBeLessThanOrEqual(1);
    m.pause();
  });

  it("raises the tempo in speed trainer mode", () => {
    const m = new MetronomeClock();
    m.setBpm(120);
    const seen: number[] = [];
    m.onRamp = (bpm) => seen.push(bpm);
    m.setRamp(true);
    m.start();
    advance(SPEED_BARS * 4 * 500 - 500);
    expect(seen).toEqual([]);
    advance(1000);
    expect(seen).toEqual([120 + SPEED_STEP]);
    m.pause();
  });
});

describe("sequencer", () => {
  function setup(loop: boolean) {
    const log: string[] = [];
    const seq = new Sequencer<string>();
    seq.start({
      steps: [{ at: 0, data: "a" }, { at: 1, data: "b" }],
      length: 2,
      countIn: 2,
      bpm: () => 60,
      loop: () => loop,
      now: () => audio.currentTime,
      onStep: (d, delay) => log.push(`${d}@${(audio.currentTime + delay - 0.08).toFixed(1)}`),
      onBeat: (b) => { if (b < 0) log.push(`count${b}`); },
      onEnd: () => log.push("end"),
    });
    return { seq, log };
  }

  it("counts in, plays once, and ends", () => {
    const { seq, log } = setup(false);
    advance(4500);
    expect(log).toEqual(["count-2", "count-1", "a@2.0", "b@3.0", "end"]);
    expect(seq.running).toBe(false);
  });

  it("loops without repeating the count-in until stopped", () => {
    const { seq, log } = setup(true);
    advance(4500);
    expect(log).toEqual(["count-2", "count-1", "a@2.0", "b@3.0", "a@4.0"]);
    seq.stop();
    advance(3000);
    expect(log).toHaveLength(5);
  });

  it("drops steps missed in the background", () => {
    const { seq, log } = setup(true);
    log.length = 0;
    audio.currentTime = 10.05;
    seq.tick();
    expect(log).toEqual(["a@10.0"]);
    seq.stop();
  });
});

describe("microphone", () => {
  it("tells a refusal apart from a missing device", () => {
    expect(statusForError({ name: "NotAllowedError" })).toBe("denied");
    expect(statusForError({ name: "NotFoundError" })).toBe("unavailable");
    expect(statusForError(null)).toBe("unavailable");
  });

  it("releases the microphone when cancelled during the permission prompt", async () => {
    let grant: (s: unknown) => void = () => undefined;
    const stop = vi.fn();
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => new Promise((r) => { grant = r; }) } });
    const mic = new MicTuner();
    const pending = mic.start();
    mic.stop();
    grant({ getTracks: () => [{ stop }] });
    expect(await pending).toBe("idle");
    expect(stop).toHaveBeenCalled();
    expect(mic.status).toBe("idle");
  });
});
