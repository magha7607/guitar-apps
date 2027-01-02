import { freqOf } from "../music/theory";

type AudioCtorType = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noteGain: GainNode | null = null;
let clickGain: GainNode | null = null;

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
      master.connect(ctx.destination);
      noteGain = ctx.createGain();
      noteGain.gain.value = 0.9;
      noteGain.connect(master);
      clickGain = ctx.createGain();
      clickGain.gain.value = 0.7;
      clickGain.connect(master);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function setNoteVolume(value: number) {
  if (noteGain) noteGain.gain.value = value;
}

export function setClickVolume(value: number) {
  if (clickGain) clickGain.gain.value = value;
}

/** Improved Karplus-Strong: filtered excitation, longer bass decay, gentle body resonance. */
export function pluck(stringIndex: number, fret: number) {
  pluckHz(freqOf(stringIndex, fret), stringIndex < 2);
}

export function pluckHz(freq: number, bass = false) {
  const audio = getAudioContext();
  if (!audio || !noteGain) return;
  const sr = audio.sampleRate;
  const seconds = bass ? 2.1 : 1.7;
  const len = Math.floor(sr * seconds);
  const buf = audio.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const n = Math.max(2, Math.round(sr / freq));
  const ring = new Float32Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const white = Math.random() * 2 - 1;
    prev = prev * 0.35 + white * 0.65;
    ring[i] = prev;
  }
  const decay = bass ? 0.9965 : 0.995;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = ring[idx];
    const nxt = ring[(idx + 1) % n];
    out[i] = cur;
    ring[idx] = decay * 0.5 * (cur + nxt);
    idx = (idx + 1) % n;
  }
  const fade = Math.floor(sr * 0.08);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;

  const src = audio.createBufferSource();
  src.buffer = buf;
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
  src.start();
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
