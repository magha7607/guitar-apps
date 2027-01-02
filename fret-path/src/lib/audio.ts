import type { Sound } from "./exercises";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;
let soundOn = true;
const buffers = new Map<string, AudioBuffer>();
const live = new Set<AudioScheduledSourceNode>();
let generation = 0;

export function setSoundOn(on: boolean) {
  soundOn = on;
  if (!on) stopPlayback();
}

export function isSoundOn() {
  return soundOn;
}

function context(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  const limiter = ctx.createDynamicsCompressor();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(limiter);
  limiter.connect(ctx.destination);
  return ctx;
}

/** iOS Safari only starts audio from a tap. Call this on the first pointer down. */
export async function unlockAudio() {
  const audio = context();
  if (!audio) return;
  if (audio.state !== "running") {
    // resume() can stay pending until a gesture arrives, so never wait on it for long.
    await Promise.race([audio.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 300))]);
  }
  if (!unlocked) {
    const source = audio.createBufferSource();
    source.buffer = audio.createBuffer(1, 1, audio.sampleRate);
    source.connect(audio.destination);
    source.start(0);
    unlocked = true;
  }
}

const freqOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const periodFor = (rate: number, midi: number) => Math.max(3, Math.round(rate / freqOf(midi) + 0.5));

function pluckBuffer(audio: AudioContext, midi: number, seconds: number): AudioBuffer {
  const key = `${midi}:${seconds}`;
  const cached = buffers.get(key);
  if (cached) return cached;
  const rate = audio.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = audio.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  const period = periodFor(rate, midi);
  let smooth = 0;
  for (let i = 0; i < period; i++) {
    smooth = 0.5 * smooth + 0.5 * (Math.random() * 2 - 1);
    data[i] = smooth * 1.4;
  }
  for (let i = period; i < length; i++) {
    data[i] = 0.996 * 0.5 * (data[i - period] + data[i - period + 1]);
  }
  const fade = Math.floor(rate * 0.08);
  for (let i = 0; i < fade; i++) data[length - 1 - i] *= i / fade;
  if (buffers.size > 120) buffers.clear();
  buffers.set(key, buffer);
  return buffer;
}

function track(source: AudioScheduledSourceNode) {
  live.add(source);
  source.onended = () => live.delete(source);
}

function pluck(audio: AudioContext, midi: number, at: number, duration: number, level: number) {
  const source = audio.createBufferSource();
  source.buffer = pluckBuffer(audio, midi, duration);
  // The averaging filter shortens the loop by half a sample. Correct the pitch exactly.
  source.playbackRate.value = (freqOf(midi) * (periodFor(audio.sampleRate, midi) - 0.5)) / audio.sampleRate;
  const gain = audio.createGain();
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(master ?? audio.destination);
  source.start(at);
  track(source);
}

/** Stops every note that is playing or scheduled. */
export function stopPlayback() {
  for (const source of live) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  live.clear();
  generation++;
}

async function ready(): Promise<AudioContext | null> {
  if (!soundOn) return null;
  const mine = generation;
  await unlockAudio();
  return mine === generation && soundOn ? context() : null;
}

export async function playMidi(midi: number, when = 0, duration = 1.2) {
  const audio = await ready();
  if (audio) pluck(audio, midi, audio.currentTime + when, duration, 0.9);
}

/** Plays a sequence, replacing whatever was playing. Returns its length in seconds. */
export async function playSound(events: Sound[]): Promise<number> {
  stopPlayback();
  const audio = await ready();
  if (!audio || events.length === 0) return 0;
  const start = audio.currentTime + 0.05;
  let end = 0;
  for (const event of events) {
    const chord = event.midis.length > 1;
    const level = chord ? Math.max(0.3, 0.9 / Math.sqrt(event.midis.length)) : 0.9;
    event.midis.forEach((midi, i) => pluck(audio, midi, start + event.at + i * 0.025, chord ? 1.8 : 1.2, level));
    end = Math.max(end, event.at);
  }
  return end + 0.6;
}

// ---------- metronome ----------

let metroTimer: ReturnType<typeof setInterval> | null = null;
let metroRun = 0;
let metroBpm = 80;
let metroSub = 1;
const metroTimeouts = new Set<ReturnType<typeof setTimeout>>();

export function stopMetronome() {
  metroRun++;
  if (metroTimer !== null) clearInterval(metroTimer);
  metroTimer = null;
  metroTimeouts.forEach(clearTimeout);
  metroTimeouts.clear();
}

/** Changes tempo without restarting the count. */
export function setMetronome(bpm: number, subdivision = metroSub) {
  metroBpm = bpm;
  metroSub = subdivision;
}

function click(audio: AudioContext, at: number, freq: number, level: number) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  osc.connect(gain);
  gain.connect(master ?? audio.destination);
  osc.start(at);
  osc.stop(at + 0.06);
}

/** Runs a 4/4 click. With sound off the beat callback still fires so the display keeps time. */
export async function startMetronome(bpm: number, onBeat?: (beat: number) => void, subdivision = 1) {
  stopMetronome();
  const run = metroRun;
  setMetronome(bpm, subdivision);
  if (soundOn) await unlockAudio();
  if (run !== metroRun) return;
  const audio = soundOn && ctx && ctx.state === "running" ? ctx : null;
  const now = () => (audio ? audio.currentTime : performance.now() / 1000);
  let beat = 0;
  let next = now() + 0.05;

  const schedule = () => {
    if (next < now() - 0.5) next = now() + 0.05; // Recover after a background tab.
    while (next < now() + 0.12) {
      const interval = 60 / metroBpm;
      if (audio && soundOn) {
        const accent = beat % 4 === 0;
        click(audio, next, accent ? 1320 : 880, accent ? 0.3 : 0.2);
        for (let s = 1; s < metroSub; s++) click(audio, next + (interval * s) / metroSub, 660, 0.08);
      }
      const current = beat;
      const timeout = setTimeout(() => {
        metroTimeouts.delete(timeout);
        if (run === metroRun) onBeat?.(current);
      }, Math.max(0, (next - now()) * 1000));
      metroTimeouts.add(timeout);
      beat += 1;
      next += interval;
    }
  };
  schedule();
  metroTimer = setInterval(schedule, 25);
}

export async function clickFeedback(ok: boolean) {
  const audio = await ready();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = ok ? 660 : 180;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.1, audio.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.16);
  osc.connect(gain);
  gain.connect(master ?? audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.18);
}
