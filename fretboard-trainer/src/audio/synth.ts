/**
 * Karplus-Strong pluck. The loop length is a whole number of samples, so the caller
 * corrects the remaining pitch error with `playbackRate`.
 */
export function renderPluck(freq: number, sampleRate: number, bass = false, random: () => number = Math.random) {
  const seconds = bass ? 2.1 : 1.7;
  const len = Math.floor(sampleRate * seconds);
  const out = new Float32Array(len);
  const n = Math.max(2, Math.round(sampleRate / freq + 0.5));
  // The two-point average advances the loop by half a sample.
  const actual = sampleRate / (n - 0.5);
  const ring = new Float32Array(n);
  let prev = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) {
    prev = prev * 0.35 + (random() * 2 - 1) * 0.65;
    ring[i] = prev;
    mean += prev;
  }
  mean /= n;
  for (let i = 0; i < n; i++) ring[i] -= mean;
  const decay = bass ? 0.9965 : 0.995;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const next = idx + 1 === n ? 0 : idx + 1;
    const cur = ring[idx];
    out[i] = cur;
    ring[idx] = decay * 0.5 * (cur + ring[next]);
    idx = next;
  }
  const fade = Math.floor(sampleRate * 0.08);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  return { samples: out, playbackRate: freq / actual };
}

/** Exactly tuned reference tone with a few soft harmonics. */
export function renderReference(freq: number, sampleRate: number, seconds = 2.4): Float32Array {
  const len = Math.floor(sampleRate * seconds);
  const out = new Float32Array(len);
  const partials = [1, 0.6, 0.35, 0.2, 0.1];
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (let k = 0; k < partials.length; k++) {
      v += partials[k] * Math.exp(-t * (0.8 + k * 0.5)) * Math.sin(2 * Math.PI * freq * (k + 1) * t);
    }
    const edge = Math.min(1, t / 0.01, (seconds - t) / 0.15);
    out[i] = v * 0.22 * Math.max(0, edge);
  }
  return out;
}
