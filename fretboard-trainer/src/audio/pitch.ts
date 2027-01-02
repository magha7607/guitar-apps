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
  return Math.sqrt(sum / buffer.length);
}

export type PitchHints = {
  /** Pitch currently being tracked. Breaks ties between octave candidates. */
  prior?: number | null;
  /** Open-string frequencies of the active tuning. Breaks ties between octave candidates. */
  targets?: readonly number[];
  /** Minimum RMS level. */
  gate?: number;
};

type Biquad = { b0: number; b1: number; b2: number; a1: number; a2: number };

function biquad(kind: "low" | "high", hz: number, sampleRate: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b1 = kind === "low" ? 1 - cos : -(1 + cos);
  const b0 = kind === "low" ? b1 / 2 : (1 + cos) / 2;
  return { b0: b0 / a0, b1: b1 / a0, b2: b0 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

function runBiquad(data: Float64Array, f: Biquad) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    data[i] = y;
  }
}

function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

function pow2(n: number) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** YIN squared difference d(tau) over a fixed window, computed with one FFT cross-correlation. */
function difference(x: Float64Array, window: number, tauMax: number): Float64Array {
  const size = pow2(window + tauMax + 1);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  // Pack the window in the real part and the full signal in the imaginary part.
  for (let i = 0; i < window; i++) re[i] = x[i];
  const total = Math.min(x.length, window + tauMax);
  for (let i = 0; i < total; i++) im[i] = x[i];
  fft(re, im);
  const cr = new Float64Array(size);
  const ci = new Float64Array(size);
  for (let k = 0; k < size; k++) {
    const m = (size - k) & (size - 1);
    const ar = (re[k] + re[m]) / 2, ai = (im[k] - im[m]) / 2;
    const br = (im[k] + im[m]) / 2, bi = (re[m] - re[k]) / 2;
    cr[k] = ar * br + ai * bi;
    ci[k] = ar * bi - ai * br;
  }
  fft(cr, ci, true);
  const energy = new Float64Array(total + 1);
  for (let i = 0; i < total; i++) energy[i + 1] = energy[i] + x[i] * x[i];
  const d = new Float64Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    d[tau] = Math.max(0, energy[window] + energy[tau + window] - energy[tau] - (2 * cr[tau]) / size);
  }
  return d;
}

function parabolic(values: Float64Array, i: number): { shift: number; value: number } {
  if (i <= 0 || i >= values.length - 1) return { shift: 0, value: values[i] };
  const a = values[i - 1], b = values[i], c = values[i + 1];
  const denom = a - 2 * b + c;
  if (denom <= 0) return { shift: 0, value: b };
  const shift = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom));
  return { shift, value: Math.max(0, b - 0.25 * (a - c) * shift) };
}

type Spectrum = { mag: Float64Array; binHz: number; peak: number; floor: number };

function spectrumOf(x: Float64Array, sampleRate: number): Spectrum {
  const size = pow2(x.length * 2);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < x.length; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1)));
  fft(re, im);
  const mag = new Float64Array(size / 2);
  let peak = 0;
  for (let i = 0; i < mag.length; i++) {
    mag[i] = Math.hypot(re[i], im[i]);
    if (mag[i] > peak) peak = mag[i];
  }
  const binHz = sampleRate / size;
  const band = Array.from(mag.subarray(Math.floor(60 / binHz), Math.min(mag.length, Math.floor(2000 / binHz)))).sort((a, b) => a - b);
  return { mag, binHz, peak: peak || 1, floor: band[Math.floor(band.length / 2)] || 0 };
}

/** Magnitude of a spectral peak near hz, or 0 when there is no distinct peak above its surroundings. */
function partial(spec: Spectrum, hz: number, spacing: number): number {
  const center = hz / spec.binHz;
  const reach = Math.max(2, Math.ceil((hz * 0.02) / spec.binHz));
  const lo = Math.max(2, Math.floor(center - reach));
  const hi = Math.min(spec.mag.length - 3, Math.ceil(center + reach));
  let best = 0, at = -1;
  for (let i = lo; i <= hi; i++) {
    const v = spec.mag[i];
    if (v >= spec.mag[i - 1] && v >= spec.mag[i + 1] && v > best) { best = v; at = i; }
  }
  if (at < 0 || best < spec.floor * 4) return 0;
  const side = Math.max(reach + 3, Math.round((spacing * 0.5) / spec.binHz));
  const around = Math.max(spec.mag[Math.max(0, at - side)], spec.mag[Math.min(spec.mag.length - 1, at + side)]);
  return best > around * 2.5 ? best : 0;
}

