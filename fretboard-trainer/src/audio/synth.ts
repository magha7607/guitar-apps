export type PluckTone = "clean" | "muted";

/**
 * Karplus-Strong string. Returns samples and the playback rate that corrects the
 * integer delay line, so reference tones land exactly on pitch.
 */
export function renderPluck(freq: number, sampleRate: number, bass: boolean, tone: PluckTone = "clean", random: () => number = Math.random) {
  const muted = tone === "muted";
  const seconds = muted ? 0.35 : bass ? 2.1 : 1.7;
  const len = Math.floor(sampleRate * seconds);
  const out = new Float32Array(len);
  const n = Math.max(4, Math.round(sampleRate / freq + 0.5));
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
  const decay = muted ? Math.pow(0.001, 1 / (freq * 0.3)) : bass ? 0.9965 : 0.995;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = ring[idx];
    const nextIdx = idx + 1 === n ? 0 : idx + 1;
    out[i] = cur;
    ring[idx] = decay * 0.5 * (cur + ring[nextIdx]);
    idx = nextIdx;
  }
  const fade = Math.floor(sampleRate * 0.08);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  // Averaging neighbouring samples shortens the loop by half a sample.
  const actual = sampleRate / (n - 0.5);
  return { samples: out, rate: freq / actual };
}
