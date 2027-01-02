import { clickAt, getAudioContext } from "./engine";

export type Meter = { beats: number; label: string };
export const METERS: Meter[] = [
  { beats: 2, label: "2/4" },
  { beats: 3, label: "3/4" },
  { beats: 4, label: "4/4" },
  { beats: 5, label: "5/4" },
  { beats: 6, label: "6/8" },
  { beats: 7, label: "7/8" },
];

export const MIN_BPM = 40;
export const MAX_BPM = 240;

export const SUBDIVISIONS = [
  { value: 1, label: "Quarters" },
  { value: 2, label: "Eighths" },
  { value: 3, label: "Triplets" },
  { value: 4, label: "Sixteenths" },
];

export type SpeedTrainer = { step: number; everyBars: number; target: number };

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 70;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

/** Tempo for the bar that is about to start, given how many bars have finished. */
export function nextTrainerBpm(bpm: number, barsDone: number, trainer: SpeedTrainer | null): number {
  if (!trainer || barsDone <= 0 || barsDone % trainer.everyBars !== 0 || bpm >= trainer.target) return bpm;
  return clampBpm(Math.min(trainer.target, bpm + trainer.step));
}

type Listener = (beat: number, time: number) => void;

export class MetronomeClock {
  bpm = 70;
  meter = 4;
  accent = true;
  subdivision = 1;
  trainer: SpeedTrainer | null = null;
  running = false;
  beat = 0;
  private nextTime = 0;
  private count = 0;
  private bars = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pending = new Set<ReturnType<typeof setTimeout>>();
  private listeners = new Set<Listener>();
  private tempoListeners = new Set<(bpm: number) => void>();
  private tapTimes: number[] = [];

  onBeat(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onTempo(fn: (bpm: number) => void) {
    this.tempoListeners.add(fn);
    return () => this.tempoListeners.delete(fn);
  }

  private stateListeners = new Set<() => void>();

  onState(fn: () => void) {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  setBpm(bpm: number) {
    this.bpm = clampBpm(bpm);
  }

  tap(now = performance.now()) {
    const last = this.tapTimes[this.tapTimes.length - 1];
    if (last != null && now - last > 2000) this.tapTimes = [];
    this.tapTimes = [...this.tapTimes, now].slice(-6);
    if (this.tapTimes.length >= 2) {
      const avg = (now - this.tapTimes[0]) / (this.tapTimes.length - 1);
      if (avg > 0) this.setBpm(60000 / avg);
    }
    return this.bpm;
  }

  start() {
    const ctx = getAudioContext();
    if (!ctx || this.running) return;
    this.running = true;
    this.count = 0;
    this.bars = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.tick();
    this.timer = setInterval(() => this.tick(), 25);
    this.stateListeners.forEach((fn) => fn());
  }

  pause() {
    this.running = false;
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.pending.forEach((id) => clearTimeout(id));
    this.pending.clear();
    this.beat = 0;
    this.stateListeners.forEach((fn) => fn());
  }

  private later(fn: () => void, delay: number) {
    const id = setTimeout(() => {
      this.pending.delete(id);
      if (this.running) fn();
    }, delay);
    this.pending.add(id);
  }

  private tick() {
    const ctx = getAudioContext();
    if (!ctx || !this.running) return;
    // After a throttled background tab, skip ahead instead of firing a burst.
    if (this.nextTime < ctx.currentTime - 0.25) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const beatIndex = this.count;
      if (beatIndex === 0) {
        const faster = nextTrainerBpm(this.bpm, this.bars, this.trainer);
        if (faster !== this.bpm) {
          this.bpm = faster;
          this.tempoListeners.forEach((fn) => fn(faster));
        }
      }
      const interval = 60 / this.bpm;
      clickAt(this.nextTime, this.accent && beatIndex === 0);
      for (let i = 1; i < this.subdivision; i++) clickAt(this.nextTime + (interval * i) / this.subdivision, false, true);
      const scheduled = this.nextTime;
      const displayBeat = beatIndex + 1;
      this.later(() => {
        this.beat = displayBeat;
        this.listeners.forEach((fn) => fn(displayBeat, scheduled));
      }, Math.max(0, (scheduled - ctx.currentTime) * 1000));
      this.count += 1;
      if (this.count >= this.meter) {
        this.count = 0;
        this.bars += 1;
      }
      this.nextTime += interval;
    }
  }
}

export const metronome = new MetronomeClock();
