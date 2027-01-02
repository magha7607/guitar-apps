import { describe, expect, it } from "vitest";
import { centsBetween, detectPitch, freqFromMidi } from "../src/audio/pitch";
import { renderPluck, renderReference } from "../src/audio/synth";
import { ANALYSIS_INTERVAL_MS, TunerDisplayModel, TunerPipeline, formatCents, windowSizeFor, type TunerDisplay } from "../src/audio/tunerPipeline";
import { HOLD_MS, PitchSmoother } from "../src/audio/tunerTrack";
import { stringFrequency, tuningById, type TuningId } from "../src/music/tunings";
import { BRIGHT, PLAIN, WEAK_FUNDAMENTAL, WOUND, noiseSignal, pluckSignal, seeded, type PluckOptions } from "./signals";

const detune = (f: number, cents: number) => f * 2 ** (cents / 1200);
const voice = (s: number) => (s < 3 ? WOUND : PLAIN);

/** Feeds a signal through the same pipeline and display model the tuner screen uses. */
function run(signal: Float32Array, tuningId: TuningId = "standard", sampleRate = 48000, locked: number | null = null) {
  const pipeline = new TunerPipeline();
  const model = new TunerDisplayModel();
  const tuning = tuningById(tuningId);
  const size = windowSizeFor(sampleRate);
  const hop = Math.round((sampleRate * ANALYSIS_INTERVAL_MS) / 1000);
  const frames: { at: number; d: TunerDisplay | null }[] = [];
  for (let end = size; end <= signal.length; end += hop) {
    const at = (end / sampleRate) * 1000;
    const { pitch } = pipeline.process(signal.subarray(end - size, end), sampleRate, at);
    frames.push({ at, d: model.update(pitch, tuning, 440, locked, at) });
  }
  return frames;
}

function expectSteady(frames: ReturnType<typeof run>, index: number, cents: number, tolerance = 4, label = "") {
  const settled = frames.filter((f) => f.at > 500);
  expect(frames.find((f) => f.d)?.at ?? Infinity, `${label} onset`).toBeLessThan(450);
  for (const { d, at } of settled) {
    expect(d, `${label} @${at}`).not.toBeNull();
    expect(d!.targetIndex, `${label} @${at}`).toBe(index);
    expect(Math.abs(d!.cents - cents), `${label} @${at}: ${d!.cents}`).toBeLessThan(tolerance);
  }
  const values = settled.map((f) => f.d!.cents);
  expect(Math.max(...values) - Math.min(...values), `${label} wobble`).toBeLessThan(tolerance * 1.5);
}

const strings = (id: TuningId) => tuningById(id).strings.map((s, i) => ({ ...s, i, hz: stringFrequency(s.midi, 440) }));

