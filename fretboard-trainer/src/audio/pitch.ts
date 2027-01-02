export type PitchReading = {
  frequency: number;
  confidence: number;
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export const PITCH_MIN_HZ = 55;
export const PITCH_MAX_HZ = 1400;
export const PITCH_RMS_GATE = 0.0025;

export function freqFromMidi(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function midiFromFreq(frequency: number, a4 = 440): number {
  return 69 + 12 * Math.log2(frequency / a4);
}

export function centsBetween(frequency: number, target: number): number {
  return 1200 * Math.log2(frequency / target);
}

export function noteFromFreq(frequency: number, a4 = 440, flats = false): { name: string; octave: number; midi: number; cents: number } {
  const midiFloat = midiFromFreq(frequency, a4);
  const midi = Math.round(midiFloat);
  const names = flats ? FLAT_NAMES : NOTE_NAMES;
  const pc = ((midi % 12) + 12) % 12;
  return {
    name: names[pc],
    octave: Math.floor(midi / 12) - 1,
    midi,
    cents: (midiFloat - midi) * 100,
  };
}

export function rms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

function yinAt(yin: Float32Array, tau: number): number {
  return tau >= 0 && tau < yin.length ? yin[tau] : 1;
}

function localTau(yin: Float32Array, tau: number, tauMin: number, tauMax: number): number {
  let best = Math.max(tauMin, Math.min(tauMax, tau));
  for (let t = best - 1; t <= best + 1; t++) {
    if (t >= tauMin && t <= tauMax && yin[t] < yin[best]) best = t;
  }
  return best;
}

/** Prefer the fundamental when a strong harmonic or a weak fundamental causes an octave error. */
function correctOctave(yin: Float32Array, found: number, tauMin: number, tauMax: number): number {
  let tau = found;
  const half = localTau(yin, Math.round(tau / 2), tauMin, tauMax);
  if (half >= tauMin && half < tau && yinAt(yin, half) < 0.2 && yinAt(yin, half) + 0.04 < yinAt(yin, tau)) {
    tau = half;
  }
  return tau;
}

/** YIN pitch detector. Uses the cumulative mean normalized difference, not an FFT peak. */
export function detectPitch(buffer: Float32Array, sampleRate: number, minHz = PITCH_MIN_HZ, maxHz = PITCH_MAX_HZ): PitchReading | null {
  if (buffer.length < 512 || rms(buffer) < PITCH_RMS_GATE) return null;
  const half = Math.floor(buffer.length / 2);
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  const tauMax = Math.min(half - 1, Math.ceil(sampleRate / minHz));
  if (tauMax <= tauMin) return null;

  const yin = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const delta = buffer[i] - buffer[i + tau];
      sum += delta * delta;
    }
    yin[tau] = sum;
  }

  yin[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += yin[tau];
    yin[tau] = running === 0 ? 1 : (yin[tau] * tau) / running;
  }

  const threshold = 0.15;
  let tau = tauMin;
  let found = -1;
  while (tau <= tauMax) {
    if (yin[tau] < threshold) {
      while (tau + 1 <= tauMax && yin[tau + 1] < yin[tau]) tau++;
      found = tau;
      break;
    }
    tau++;
  }
  if (found < 0) {
    let best = tauMin;
    for (let i = tauMin + 1; i <= tauMax; i++) if (yin[i] < yin[best]) best = i;
    if (yin[best] > 0.48) return null;
    found = best;
  }

  found = correctOctave(yin, found, tauMin, tauMax);

  const prev = found > 1 ? yin[found - 1] : yin[found];
  const next = found < tauMax ? yin[found + 1] : yin[found];
  const denom = 2 * (2 * yin[found] - next - prev);
  const shift = denom === 0 ? 0 : (next - prev) / denom;
  const period = found + shift;
  if (period <= 0) return null;
  const frequency = sampleRate / period;
  if (frequency < minHz || frequency > maxHz) return null;
  return { frequency, confidence: Math.max(0, Math.min(1, 1 - yin[found])) };
}

export function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
