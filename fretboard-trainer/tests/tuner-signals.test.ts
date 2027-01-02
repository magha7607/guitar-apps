import { describe, expect, it } from "vitest";
import { centsBetween, detectPitch, freqFromMidi } from "../src/audio/pitch";
import { renderPluck } from "../src/audio/synth";
import { ANALYSIS_INTERVAL_MS, TunerEngine, frameSizeFor } from "../src/audio/tunerEngine";
import { HOLD_MS, PitchSmoother, TunerReadout, formatCents, type TunerDisplay } from "../src/audio/tunerTrack";
import { TUNINGS } from "../src/music/tunings";
import { SPECTRA, noiseSignal, pluckSignal, seeded, type PluckOptions } from "./helpers/guitarSignal";

const SR = 48000;
const STANDARD = [40, 45, 50, 55, 59, 64].map((m) => freqFromMidi(m));
const detune = (hz: number, cents: number) => hz * Math.pow(2, cents / 1200);

function concat(...parts: Float32Array[]) {
  const out = new Float32Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Feeds a signal through the same engine and readout the tuner screen uses. */
function listen(signal: Float32Array, targets: number[], sampleRate = SR, locked: number | null = null) {
  const engine = new TunerEngine();
  const readout = new TunerReadout();
  engine.setTargets(locked == null ? targets : [targets[locked]]);
  const size = frameSizeFor(sampleRate);
  const hop = Math.round((sampleRate * ANALYSIS_INTERVAL_MS) / 1000);
  const padded = concat(new Float32Array(size), signal);
  const frames: (TunerDisplay & { t: number })[] = [];
  for (let end = size + hop; end <= padded.length; end += hop) {
    const t = ((end - size) / sampleRate) * 1000;
    const { pitch } = engine.process(padded.subarray(end - size, end), sampleRate, t + 1000);
    frames.push({ t, ...readout.update(pitch, targets, locked, t + 1000) });
  }
  return frames;
}

function frameAt(signal: Float32Array, seconds: number, sampleRate = SR) {
  const start = Math.floor(seconds * sampleRate);
  return signal.subarray(start, start + frameSizeFor(sampleRate));
}

const CONDITIONS: Record<string, Partial<PluckOptions>> = {
  clean: { partials: SPECTRA.balanced },
  weakFundamental: { partials: SPECTRA.weakFundamental },
  dominantOctave: { partials: SPECTRA.dominantOctave },
  dominantTwelfth: { partials: SPECTRA.dominantTwelfth },
  bright: { partials: SPECTRA.bright },
  mellow: { partials: SPECTRA.mellow },
  noisy: { partials: SPECTRA.balanced, noise: 0.15 },
  humAndRumble: { partials: SPECTRA.balanced, noise: 0.04, hum: 0.08, rumble: 0.2 },
  quiet: { partials: SPECTRA.balanced, level: 0.006, noise: 0.05 },
  overdriven: { partials: SPECTRA.bright, drive: 4 },
  stiff: { partials: SPECTRA.bright, inharmonicity: 0.0001 },
};

describe("realistic plucks on every string of every tuning", () => {
  const names = Object.keys(CONDITIONS);
  TUNINGS.forEach((tuning, ti) => {
    it(`tracks ${tuning.name}`, () => {
      const targets = tuning.strings.map((s) => freqFromMidi(s.midi));
      targets.forEach((target, si) => {
        const name = names[(ti + si * 2) % names.length];
        const offset = [-18, 0, 12, 0, -9, 0][(ti + si) % 6];
        const sampleRate = (ti + si) % 2 ? 44100 : 48000;
        const signal = pluckSignal({ frequency: detune(target, offset), sampleRate, seconds: 1.2, seed: ti * 10 + si + 1, ...CONDITIONS[name] });
        const shown = listen(signal, targets, sampleRate).filter((f) => f.frequency != null);
        const where = `${tuning.name} string ${6 - si} (${name})`;
        expect(shown.length, where).toBeGreaterThan(15);
        expect(shown.filter((f) => f.targetIndex !== si).map((f) => f.targetIndex), where).toEqual([]);
        expect(Math.abs(shown[shown.length - 1].cents - offset), where).toBeLessThan(4);
      });
    }, 30000);
  });
});

describe("strong harmonics", () => {
  for (const [name, partials] of Object.entries(SPECTRA)) {
    it(`never reports an octave error with a ${name} spectrum`, () => {
      for (const id of ["standard", "drop-b", "open-g"]) {
        const targets = TUNINGS.find((t) => t.id === id)!.strings.map((s) => freqFromMidi(s.midi));
        targets.forEach((frequency, si) => {
          const shown = listen(pluckSignal({ frequency, seconds: 0.7, partials, seed: si + 11 }), targets).filter((f) => f.frequency != null);
          expect(shown.length).toBeGreaterThan(8);
          expect(Math.max(...shown.map((f) => Math.abs(centsBetween(f.frequency!, frequency)))), `${id} ${si}`).toBeLessThan(10);
        });
      }
    }, 30000);
  }
});

describe("high B and E strings", () => {
  for (const [name, condition] of Object.entries(CONDITIONS)) {
    it(`holds steady with ${name}`, () => {
      for (const si of [4, 5]) {
        const signal = pluckSignal({ frequency: STANDARD[si], seconds: 2.5, decay: 0.8, ...condition });
        const frames = listen(signal, STANDARD);
        const shown = frames.filter((f) => f.frequency != null);
        expect(shown[0].t).toBeLessThan(400);
        for (const f of shown) {
          expect(Math.abs(centsBetween(f.frequency!, STANDARD[si]))).toBeLessThan(10);
          expect(f.targetIndex).toBe(si);
        }
        const settled = frames.filter((f) => f.t > 800);
        expect(settled.every((f) => f.inTune)).toBe(true);
      }
    });
  }

  it("ignores a lower string ringing in sympathy", () => {
    for (const [si, other] of [[5, 0], [5, 1], [4, 0], [4, 2]]) {
      const signal = pluckSignal({ frequency: STANDARD[si], seconds: 1.5, sympathetic: { frequency: STANDARD[other], amount: 0.08 } });
      const shown = listen(signal, STANDARD).filter((f) => f.frequency != null);
      expect(shown.length).toBeGreaterThan(20);
      expect(shown.every((f) => f.targetIndex === si)).toBe(true);
    }
  });

  it("settles after a sharp attack", () => {
    const signal = pluckSignal({ frequency: STANDARD[5], seconds: 1.5, attackCents: 20 });
    const frames = listen(signal, STANDARD);
    expect(frames[frames.length - 1].inTune).toBe(true);
    expect(Math.abs(frames[frames.length - 1].cents)).toBeLessThan(3);
  });
});

describe("tracking behaviour", () => {
  it("holds the reading while a pluck dies away, then clears", () => {
    const pluck = pluckSignal({ frequency: STANDARD[4], seconds: 1.5, decay: 0.3, noise: 0.005 });
    const frames = listen(concat(pluck, noiseSignal(3.5, 0.0003)), STANDARD);
    const at = (t: number) => frames.find((f) => f.t >= t)!;
    expect(at(2500).held).toBe(true);
    expect(at(2500).inTune).toBe(true);
    expect(at(1500 + HOLD_MS + 600).frequency).toBeNull();
  });

  it("follows a player moving from string to string, including octaves", () => {
    const order = [0, 1, 2, 3, 4, 5, 0, 5];
    const parts = order.map((si, i) => pluckSignal({ frequency: STANDARD[si], seconds: 1, seed: i + 3, decay: 0.6 }));
    const frames = listen(concat(...parts), STANDARD);
    order.forEach((si, i) => {
      const f = frames.find((frame) => frame.t >= i * 1000 + 700)!;
      expect(f.targetIndex, `pluck ${i}`).toBe(si);
    });
  });

  it("follows a peg being turned", () => {
    const parts = [-40, -30, -20, -10, 0].map((c) => pluckSignal({ frequency: detune(STANDARD[2], c), seconds: 0.6, decay: 5 }));
    const frames = listen(concat(...parts), STANDARD);
    expect(frames.find((f) => f.t >= 560)!.cents).toBeLessThan(-35);
    expect(frames[frames.length - 1].inTune).toBe(true);
  });

  it("shows nothing for silence and room noise", () => {
    expect(listen(new Float32Array(SR), STANDARD).every((f) => f.frequency == null)).toBe(true);
    expect(listen(noiseSignal(1.5, 0.01), STANDARD).every((f) => f.frequency == null)).toBe(true);
  });

  it("keeps a locked string even when another is nearer", () => {
    const frames = listen(pluckSignal({ frequency: detune(STANDARD[1], -300), seconds: 1 }), STANDARD, SR, 1);
    const last = frames[frames.length - 1];
    expect(last.targetIndex).toBe(1);
    expect(Math.round(last.cents)).toBeCloseTo(-300, -1);
  });

  it("rejects isolated outliers", () => {
    const smoother = new PitchSmoother(2);
    expect(smoother.push(220, 0.9, 0)).toBeNull();
    expect(smoother.push(220, 0.9, 40)?.frequency).toBe(220);
    expect(smoother.push(440, 0.9, 80)?.frequency).toBe(220);
    expect(smoother.push(220, 0.9, 120)?.held).toBe(false);
    expect(smoother.push(110, 0.9, 160)?.frequency).toBe(220);
    expect(smoother.push(300, 0.9, 200)?.frequency).toBe(220);
  });

  it("does not flicker between two strings", () => {
    const readout = new TunerReadout();
    const targets = [200, detune(200, 200)];
    const read = (c: number) => readout.update({ frequency: detune(200, c), confidence: 1, held: false }, targets, null, 0).targetIndex;
    expect(read(90)).toBe(0);
    expect(read(110)).toBe(0);
    expect(read(150)).toBe(1);
    expect(formatCents(0.2)).toBe("0 cents");
    expect(formatCents(7.2)).toBe("+7 cents");
    expect(formatCents(-7.2)).toBe("-7 cents");
  });

  it("sizes frames for common sample rates", () => {
    expect(frameSizeFor(44100)).toBe(8192);
    expect(frameSizeFor(48000)).toBe(8192);
    expect(frameSizeFor(96000)).toBe(16384);
    const signal = pluckSignal({ frequency: STANDARD[5], sampleRate: 96000, seconds: 0.5 });
    expect(Math.abs(centsBetween(detectPitch(frameAt(signal, 0.1, 96000), 96000)!.frequency, STANDARD[5]))).toBeLessThan(3);
  });
});

describe("randomised strings", () => {
  it("finds the right pitch across varied pluck positions, microphones, and noise", () => {
    const r = seeded(5);
    let ok = 0;
    const total = 200;
    for (let i = 0; i < total; i++) {
      const f = detune(freqFromMidi(35 + Math.floor(r() * 45)), (r() - 0.5) * 60);
      const tilt = 0.3 + r() * 1.5;
      const position = 0.08 + r() * 0.25;
      const rolloff = r() * 200;
      const partials = Array.from({ length: 12 }, (_, k) => {
        const n = k + 1;
        return (Math.abs(Math.sin(Math.PI * n * position)) / Math.pow(n, tilt)) * (0.5 + r()) / Math.sqrt(1 + Math.pow(rolloff / (f * n), 4));
      });
      const sampleRate = r() < 0.5 ? 44100 : 48000;
      const signal = pluckSignal({ frequency: f, sampleRate, seconds: 0.8, partials, noise: r() * 0.08, inharmonicity: r() * 0.0003, seed: i + 1, level: 0.01 + r() * 0.3 });
      const reading = detectPitch(frameAt(signal, 0.05 + r() * 0.5, sampleRate), sampleRate);
      if (reading && Math.abs(centsBetween(reading.frequency, f)) < 12) ok++;
    }
    expect(ok / total).toBeGreaterThanOrEqual(0.97);
  }, 30000);
});

describe("reference tones", () => {
  it("sound within a few cents of the requested pitch", () => {
    for (const midi of [40, 59, 64, 76]) {
      const f = freqFromMidi(midi);
      const { samples, rate } = renderPluck(f, SR, midi < 48, "clean", seeded(midi));
      const reading = detectPitch(frameAt(samples, 0.1), SR)!;
      expect(Math.abs(centsBetween(reading.frequency * rate, f))).toBeLessThan(4);
    }
    expect(renderPluck(110, SR, true, "muted", seeded(1)).samples.length).toBeLessThan(SR / 2);
  });
});