describe("tuner on synthesized guitar plucks", () => {
  for (const id of ["standard", "half-step"] as TuningId[]) {
    it(`tracks every ${id} string steadily`, () => {
      for (const s of strings(id)) {
        const off = s.i % 2 ? -12 : 9;
        expectSteady(run(pluckSignal({ frequency: detune(s.hz, off), partials: voice(s.i), seconds: 1.6 }), id), s.i, off, 4, s.label);
      }
    }, 30000);
  }

  it("holds the high B and E strings through harder conditions", () => {
    const cases: Partial<PluckOptions>[] = [
      { partials: BRIGHT },
      { partials: WEAK_FUNDAMENTAL },
      { noise: 0.004, level: 0.12 },
      { level: 0.012, noise: 0.0002 },
      { hum: 0.004 },
      { stiffness: 0.0002 },
    ];
    for (const id of ["standard", "half-step"] as TuningId[]) {
      for (const s of strings(id).slice(4)) {
        cases.forEach((c, k) => expectSteady(run(pluckSignal({ frequency: s.hz, seconds: 1.2, ...c }), id), s.i, 0, 5, `${s.label} case ${k}`));
      }
    }
  }, 30000);

  it("ignores a quieter sympathetic string", () => {
    const [low, a, , , b, e] = strings("standard");
    expectSteady(run(pluckSignal({ frequency: e.hz, seconds: 1.2, sympathetic: { frequency: low.hz, level: 0.004 } })), 5, 0, 5, "e over E");
    expectSteady(run(pluckSignal({ frequency: b.hz, seconds: 1.2, sympathetic: { frequency: a.hz, level: 0.004 } })), 4, 0, 5, "B over A");
  });

  it("finds low strings with a weak fundamental", () => {
    for (const id of ["half-step", "drop-d", "drop-b"] as TuningId[]) {
      const s = strings(id)[0];
      expectSteady(run(pluckSignal({ frequency: s.hz, partials: WEAK_FUNDAMENTAL, seconds: 1.4, sustain: 2 }), id), 0, 0, 5, s.label);
    }
  });

  it("works at 44.1 kHz", () => {
    for (const s of [strings("standard")[0], strings("standard")[5]]) {
      expectSteady(run(pluckSignal({ frequency: s.hz, sampleRate: 44100, partials: voice(s.i), seconds: 1.2 }), "standard", 44100), s.i, 0);
    }
  });

  it("locks in tune only when the string is close", () => {
    const b = strings("standard")[4];
    expect(run(pluckSignal({ frequency: detune(b.hz, 1), seconds: 1.2 })).at(-1)!.d!.inTune).toBe(true);
    expect(run(pluckSignal({ frequency: detune(b.hz, -25), seconds: 1.2 })).some((f) => f.d?.inTune)).toBe(false);
  });

  it("switches cleanly from one string to the next", () => {
    const all = strings("standard");
    const first = pluckSignal({ frequency: all[3].hz, seconds: 1 });
    const second = pluckSignal({ frequency: all[4].hz, seconds: 1 });
    const both = new Float32Array(first.length + second.length);
    both.set(first);
    both.set(second, first.length);
    const frames = run(both);
    const after = frames.filter((f) => f.at > 1600);
    for (const { d } of after) {
      expect(d!.targetIndex).toBe(4);
      expect(Math.abs(d!.cents)).toBeLessThan(5);
    }
  });

  it("stays quiet on silence and room noise", () => {
    expect(run(new Float32Array(48000)).every((f) => !f.d)).toBe(true);
    for (const seed of [1, 2, 3]) expect(run(noiseSignal(48000, 0.01, seed)).every((f) => !f.d)).toBe(true);
  });

  it("hears fretted notes up the neck for Play it mode", () => {
    for (const midi of [39, 52, 64, 70, 76, 79]) {
      const f = freqFromMidi(midi);
      const reading = detectPitch(pluckSignal({ frequency: f, seconds: 0.6 }).subarray(9600, 9600 + 8192), 48000);
      expect(Math.abs(centsBetween(reading!.frequency, f)), String(midi)).toBeLessThan(6);
    }
  });
});

describe("pitch tracking", () => {
  it("rejects a stray octave jump and follows a real change", () => {
    const t = new PitchSmoother();
    for (let i = 0; i < 5; i++) t.push(220, 0.9, i * 50);
    expect(t.push(110, 0.9, 250)!.frequency).toBeCloseTo(220, 0);
    expect(t.push(220, 0.9, 300)!.held).toBe(false);
    let out = null;
    for (let i = 0; i < 4; i++) out = t.push(247, 0.9, 350 + i * 50);
    expect(out!.frequency).toBeCloseTo(247, 0);
    expect(t.push(null, 0, 500 + HOLD_MS + 1)).toBeNull();
  });

  it("does not carry cents over to another string", () => {
    const m = new TunerDisplayModel();
    const tuning = tuningById("standard");
    m.update({ frequency: detune(110, 40), confidence: 1, held: false }, tuning, 440, null, 0);
    const next = m.update({ frequency: 196, confidence: 1, held: false }, tuning, 440, null, 50)!;
    expect(next.targetIndex).toBe(3);
    expect(Math.abs(next.cents)).toBeLessThan(1);
    expect(next.inTune).toBe(true);
  });

  it("formats cents without a negative zero", () => {
    expect(formatCents(-0.3)).toBe("0 cents");
    expect(formatCents(4.6)).toBe("+5 cents");
    expect(formatCents(-7)).toBe("-7 cents");
  });
});

describe("synthesized playback", () => {
  it("plays plucks in tune", () => {
    for (const midi of [40, 52, 64, 72, 79]) {
      const f = freqFromMidi(midi);
      const { samples, playbackRate } = renderPluck(f, 48000, midi < 45, seeded(midi));
      const reading = detectPitch(samples.subarray(4800, 4800 + 8192), 48000)!;
      expect(Math.abs(centsBetween(reading.frequency * playbackRate, f)), String(midi)).toBeLessThan(4);
    }
  });

  it("plays exact reference tones", () => {
    const f = freqFromMidi(39);
    const reading = detectPitch(renderReference(f, 48000, 0.5).subarray(4800, 4800 + 8192), 48000)!;
    expect(Math.abs(centsBetween(reading.frequency, f))).toBeLessThan(2);
  });
});
