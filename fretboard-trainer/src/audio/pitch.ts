export type PitchReading = {
  frequency: number;
  confidence: number;
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export const PITCH_MIN_HZ = 55;
export const PITCH_MAX_HZ = 1400;
export const PITCH_RMS_GATE = 0.0006;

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
  return buffer.length ? Math.sqrt(sum / buffer.length) : 0;
}

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

function biquad(type: "low" | "high", cutoff: number, sampleRate: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * Math.min(cutoff, sampleRate * 0.45)) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b1 = type === "low" ? 1 - cos : -(1 + cos);
  const b0 = type === "low" ? b1 / 2 : -b1 / 2;
  return { b0: b0 / a0, b1: b1 / a0, b2: b0 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

function runBiquad(f: Biquad, data: Float64Array) {
  let x1 = data[0], x2 = data[0];
  let y1 = f.b1 < 0 ? 0 : data[0], y2 = y1;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
}

/** Removes DC offset, rumble and hiss so the detector sees the guitar band only. */
function condition(buffer: Float32Array, sampleRate: number): Float64Array {
  let mean = 0;
  for (let i = 0; i < buffer.length; i++) mean += buffer[i];
  mean /= buffer.length;
  const out = new Float64Array(buffer.length);
  for (let i = 0; i < buffer.length; i++) out[i] = buffer[i] - mean;
  runBiquad(biquad("high", 45, sampleRate), out);
  runBiquad(biquad("low", 2400, sampleRate, 0.54), out);
  runBiquad(biquad("low", 2400, sampleRate, 1.31), out);
  return out;
}

function nsdfAt(x: Float64Array, lag: number, window: number): number {
  let corr = 0;
  let energy = 0;
  for (let i = 0; i < window; i++) {
    const a = x[i];
    const b = x[i + lag];
    corr += a * b;
    energy += a * a + b * b;
  }
  return energy > 0 ? (2 * corr) / energy : 0;
}

function parabola(left: number, mid: number, right: number): { shift: number; value: number } {
  const denom = left - 2 * mid + right;
  if (denom >= 0) return { shift: 0, value: mid };
  const shift = Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / denom));
  return { shift, value: mid - 0.25 * (left - right) * shift };
}

/** Finds the correlation peak near `guess` on the full-rate signal. */
function refinePeak(x: Float64Array, guess: number, radius: number, window: number): { lag: number; value: number } {
  const center = Math.round(guess);
  const lo = Math.max(2, center - radius);
  const hi = center + radius;
  const values: number[] = [];
  let best = 0;
  for (let lag = lo - 1; lag <= hi + 1; lag++) {
    values.push(nsdfAt(x, lag, window));
    if (lag >= lo && lag <= hi && values[values.length - 1] > (values[best] ?? -2)) best = values.length - 1;
  }
  if (best === 0) best = 1;
  const fit = parabola(values[best - 1], values[best], values[best + 1]);
  return { lag: lo - 1 + best + fit.shift, value: fit.value };
}

/** Hann-windowed Goertzel power at one frequency. */
function partialPower(x: Float64Array, rate: number, frequency: number): number {
  const n = Math.min(x.length, Math.round(rate * 0.14));
  const start = x.length - n;
  const coeff = 2 * Math.cos((2 * Math.PI * frequency) / rate);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    const s0 = x[start + i] * w + coeff * s1 - s2;
    s2 = s1; s1 = s0;
  }
  return Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2);
}

/**
 * McLeod pitch method: normalized square difference on a decimated, band-limited signal.
 * The first peak close to the strongest one is the period, which keeps noisy high strings
 * from dropping an octave. The period is then refined across many cycles for precision.
 * `prior` (Hz) is the pitch currently being tracked; it breaks ties in its favor.
 */
