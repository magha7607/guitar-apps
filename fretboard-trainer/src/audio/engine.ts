import { freqOf } from "../music/theory";
import { renderPluck, renderReference } from "./synth";

type AudioCtorType = typeof AudioContext;

let ctx: AudioContext | null = null;
let noteGain: GainNode | null = null;
let clickGain: GainNode | null = null;
let noteVolume = 0.9;
let clickVolume = 0.7;
let reference: AudioBufferSourceNode | null = null;
const pluckCache = new Map<string, { buffer: AudioBuffer; rate: number }>();
const CACHE_LIMIT = 48;

function AudioCtor(): AudioCtorType | null {
  const w = window as Window & { AudioContext?: AudioCtorType; webkitAudioContext?: AudioCtorType };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function getAudioContext(): AudioContext | null {
  try {
    const Ctor = AudioCtor();
    if (!Ctor) return null;
    if (!ctx || ctx.state === "closed") {
      ctx = new Ctor();
      pluckCache.clear();
      // A gentle limiter keeps six-string strums from clipping.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 6;
      limiter.connect(ctx.destination);
      noteGain = ctx.createGain();
      noteGain.gain.value = noteVolume;
      noteGain.connect(limiter);
      clickGain = ctx.createGain();
      clickGain.gain.value = clickVolume;
      clickGain.connect(limiter);
    }
    // iOS reports "interrupted" after a call or app switch.
    if (ctx.state !== "running") ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

export function setNoteVolume(value: number) {
  noteVolume = value;
  if (noteGain) noteGain.gain.value = value;
}

export function setClickVolume(value: number) {
  clickVolume = value;
  if (clickGain) clickGain.gain.value = value;
}

function toBuffer(audio: AudioContext, samples: Float32Array): AudioBuffer {
  const buf = audio.createBuffer(1, samples.length, audio.sampleRate);
  buf.getChannelData(0).set(samples);
  return buf;
}

/** Karplus-Strong note with a gentle body resonance. `delay` is in seconds. */
export function pluck(stringIndex: number, fret: number, delay = 0) {
  pluckHz(freqOf(stringIndex, fret), stringIndex < 2, delay);
}

export function pluckHz(freq: number, bass = false, delay = 0) {
  const audio = getAudioContext();
  if (!audio || !noteGain) return;
  const key = `${freq.toFixed(2)}:${bass ? 1 : 0}`;
  let entry = pluckCache.get(key);
  if (!entry) {
    const { samples, playbackRate } = renderPluck(freq, audio.sampleRate, bass);
    entry = { buffer: toBuffer(audio, samples), rate: playbackRate };
    if (pluckCache.size >= CACHE_LIMIT) pluckCache.delete(pluckCache.keys().next().value!);
    pluckCache.set(key, entry);
  }
  const src = audio.createBufferSource();
  src.buffer = entry.buffer;
  src.playbackRate.value = entry.rate;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = bass ? 2800 : 4200;
  filter.Q.value = 0.7;
  const body = audio.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 180;
  body.gain.value = 2.5;
  src.connect(filter);
  filter.connect(body);
  body.connect(noteGain);
  src.onended = () => body.disconnect();
  src.start(audio.currentTime + delay);
}

/** Strums a chord shape, low string first unless `up` is set. */
export function strum(frets: (number | null)[], gap = 0.036, up = false) {
  const order = frets.map((fret, s) => ({ fret, s })).filter((n): n is { fret: number; s: number } => n.fret != null);
  if (up) order.reverse();
  (up ? order.slice(0, 4) : order).forEach((n, i) => pluck(n.s, n.fret, i * gap));
}

export function stopReference() {
  try {
    reference?.stop();
  } catch {
    // Already stopped.
  }
  reference = null;
}

/** Plays an exactly tuned reference tone for tuning by ear. */
export function playReference(freq: number) {
  const audio = getAudioContext();
  if (!audio || !noteGain) return;
  stopReference();
  const src = audio.createBufferSource();
  src.buffer = toBuffer(audio, renderReference(freq, audio.sampleRate));
  src.connect(noteGain);
  src.onended = () => {
    src.disconnect();
    if (reference === src) reference = null;
  };
  src.start();
  reference = src;
}

export function clickAt(time: number, accent: boolean, soft = false) {
  const audio = getAudioContext();
  if (!audio || !clickGain) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = "square";
  osc.frequency.value = accent ? 1680 : soft ? 800 : 1040;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(accent ? 0.55 : soft ? 0.14 : 0.32, time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(g);
  g.connect(clickGain);
  osc.onended = () => g.disconnect();
  osc.start(time);
  osc.stop(time + 0.06);
}

export function playFeedback(ok: boolean) {
  const audio = getAudioContext();
  if (!audio || !noteGain) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = "sine";
  osc.frequency.value = ok ? 660 : 220;
  const t = audio.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  osc.connect(g);
  g.connect(noteGain);
  osc.onended = () => g.disconnect();
  osc.start(t);
  osc.stop(t + 0.2);
}
