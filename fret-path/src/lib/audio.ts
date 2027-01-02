import { frequencyForMidi } from "./theory";

let ctx: AudioContext | null = null;
let master: AudioNode | null = null;
let unlocked = false;
let soundOn = true;
const buffers = new Map<string, { buffer: AudioBuffer; rate: number }>();
const voices = new Set<AudioScheduledSourceNode>();

export function setSoundOn(on: boolean) {
  soundOn = on;
  if (!on) stopPlayback();
}

function context(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    master = limiter;
  }
  return ctx;
}

const output = () => master ?? context().destination;

/** iOS Safari only starts audio from a tap. Call this on the first pointer down. */
export async function unlockAudio(): Promise<boolean> {
  try {
    const audio = context();
    // "interrupted" is Safari's state after a call or a trip to the background.
    if (audio.state !== "running") await audio.resume();
    if (!unlocked) {
      const buffer = audio.createBuffer(1, 1, audio.sampleRate);
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.start(0);
      unlocked = true;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Karplus-Strong delay length. Averaging samples `period` and `period - 1` back
 * gives a loop half a sample shorter, so playback rate corrects the tuning.
 */
export function pluckTuning(sampleRate: number, frequency: number): { period: number; rate: number } {
  const period = Math.max(2, Math.round(sampleRate / frequency + 0.5));
  return { period, rate: ((period - 0.5) * frequency) / sampleRate };
}

function pluck(audio: AudioContext, midi: number, seconds: number) {
  const key = `${midi}:${seconds.toFixed(2)}`;
  const cached = buffers.get(key);
  if (cached) return cached;
  const sampleRate = audio.sampleRate;
  const { period, rate } = pluckTuning(sampleRate, frequencyForMidi(midi));
  const length = Math.floor(sampleRate * seconds * rate);
  const buffer = audio.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < period; i++) data[i] = Math.random() * 2 - 1;
  for (let i = period; i < length; i++) data[i] = 0.996 * 0.5 * (data[i - period] + data[i - period + 1]);
  const fade = Math.floor(sampleRate * 0.04);
  for (let i = 0; i < fade; i++) data[length - 1 - i] *= i / fade;
  if (buffers.size > 80) buffers.clear();
  const entry = { buffer, rate };
  buffers.set(key, entry);
  return entry;
}

function voice(midi: number, at: number, duration: number, level: number) {
  const audio = context();
  const { buffer, rate } = pluck(audio, midi, Math.round(duration * 10) / 10);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const gain = audio.createGain();
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(output());
  voices.add(source);
  source.onended = () => {
    voices.delete(source);
    gain.disconnect();
  };
  source.start(at);
}

let generation = 0;
let timers: number[] = [];

/** Silences every scheduled note and cancels its step callbacks. */
export function stopPlayback() {
  generation++;
  timers.forEach((timer) => window.clearTimeout(timer));
  timers = [];
  for (const source of voices) {
    try {
      source.stop();
    } catch {
      // Already stopped.
    }
  }
  voices.clear();
}

async function ready(): Promise<boolean> {
  if (!soundOn) return false;
  const started = generation;
  return (await unlockAudio()) && soundOn && started === generation;
}

export async function playMidi(midi: number, when = 0, duration = 1.15) {
  if (!(await ready())) return;
  voice(midi, context().currentTime + when, duration, 0.8);
}

function strum(midis: number[], at: number, duration: number) {
  const level = midis.length > 1 ? 0.9 / Math.sqrt(midis.length) : 0.8;
  midis.forEach((midi, index) => voice(midi, at + index * 0.025, duration, level));
}

/**
 * Plays one group of notes per step, replacing whatever was playing.
 * An empty group is a rest. Returns when playback has been scheduled.
 */
export async function playSteps(
  steps: number[][],
  gap = 0.4,
  onStep?: (index: number | null) => void,
) {
  stopPlayback();
  if (!(await ready())) {
    onStep?.(null);
    return;
  }
  const start = context().currentTime + 0.05;
  steps.forEach((midis, index) => {
    const chord = midis.length > 1;
    strum(midis, start + index * gap, chord ? Math.max(1.2, gap * 1.5) : Math.max(0.7, gap * 1.6));
    if (onStep) timers.push(window.setTimeout(() => onStep(index), 50 + index * gap * 1000));
  });
  if (onStep) timers.push(window.setTimeout(() => onStep(null), 50 + steps.length * gap * 1000));
}

function tone(frequency: number, at: number, peak: number, length: number, type: OscillatorType = "sine") {
  const audio = context();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain);
  gain.connect(output());
  osc.onended = () => gain.disconnect();
  osc.start(at);
  osc.stop(at + length + 0.02);
}

let metroTimer: number | null = null;
let metroRun = 0;
let metroBpm = 80;
let metroSub = 1;

export function setMetronomeTempo(bpm: number, subdivision = 1) {
  metroBpm = bpm;
  metroSub = subdivision;
}

export function stopMetronome() {
  metroRun++;
  if (metroTimer !== null) {
    window.clearInterval(metroTimer);
    metroTimer = null;
  }
}

/** Runs the click. With sound off, or no audio available, the beat display still runs. */
export async function startMetronome(bpm: number, onBeat?: (beat: number) => void, subdivision = 1) {
  stopMetronome();
  setMetronomeTempo(bpm, subdivision);
  const run = metroRun;
  const audible = soundOn && (await unlockAudio());
  if (run !== metroRun) return;
  const now = () => (audible ? context().currentTime : performance.now() / 1000);

  let next = now() + 0.05;
  let beat = 0;
  let sub = 0;

  const schedule = () => {
    // After a background tab stalls, skip ahead instead of firing a burst.
    if (next < now() - 0.25) next = now() + 0.05;
    while (next < now() + 0.12) {
      if (sub === 0) {
        const accent = beat % 4 === 0;
        if (audible && soundOn) tone(accent ? 1320 : 880, next, accent ? 0.22 : 0.14, 0.05);
        const current = beat;
        window.setTimeout(() => {
          if (run === metroRun) onBeat?.(current);
        }, Math.max(0, (next - now()) * 1000));
      } else if (audible && soundOn) {
        tone(660, next, 0.06, 0.03);
      }
      next += 60 / metroBpm / metroSub;
      sub++;
      if (sub >= metroSub) {
        sub = 0;
        beat++;
      }
    }
  };
  schedule();
  metroTimer = window.setInterval(schedule, 25);
}

export async function clickFeedback(ok: boolean) {
  if (!soundOn || !(await unlockAudio())) return;
  const at = context().currentTime;
  if (ok) {
    tone(660, at, 0.08, 0.12, "triangle");
    tone(990, at + 0.08, 0.08, 0.16, "triangle");
  } else {
    tone(180, at, 0.1, 0.18, "triangle");
  }
}
