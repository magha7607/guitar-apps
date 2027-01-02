import { describe, expect, it } from "vitest";
import { centsBetween, detectPitch, freqFromMidi, noteFromFreq, PITCH_MAX_HZ } from "../src/audio/pitch";
import { HOLD_MS, PitchSmoother, TuneLock } from "../src/audio/tunerTrack";
import { TUNINGS, nearestString, stringFrequency, tuningById } from "../src/music/tunings";

function tone(frequency: number, sampleRate: number, length: number, harmonics: number[]): Float32Array {
  const buffer = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    let sample = 0;
    harmonics.forEach((amplitude, index) => {
      sample += amplitude * Math.sin((2 * Math.PI * frequency * (index + 1) * i) / sampleRate);
    });
    buffer[i] = sample;
  }
  return buffer;
}

const STANDARD = [
  ["E2", 82.4069],
  ["A2", 110],
  ["D3", 146.8324],
  ["G3", 195.9977],
  ["B3", 246.9417],
  ["E4", 329.6276],
] as const;

describe("pitch detector", () => {
  it("finds sine waves for the standard open strings", () => {
    for (const [name, frequency] of STANDARD) {
      const reading = detectPitch(tone(frequency, 48000, 8192, [0.6]), 48000);
      expect(reading, name).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency)), name).toBeLessThan(3);
    }
  });

  it("finds the fundamental of harmonic-rich guitar tones, including low E", () => {
    for (const [name, frequency] of STANDARD) {
      const reading = detectPitch(tone(frequency, 48000, 8192, [0.35, 0.8, 0.45, 0.2]), 48000);
      expect(reading, name).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency)), name).toBeLessThan(5);
    }
  });

  it("hears very low strings such as C2 and B1", () => {
    for (const frequency of [freqFromMidi(36), freqFromMidi(35)]) {
      const reading = detectPitch(tone(frequency, 48000, 8192, [0.4, 0.75, 0.35]), 48000);
      expect(reading).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency))).toBeLessThan(5);
    }
  });
});

describe("cents and calibration", () => {
  it("measures cents against a target pitch", () => {
    expect(centsBetween(440, 440)).toBeCloseTo(0, 6);
    expect(centsBetween(440 * Math.pow(2, 1 / 12), 440)).toBeCloseTo(100, 4);
    expect(noteFromFreq(82.4069).name).toBe("E");
    expect(noteFromFreq(82.4069).octave).toBe(2);
  });

  it("moves every reference pitch when A4 is calibrated", () => {
    expect(freqFromMidi(69, 440)).toBe(440);
    expect(freqFromMidi(69, 432)).toBe(432);
    const e2at440 = freqFromMidi(40, 440);
    const e2at432 = freqFromMidi(40, 432);
    expect(e2at432 / e2at440).toBeCloseTo(432 / 440, 8);
    expect(centsBetween(e2at432, e2at440)).toBeCloseTo(centsBetween(432, 440), 6);
  });
});

