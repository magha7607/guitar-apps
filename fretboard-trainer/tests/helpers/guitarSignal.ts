/** Deterministic synthetic guitar plucks for tuner tests. */

export function seeded(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export type PluckOptions = {
  frequency: number;
  sampleRate?: number;
  seconds?: number;
  /** Amplitude of each partial, fundamental first. */
  partials?: number[];
  /** Peak-ish output level. */
  level?: number;
  /** Seconds for the fundamental to fall to 1/e. */
  decay?: number;
  /** Extra decay per partial number. */
  brightnessLoss?: number;
  /** Stiffness coefficient B: partial n sits at n*f*sqrt(1+B*n*n). */
  inharmonicity?: number;
  /** RMS of added white noise, relative to the pluck level. */
  noise?: number;
  /** Mains hum amplitude relative to the pluck level. */
  hum?: number;
  /** Low-frequency rumble relative to the pluck level. */
  rumble?: number;
  /** Amplitude of a second, sympathetic string relative to the pluck level. */
  sympathetic?: { frequency: number; amount: number };
  /** Initial sharpness of the attack in cents, settling over ~80 ms. */
  attackCents?: number;
  /** Soft-clip drive, like an overdriven amp. */
  drive?: number;
  seed?: number;
};

export const SPECTRA: Record<string, number[]> = {
  balanced: [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12, 0.08],
  weakFundamental: [0.15, 1, 0.8, 0.6, 0.4, 0.3, 0.2, 0.12],
  dominantOctave: [0.2, 1, 0.12, 0.6, 0.08, 0.3, 0.05, 0.15],
  dominantTwelfth: [0.3, 0.25, 1, 0.2, 0.15, 0.5, 0.1, 0.08],
  bright: [0.5, 0.8, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3],
  mellow: [1, 0.25, 0.08, 0.03],
};

export function pluckSignal(options: PluckOptions): Float32Array {
  const {
    frequency,
    sampleRate = 48000,
    seconds = 2,
    partials = SPECTRA.balanced,
    level = 0.2,
    decay = 1.2,
    brightnessLoss = 0.35,
    inharmonicity = 0.00005,
    noise = 0.02,
    hum = 0,
    rumble = 0,
    sympathetic,
    attackCents = 0,
    drive = 0,
    seed = 1,
  } = options;
  const rand = seeded(seed);
  const length = Math.floor(sampleRate * seconds);
  const out = new Float32Array(length);
  const norm = Math.sqrt(partials.reduce((sum, a) => sum + a * a, 0)) || 1;

  partials.forEach((amp, index) => {
    const n = index + 1;
    const hz = frequency * n * Math.sqrt(1 + inharmonicity * n * n);
    if (hz > sampleRate * 0.45) return;
    const rate = (1 + brightnessLoss * index) / decay;
    const fall = Math.exp(-rate / sampleRate);
    let env = (amp / norm) * level;
    let phase = rand() * Math.PI * 2;
    const step = (2 * Math.PI * hz) / sampleRate;
    if (attackCents) {
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const bend = t < 0.6 ? Math.pow(2, (attackCents * Math.exp(-t / 0.08)) / 1200) : 1;
        phase += step * bend;
        out[i] += env * Math.sin(phase);
        env *= fall;
      }
      return;
    }
    // Rotating phasor keeps long signals cheap to generate.
    let re = Math.cos(phase);
    let im = Math.sin(phase);
    const cr = Math.cos(step);
    const ci = Math.sin(step);
    for (let i = 0; i < length; i++) {
      out[i] += env * im;
      const next = re * cr - im * ci;
      im = re * ci + im * cr;
      re = next;
      env *= fall;
    }
  });

  const attack = Math.floor(sampleRate * 0.004);
  for (let i = 0; i < attack && i < length; i++) out[i] *= i / attack;
  const burst = Math.floor(sampleRate * 0.02);
  for (let i = 0; i < burst && i < length; i++) out[i] += (rand() * 2 - 1) * level * 0.5 * (1 - i / burst);

  if (sympathetic) {
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const w = 2 * Math.PI * sympathetic.frequency * t;
      out[i] += sympathetic.amount * level * Math.exp(-t / 1.5) * (Math.sin(w) + 0.6 * Math.sin(2 * w) + 0.3 * Math.sin(3 * w)) * 0.8;
    }
  }
  if (drive) {
    for (let i = 0; i < length; i++) out[i] = (Math.tanh((out[i] / level) * drive) / Math.tanh(drive)) * level;
  }
  let brown = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const white = (rand() + rand() + rand() - 1.5) * 2; // unit variance
    brown = brown * 0.995 + white * 0.1;
    out[i] += white * noise * level + brown * rumble * level;
    if (hum) out[i] += hum * level * (Math.sin(2 * Math.PI * 60 * t) + 0.5 * Math.sin(2 * Math.PI * 120 * t));
  }
  return out;
}

export function noiseSignal(seconds: number, level: number, sampleRate = 48000, seed = 7): Float32Array {
  const rand = seeded(seed);
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < out.length; i++) out[i] = (rand() + rand() + rand() - 1.5) * 2 * level;
  return out;
}
