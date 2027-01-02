/** Deterministic synthesized guitar signals for tuner tests. */

export function seeded(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export type PluckOptions = {
  frequency: number;
  sampleRate?: number;
  seconds?: number;
  /** Peak amplitude of the summed partials at the attack. */
  level?: number;
  /** Relative amplitude of each partial, fundamental first. */
  partials?: number[];
  /** Seconds for the fundamental to fall by 1/e. */
  sustain?: number;
  /** Inharmonicity coefficient B. */
  stiffness?: number;
  /** RMS of the background noise. */
  noise?: number;
  /** Amplitude of 60 Hz mains hum. */
  hum?: number;
  /** Initial sharpness of the attack, in cents. */
  attackCents?: number;
  /** A second string ringing sympathetically. */
  sympathetic?: { frequency: number; level: number };
  seed?: number;
};

export const WOUND = [0.35, 1, 0.8, 0.5, 0.35, 0.25, 0.15, 0.1];
export const PLAIN = [1, 0.55, 0.4, 0.22, 0.15, 0.1, 0.06];
export const BRIGHT = [0.5, 1, 0.7, 0.5, 0.3, 0.2, 0.12];
export const WEAK_FUNDAMENTAL = [0.12, 1, 0.6, 0.45, 0.3, 0.2, 0.1];

export function noiseSignal(length: number, rms: number, seed = 7): Float32Array {
  const rand = seeded(seed);
  const out = new Float32Array(length);
  let low = 0;
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    low = low * 0.9 + white * 0.1;
    // Mix of hiss and low room rumble, roughly unit RMS.
    out[i] = (white * 1.2 + low * 5) * rms;
  }
  return out;
}

export function pluckSignal(options: PluckOptions): Float32Array {
  const {
    frequency,
    sampleRate = 48000,
    seconds = 2,
    level = 0.1,
    partials = PLAIN,
    sustain = 1.2,
    stiffness = 0.00008,
    noise = 0.0005,
    hum = 0,
    attackCents = 8,
    sympathetic,
    seed = 11,
  } = options;
  const length = Math.floor(sampleRate * seconds);
  const rand = seeded(seed + Math.round(frequency));
  const out = noiseSignal(length, noise, seed);
  const total = partials.reduce((a, b) => a + b, 0);
  const norm = Math.sqrt(1 + stiffness);
  partials.forEach((amp, index) => {
    const k = index + 1;
    const f = (frequency * k * Math.sqrt(1 + stiffness * k * k)) / norm;
    if (f > sampleRate / 2.5) return;
    const decay = Math.exp(-(1 + 0.45 * index) / (sustain * sampleRate));
    let env = (amp / total) * level * 1.6;
    let phase = rand() * Math.PI * 2;
    const step = (2 * Math.PI * f) / sampleRate;
    const settle = Math.exp(-1 / (0.06 * sampleRate));
    let glide = (attackCents / 1200) * Math.LN2;
    for (let i = 0; i < length; i++) {
      out[i] += env * Math.sin(phase);
      phase += step * (1 + glide);
      env *= decay;
      glide *= settle;
    }
  });
  const attack = Math.floor(sampleRate * 0.02);
  for (let i = 0; i < attack; i++) out[i] += (rand() * 2 - 1) * level * 0.4 * (1 - i / attack);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    if (hum) out[i] += hum * (Math.sin(2 * Math.PI * 60 * t) + 0.5 * Math.sin(2 * Math.PI * 120 * t));
    if (sympathetic) {
      const w = 2 * Math.PI * sympathetic.frequency * t;
      out[i] += sympathetic.level * (Math.sin(w) + 0.6 * Math.sin(2 * w));
    }
  }
  return out;
}