describe("alternate tunings", () => {
  it("includes the requested tunings in three groups", () => {
    expect(TUNINGS.map((tuning) => tuning.name)).toEqual([
      "Standard",
      "Half step down",
      "Full step down / D standard",
      "Half step up",
      "C standard",
      "Drop D",
      "Double drop D",
      "Drop C",
      "Drop B",
      "Open D",
      "Open G",
      "Open E",
      "Open C",
      "DADGAD",
    ]);
    expect(new Set(TUNINGS.map((tuning) => tuning.group))).toEqual(new Set(["Standard and lowered", "Drop", "Open"]));
  });

  it("gives the correct frequency for every string of every tuning", () => {
    const expected: Record<string, { labels: string[]; hz: number[] }> = {
      standard: { labels: ["E2", "A2", "D3", "G3", "B3", "E4"], hz: [82.4069, 110, 146.8324, 195.9977, 246.9417, 329.6276] },
      "half-step": { labels: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"], hz: [77.7817, 103.8262, 138.5913, 184.9972, 233.0819, 311.127] },
      "d-standard": { labels: ["D2", "G2", "C3", "F3", "A3", "D4"], hz: [73.4162, 97.9989, 130.8128, 174.6141, 220, 293.6648] },
      "half-step-up": { labels: ["F2", "Bb2", "Eb3", "Ab3", "C4", "F4"], hz: [87.3071, 116.5409, 155.5635, 207.6523, 261.6256, 349.2282] },
      "c-standard": { labels: ["C2", "F2", "Bb2", "Eb3", "G3", "C4"], hz: [65.4064, 87.3071, 116.5409, 155.5635, 195.9977, 261.6256] },
      "drop-d": { labels: ["D2", "A2", "D3", "G3", "B3", "E4"], hz: [73.4162, 110, 146.8324, 195.9977, 246.9417, 329.6276] },
      "double-drop-d": { labels: ["D2", "A2", "D3", "G3", "B3", "D4"], hz: [73.4162, 110, 146.8324, 195.9977, 246.9417, 293.6648] },
      "drop-c": { labels: ["C2", "G2", "C3", "F3", "A3", "D4"], hz: [65.4064, 97.9989, 130.8128, 174.6141, 220, 293.6648] },
      "drop-b": { labels: ["B1", "F#2", "B2", "E3", "G#3", "C#4"], hz: [61.7354, 92.4986, 123.4708, 164.8138, 207.6523, 277.1826] },
      "open-d": { labels: ["D2", "A2", "D3", "F#3", "A3", "D4"], hz: [73.4162, 110, 146.8324, 184.9972, 220, 293.6648] },
      "open-g": { labels: ["D2", "G2", "D3", "G3", "B3", "D4"], hz: [73.4162, 97.9989, 146.8324, 195.9977, 246.9417, 293.6648] },
      "open-e": { labels: ["E2", "B2", "E3", "G#3", "B3", "E4"], hz: [82.4069, 123.4708, 164.8138, 207.6523, 246.9417, 329.6276] },
      "open-c": { labels: ["C2", "G2", "C3", "G3", "C4", "E4"], hz: [65.4064, 97.9989, 130.8128, 195.9977, 261.6256, 329.6276] },
      dadgad: { labels: ["D2", "A2", "D3", "G3", "A3", "D4"], hz: [73.4162, 110, 146.8324, 195.9977, 220, 293.6648] },
    };
    for (const tuning of TUNINGS) {
      const want = expected[tuning.id];
      expect(tuning.strings.map((string) => string.label), tuning.id).toEqual(want.labels);
      tuning.strings.forEach((string, index) => {
        const frequency = stringFrequency(string.midi, 440);
        expect(frequency, `${tuning.id} ${string.label}`).toBeCloseTo(want.hz[index], 3);
        expect(nearestString(frequency, tuning, 440), `${tuning.id} ${string.label}`).toBe(index);
        expect(nearestString(frequency * Math.pow(2, 8 / 1200), tuning, 440), `${tuning.id} sharp ${string.label}`).toBe(index);
      });
    }
    expect(stringFrequency(tuningById("drop-b").strings[0].midi, 440)).toBeCloseTo(61.7354, 3);
    expect(stringFrequency(tuningById("open-c").strings[0].midi, 440)).toBeCloseTo(65.4064, 3);
    expect(stringFrequency(40, 432)).toBeCloseTo(80.909, 2);
  });

  it("detects every unique open-string pitch used by the tunings", () => {
    const seen = new Set<number>();
    for (const tuning of TUNINGS) {
      for (const string of tuning.strings) {
        if (seen.has(string.midi)) continue;
        seen.add(string.midi);
        const frequency = stringFrequency(string.midi, 440);
        const reading = detectPitch(tone(frequency, 48000, 8192, [0.4, 0.75, 0.35]), 48000);
        expect(reading, string.label).not.toBeNull();
        expect(Math.abs(centsBetween(reading!.frequency, frequency)), string.label).toBeLessThan(5);
      }
    }
    expect(seen.has(35)).toBe(true);
    expect(seen.has(36)).toBe(true);
  });

  it("maps B and high E to the correct string in every tuning", () => {
    for (const tuning of TUNINGS) {
      tuning.strings.forEach((string, index) => {
        if (string.midi < 59) return;
        const frequency = stringFrequency(string.midi, 440);
        expect(nearestString(frequency, tuning, 440), `${tuning.id} ${string.label}`).toBe(index);
      });
    }
  });
});

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function karplus(frequency: number, sampleRate: number, length: number, decay: number, seed: number): Float32Array {
  const rand = seeded(seed);
  const period = Math.max(2, Math.round(sampleRate / frequency));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = rand() * 2 - 1;
  const out = new Float32Array(length);
  let index = 0;
  for (let i = 0; i < length; i++) {
    const current = ring[index];
    const next = ring[(index + 1) % period];
    out[i] = current * 0.35;
    ring[index] = decay * 0.5 * (current + next);
    index = (index + 1) % period;
  }
  return out;
}

function decayingHarmonics(frequency: number, sampleRate: number, length: number, noise = 0.01): Float32Array {
  const rand = seeded(Math.round(frequency * 10));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const env = Math.exp(-t * 1.6);
    let sample = 0;
    const amps = [0.22, 0.7, 0.4, 0.18, 0.08];
    amps.forEach((amp, harmonic) => {
      sample += amp * Math.sin(2 * Math.PI * frequency * (harmonic + 1) * t);
    });
    out[i] = env * sample + (rand() * 2 - 1) * noise;
  }
  return out;
}