/** Evidence in the partials of f that a pitch `divisor` times higher cannot explain. */
function oddEvidence(spec: Spectrum, f: number, divisor: number) {
  const count = divisor === 2 ? 6 : divisor * 3;
  let hits = 0, oddSlots = 0, oddMax = 0, evenMax = 0;
  for (let n = 1; n <= count; n++) {
    const hz = f * n;
    if (hz > 2400) break;
    const v = partial(spec, hz, f) / spec.peak;
    if (n % divisor === 0) {
      evenMax = Math.max(evenMax, v);
    } else {
      oddSlots++;
      oddMax = Math.max(oddMax, v);
      if (v > 0.03) hits++;
    }
  }
  return {
    hits,
    coverage: oddSlots ? hits / oddSlots : 0,
    oddMax,
    evenMax,
  };
}

/** Fundamental estimated from the strongest spectral partials. Steadier than YIN in heavy noise. */
function spectralPitch(spec: Spectrum, f: number): number | null {
  let sum = 0, weight = 0;
  for (let n = 1; n <= 6; n++) {
    const hz = f * n;
    if (hz > 2200) break;
    const center = hz / spec.binHz;
    const reach = Math.max(2, Math.ceil((hz * 0.025) / spec.binHz));
    let best = -1;
    for (let i = Math.max(2, Math.floor(center - reach)); i <= Math.min(spec.mag.length - 3, Math.ceil(center + reach)); i++) {
      const v = spec.mag[i];
      if (v >= spec.mag[i - 1] && v > spec.mag[i + 1] && (best < 0 || v > spec.mag[best])) best = i;
    }
    if (best < 0 || spec.mag[best] < spec.floor * 6 || spec.mag[best] < spec.peak * 0.15) continue;
    const a = Math.log(spec.mag[best - 1] + 1e-12), b = Math.log(spec.mag[best] + 1e-12), c = Math.log(spec.mag[best + 1] + 1e-12);
    const denom = a - 2 * b + c;
    const shift = denom < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0;
    const w = spec.mag[best] * spec.mag[best] * Math.min(n, 3);
    sum += (((best + shift) * spec.binHz) / n) * w;
    weight += w;
  }
  return weight ? sum / weight : null;
}

function near(f: number, target: number, cents: number) {
  return Math.abs(centsBetween(f, target)) <= cents;
}

function nearTarget(f: number, hints: PitchHints) {
  return (hints.targets ?? []).some((t) => near(f, t, 150));
}

type Dip = { tau: number; value: number };

/**
 * Pitch detector for plucked strings. Band-limits the signal, finds period candidates with an
 * FFT-accelerated YIN, resolves octave ambiguity with spectral evidence, then refines the period.
 */
