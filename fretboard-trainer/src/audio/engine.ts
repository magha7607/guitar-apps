import { freqOf } from "../music/theory";
import { renderPluck, type PluckTone } from "./synth";

type AudioCtorType = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noteGain: GainNode | null = null;
let clickGain: GainNode | null = null;
let noteVolume = 0.9;
let clickVolume = 0.7;

const CACHE_LIMIT = 48;
const cache = new Map<string, { buffer: AudioBuffer; rate: number }>();
const voices = new Set<AudioBufferSourceNode>();

function AudioCtor(): AudioCtorType | null {
  const w = window as Window & { AudioContext?: AudioCtorType; webkitAudioContext?: AudioCtorType };
  return w.AudioContext || w.webkitAudioContext || null;
}

export function getAudioContext(): AudioContext | null {
  try {
    const Ctor = AudioCtor();
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 1;
      // Keeps full chords from clipping.
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 8;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.2;
      master.connect(limiter);
      limiter.connect(ctx.destination);
      noteGain = ctx.createGain();
      noteGain.gain.value = noteVolume;
      noteGain.connect(master);
      clickGain = ctx.createGain();
      clickGain.gain.value = clickVolume;
      clickGain.connect(master);
    }
    // iOS reports "interrupted" after a call or a trip to the background.
    if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => undefined);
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

/** Improved Karplus-Strong: filtered excitation, longer bass decay, gentle body resonance. */
export function pluck(stringIndex: number, fret: number) {
  pluckHz(freqOf(stringIndex, fret), stringIndex < 2);
}

export type PluckOptions = {
  /** Seconds from now. */
  delay?: number;
  gain?: number;
  tone?: PluckTone;
  /** Semitones to bend up after the attack. */
  bend?: number;
  /** Release the bend back to the fretted pitch. */
  release?: boolean;
  /** Cut the note off after this many seconds. */
  length?: number;
  vibrato?: boolean;
};

function bufferFor(audio: AudioContext, freq: number, bass: boolean, tone: PluckTone) {
  const key = `${freq.toFixed(2)}|${bass ? 1 : 0}|${tone}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { samples, rate } = renderPluck(freq, audio.sampleRate, bass, tone);
  const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
  buffer.getChannelData(0).set(samples);
  const entry = { buffer, rate };
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest != null) cache.delete(oldest);
  }
  cache.set(key, entry);
  return entry;
}

export function pluckHz(freq: number, bass = false, options: PluckOptions = {}) {
  const audio = getAudioContext();
  if (!audio || !noteGain) return;
  const tone = options.tone ?? "clean";
  const { buffer, rate } = bufferFor(audio, freq, bass, tone);
  const at = audio.currentTime + Math.max(0, options.delay ?? 0);

  const src = audio.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(rate, at);
  if (options.bend) {
    const bent = rate * Math.pow(2, options.bend / 12);
    const span = Math.min(0.25, (options.length ?? 0.6) * 0.4);
    src.playbackRate.setValueAtTime(rate, at + 0.04);
    src.playbackRate.linearRampToValueAtTime(bent, at + 0.04 + span);
    if (options.release) {
      const back = at + Math.max(0.06 + span, (options.length ?? 0.8) * 0.6);
      src.playbackRate.setValueAtTime(bent, back);
      src.playbackRate.linearRampToValueAtTime(rate, back + span * 0.8);
    }
  }
  let lfo: OscillatorNode | null = null;
  if (options.vibrato && src.detune) {
    lfo = audio.createOscillator();
    const depth = audio.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(28, at + 0.4);
    lfo.connect(depth);
    depth.connect(src.detune);
    lfo.start(at);
  }

  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = tone === "muted" ? 1400 : bass ? 2800 : 4200;
  filter.Q.value = 0.7;
  const body = audio.createBiquadFilter();
  body.type = "peaking";
  body.frequency.value = 180;
  body.gain.value = 2.5;
  const amp = audio.createGain();
  const level = options.gain ?? 1;
  amp.gain.setValueAtTime(level, at);
  src.connect(filter);
  filter.connect(body);
  body.connect(amp);
  amp.connect(noteGain);
  voices.add(src);
  src.onended = () => {
    voices.delete(src);
    lfo?.stop();
    amp.disconnect();
  };
  src.start(at);
  if (options.length) {
    const end = at + options.length;
    amp.gain.setValueAtTime(level, Math.max(at, end - 0.05));
    amp.gain.linearRampToValueAtTime(0, end + 0.03);
    src.stop(end + 0.05);
  }
}

/** Strum a chord shape. `frets` runs low to high; null strings are muted. */
export function strumFrets(frets: readonly (number | null)[], options: { delay?: number; gain?: number; up?: boolean; spread?: number; length?: number } = {}) {
  const order = [0, 1, 2, 3, 4, 5].filter((s) => frets[s] != null);
  if (options.up) order.reverse();
  const played = options.up ? order.slice(0, 4) : order;
  const spread = options.spread ?? 0.036;
  played.forEach((s, i) => {
    pluckHz(freqOf(s, frets[s] ?? 0), s < 2, { delay: (options.delay ?? 0) + i * spread, gain: options.gain ?? 0.6, length: options.length });
  });
}

/** Silence every sounding or scheduled note. */
export function stopAllNotes() {
  voices.forEach((src) => {
    try {
      src.stop();
    } catch {
      // Already stopped.
    }
  });
  voices.clear();
}

export function clickAt(time: number, accent: boolean) {
  const audio = getAudioContext();
  if (!audio || !clickGain) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = "square";
  osc.frequency.value = accent ? 1680 : 1040;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(accent ? 0.55 : 0.32, time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(g);
  g.connect(clickGain);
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
  osc.start(t);
  osc.stop(t + 0.2);
}