describe("plucked and fretted notes", () => {
  it("hears Karplus-Strong plucks on the open strings, including B3 and E4", () => {
    for (const [name, frequency] of STANDARD) {
      const reading = detectPitch(karplus(frequency, 48000, 8192, 0.996, Math.round(frequency)), 48000);
      expect(reading, name).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency)), name).toBeLessThan(8);
    }
  });

  it("hears decaying harmonic plucks with noise at 48 kHz", () => {
    for (const [name, frequency] of STANDARD) {
      const reading = detectPitch(decayingHarmonics(frequency, 48000, 8192), 48000);
      expect(reading, name).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency)), name).toBeLessThan(8);
    }
  });

  it("hears fretted notes up to E6", () => {
    const notes = [
      ["F#4", freqFromMidi(66)],
      ["B4", freqFromMidi(71)],
      ["E5", freqFromMidi(76)],
      ["A5", freqFromMidi(81)],
      ["E6", freqFromMidi(88)],
    ] as const;
    expect(PITCH_MAX_HZ).toBeGreaterThanOrEqual(1400);
    for (const [name, frequency] of notes) {
      const reading = detectPitch(decayingHarmonics(frequency, 48000, 8192, 0.008), 48000);
      expect(reading, name).not.toBeNull();
      expect(Math.abs(centsBetween(reading!.frequency, frequency)), name).toBeLessThan(12);
    }
  });

  it("still hears a quiet high E", () => {
    const buffer = tone(329.6276, 48000, 8192, [0.012]);
    const reading = detectPitch(buffer, 48000);
    expect(reading).not.toBeNull();
    expect(Math.abs(centsBetween(reading!.frequency, 329.6276))).toBeLessThan(5);
  });
});

describe("decay hold and in-tune hysteresis", () => {
  it("keeps an in-tune decaying note inside the tuned zone", () => {
    const frequency = 329.6276;
    const signal = decayingHarmonics(frequency, 48000, 48000, 0.006);
    const smoother = new PitchSmoother();
    const lock = new TuneLock();
    let heldInTune = 0;
    for (let offset = 0; offset + 8192 <= signal.length; offset += 2048) {
      const window = signal.subarray(offset, offset + 8192);
      const reading = detectPitch(window, 48000);
      const now = (offset / 48000) * 1000;
      const tracked = smoother.push(reading?.frequency ?? null, reading?.confidence ?? 0, now);
      if (!tracked) continue;
      const cents = centsBetween(tracked.frequency, frequency);
      if (lock.update(cents, now) && Math.abs(cents) < 15) heldInTune++;
    }
    expect(heldInTune).toBeGreaterThan(6);
    expect(lock.inTune).toBe(true);
  });

  it("holds the last good pitch through a short dropout, then clears", () => {
    const smoother = new PitchSmoother();
    expect(smoother.push(246.94, 0.9, 0)?.frequency).toBeCloseTo(246.94, 2);
    expect(smoother.push(null, 0, 400)?.held).toBe(true);
    expect(smoother.push(null, 0, HOLD_MS + 20)).toBeNull();
  });

  it("enters in tune near the target and leaves only after a sustained miss", () => {
    const lock = new TuneLock();
    expect(lock.update(3.2, 0)).toBe(true);
    expect(lock.update(7.2, 40)).toBe(true);
    expect(lock.update(10, 80)).toBe(true);
    expect(lock.update(10, 200)).toBe(true);
    expect(lock.update(10, 400)).toBe(false);
    expect(lock.update(2, 420)).toBe(true);
  });
});