export function detectPitch(
  buffer: Float32Array,
  sampleRate: number,
  minHz = PITCH_MIN_HZ,
  maxHz = PITCH_MAX_HZ,
  hints: PitchHints = {},
): PitchReading | null {
  if (buffer.length < 512) return null;
  const gate = hints.gate ?? PITCH_RMS_GATE;

  let mean = 0;
  for (let i = 0; i < buffer.length; i++) mean += buffer[i];
  mean /= buffer.length;
  const raw = new Float64Array(buffer.length);
  for (let i = 0; i < buffer.length; i++) raw[i] = buffer[i] - mean;

  // Remove rumble and handling noise, then band-limit before decimating.
  const hp = biquad("high", Math.min(45, minHz * 0.8), sampleRate);
  runBiquad(raw, hp);
  runBiquad(raw, hp);
  const factor = Math.max(1, Math.floor(sampleRate / 11000));
  const rate = sampleRate / factor;
  const cutoff = Math.min(2600, rate * 0.4);
  const lp = biquad("low", cutoff, sampleRate);
  runBiquad(raw, lp);
  runBiquad(raw, lp);

  const skip = Math.min(Math.floor(sampleRate * 0.008), Math.floor(buffer.length / 8));
  const length = Math.floor((buffer.length - skip) / factor);
  const x = new Float64Array(length);
  let power = 0;
  for (let i = 0; i < length; i++) {
    x[i] = raw[skip + i * factor];
    power += x[i] * x[i];
  }
  if (Math.sqrt(power / length) < gate) return null;

  const tauMin = Math.max(2, Math.floor(rate / maxHz));
  const tauMax = Math.min(Math.floor(length / 2) - 2, Math.ceil(rate / minHz) + 2);
  if (tauMax <= tauMin + 2) return null;
  const window = Math.min(length - tauMax - 1, Math.max(tauMax, Math.round(rate * 0.06)));
  // Analyse the most recent samples so the reading follows the peg.
  const recent = x.subarray(length - (window + tauMax + 1));
  const d = difference(recent, window, tauMax);

  const yin = new Float64Array(tauMax + 1);
  yin[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    yin[tau] = running === 0 ? 1 : (d[tau] * tau) / running;
  }

  const dips: Dip[] = [];
  for (let tau = Math.max(2, tauMin - 1); tau < tauMax; tau++) {
    if (yin[tau] < yin[tau - 1] && yin[tau] <= yin[tau + 1]) {
      const p = parabolic(yin, tau);
      const at = tau + p.shift;
      if (rate / at >= minHz * 0.98 && rate / at <= maxHz * 1.02) dips.push({ tau: at, value: p.value });
    }
  }
  if (!dips.length) return null;
  let global = dips[0];
  for (const dip of dips) if (dip.value < global.value) global = dip;
  if (global.value > 0.6) return null;

  // The shortest period that explains the signal nearly as well as the best one.
  const limit = Math.max(0.12, global.value + 0.08 + global.value * 0.25);
  let chosen = dips.find((dip) => dip.value <= limit) ?? global;

  const dipNear = (tau: number): Dip | null => {
    let best: Dip | null = null;
    for (const dip of dips) {
      if (Math.abs(dip.tau - tau) <= Math.max(1.5, tau * 0.03) && (!best || dip.value < best.value)) best = dip;
    }
    return best;
  };

  const spec = spectrumOf(x, rate);
  const prior = hints.prior ?? null;
  const isPrior = (hz: number) => prior != null && near(hz, prior, 70);
  let f = rate / chosen.tau;
  const take = (dip: Dip) => {
    chosen = dip;
    f = rate / dip.tau;
  };

  const favoured = (hz: number) => isPrior(hz) || (nearTarget(hz, hints) && !nearTarget(f, hints));

  // Decide whether `lower` is a real fundamental or a sub-harmonic of `lower * div`.
  const lowerIsReal = (lower: number, div: number, bias: number): boolean => {
    const ev = oddEvidence(spec, lower, div);
    if (ev.evenMax === 0) return ev.hits > 0;
    if (ev.hits === 0) return false;
    // A plucked string with a weak fundamental still shows several odd partials.
    // Hum or a ringing neighbour string usually shows one or two weak ones.
    const strength = ev.oddMax / ev.evenMax;
    // Small microphones roll off the lowest fundamentals, so lean toward them there.
    const rolloff = lower < 130 ? 0.1 : 0;
    let score = ev.coverage * 1.1 + Math.min(strength, 1) * 0.8 + bias + rolloff;
    if (ev.hits === 1) score -= 0.2;
    return score >= 0.8;
  };

  // Too high: a dominant second or third partial hid the fundamental.
  let lowered = false;
  if (!isPrior(f)) {
    for (const mult of [2, 3]) {
      const lower = f / mult;
      if (lower < minHz) break;
      const dip = dipNear(chosen.tau * mult);
      if (!dip || dip.value > chosen.value + 0.03) continue;
      const bias = isPrior(lower) ? 0.5 : favoured(lower) ? 0.3 : nearTarget(f, hints) && !nearTarget(lower, hints) ? -0.3 : 0;
      if (lowerIsReal(lower, mult, bias)) {
        take(dip);
        lowered = true;
        break;
      }
    }
  }

  // Too low: hum, rumble, or a ringing neighbour string produced a sub-octave.
  if (!lowered && !isPrior(f)) {
    for (const div of [4, 3, 2]) {
      const higher = f * div;
      if (higher > maxHz) continue;
      const dip = dipNear(chosen.tau / div);
      if (!dip || dip.value > 0.7) continue;
      const ev = oddEvidence(spec, f, div);
      if (ev.evenMax < 0.5) continue;
      const bias = isPrior(higher) ? -0.5 : favoured(higher) ? -0.3 : nearTarget(f, hints) && !nearTarget(higher, hints) ? 0.3 : 0;
      if (!lowerIsReal(f, div, bias)) {
        take(dip);
        break;
      }
    }
  }

  if (chosen.value > 0.4 && global.value > 0.4 && !isPrior(f)) return null;

  // Refine over several periods to average out noise.
  let period = chosen.tau;
  const multiples = Math.max(1, Math.min(8, Math.floor((tauMax - 2) / period)));
  for (let k = 2; k <= multiples; k++) {
    const guess = Math.round(period * k);
    let best = guess;
    for (let t = guess - 2; t <= guess + 2; t++) if (t > 1 && t < tauMax && d[t] < d[best]) best = t;
    if (best <= 1 || best >= tauMax) break;
    const refined = (best + parabolic(d, best).shift) / k;
    if (Math.abs(refined - period) / period > 0.01) break;
    period = refined;
  }

  let frequency = rate / period;
  if (chosen.value > 0.15) {
    const spectral = spectralPitch(spec, frequency);
    if (spectral != null && near(spectral, frequency, 60)) frequency = spectral;
    else if (chosen.value > 0.3 && !isPrior(frequency)) return null;
  }
  if (frequency < minHz || frequency > maxHz) return null;
  return { frequency, confidence: Math.max(0, Math.min(1, 1 - Math.min(chosen.value, global.value + 0.15))) };
}

export function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