export function detectPitch(
  buffer: Float32Array,
  sampleRate: number,
  minHz = PITCH_MIN_HZ,
  maxHz = PITCH_MAX_HZ,
  prior: number | null = null,
): PitchReading | null {
  if (buffer.length < 512 || !(sampleRate > 0)) return null;
  const conditioned = condition(buffer, sampleRate);
  const settle = Math.min(Math.floor(sampleRate * 0.012), buffer.length >> 3);
  const x = conditioned.subarray(settle);
  let energy = 0;
  for (let i = 0; i < x.length; i++) energy += x[i] * x[i];
  if (Math.sqrt(energy / x.length) < PITCH_RMS_GATE) return null;

  const factor = Math.max(1, Math.round(sampleRate / 12000));
  const rate = sampleRate / factor;
  const d = new Float64Array(Math.floor(x.length / factor));
  for (let i = 0; i < d.length; i++) d[i] = x[i * factor];

  const tauMin = Math.max(2, Math.floor(rate / maxHz));
  const tauMax = Math.min(Math.floor(d.length / 2) - 2, Math.ceil(rate / minHz));
  if (tauMax <= tauMin + 2) return null;
  const window = Math.min(d.length - tauMax - 2, Math.round(rate * 0.07));

  const nsdf = new Float64Array(tauMax + 2);
  for (let lag = 1; lag <= tauMax + 1; lag++) nsdf[lag] = nsdfAt(d, lag, window);

  // One key maximum per positive lobe after the first zero crossing.
  const peaks: { lag: number; value: number }[] = [];
  let lag = 1;
  while (lag <= tauMax && nsdf[lag] > 0) lag++;
  while (lag <= tauMax) {
    if (nsdf[lag] <= 0) { lag++; continue; }
    let top = lag;
    while (lag <= tauMax && nsdf[lag] > 0) {
      if (nsdf[lag] > nsdf[top]) top = lag;
      lag++;
    }
    if (top >= tauMin - 1 && nsdf[top] >= nsdf[top - 1] && nsdf[top] >= nsdf[top + 1]) {
      const fit = parabola(nsdf[top - 1], nsdf[top], nsdf[top + 1]);
      peaks.push({ lag: top + fit.shift, value: Math.min(1, fit.value) });
    }
  }
  if (!peaks.length) return null;
  const strongest = Math.max(...peaks.map((p) => p.value));
  if (strongest < 0.6) return null;

  // Start from the earliest strong peak, so noise and hum cannot pull the pitch down.
  let chosen = peaks.find((p) => p.value >= strongest - 0.2) ?? peaks[0];

  // A weak fundamental makes the half period look convincing. The octave below is real
  // only when several of its odd partials (1x, 3x, 5x) carry energy together.
  // One stray tone, such as mains hum, lights up just one of them.
  for (let pass = 0; pass < 2; pass++) {
    const f = rate / chosen.lag;
    const next = peaks.find((p) => Math.abs(p.lag / (chosen.lag * 2) - 1) < 0.05);
    if (!next || rate / next.lag < minHz || next.value < chosen.value + 0.004) break;
    const low = rate / next.lag;
    const main = partialPower(d, rate, f) + partialPower(d, rate, 2 * f);
    const odd = [1, 3, 5].map((k) => partialPower(d, rate, low * k)).sort((p, q) => q - p);
    const floor = (partialPower(d, rate, low * 1.5) + partialPower(d, rate, low * 2.5)) / 2;
    if (main > 0 && odd[1] > Math.max(main * 0.0015, floor * 4) && odd[0] + odd[1] > main * 0.006) chosen = next;
    else break;
  }
  if (prior) {
    const priorLag = rate / prior;
    const near = peaks.find((p) => Math.abs(p.lag / priorLag - 1) < 0.04);
    if (near && near !== chosen && near.value >= strongest - 0.3) chosen = near;
  }

  const coarse = chosen.lag * factor;
  const fullWindow = Math.min(x.length - Math.ceil(coarse) - factor * 3 - 4, Math.round(sampleRate * 0.06));
  let period = refinePeak(x, coarse, factor + 2, fullWindow).lag;
  let cycles = 1;
  const maxLag = Math.min(x.length - fullWindow - 8, Math.round(sampleRate * 0.06));
  while (cycles < 16) {
    const next = Math.min(cycles * 2, Math.floor(maxLag / period));
    if (next <= cycles) break;
    const radius = Math.max(3, Math.min(Math.round(period * 0.2), 6));
    const peak = refinePeak(x, period * next, radius, fullWindow);
    if (peak.value < 0.4) break;
    period = peak.lag / next;
    cycles = next;
  }

  const frequency = sampleRate / period;
  if (frequency < minHz || frequency > maxHz) return null;
  return { frequency, confidence: Math.max(0, Math.min(1, chosen.value)) };
}


export function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
