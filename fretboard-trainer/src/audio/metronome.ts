import { clickAt, getAudioContext } from "./engine";

export type Meter = { beats: number; label: string };
export const METERS: Meter[] = [
  { beats: 2, label: "2/4" },
  { beats: 3, label: "3/4" },
  { beats: 4, label: "4/4" },
  { beats: 5, label: "5/4" },
  { beats: 6, label: "6/8" },
];

export const MIN_BPM = 40;
export const MAX_BPM = 200;
export const SPEED_STEP = 5;
export const SPEED_BARS = 4;

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

type Listener = (beat: number, time: number) => void;

export class MetronomeClock {
  bpm = 70;
  meter = 4;
  accent = true;
  running = false;
  beat = 0;
  /** Speed trainer: raise the tempo every few bars. */
  ramp = false;
  onRamp: ((bpm: number) => void) | null = null;
  private rampBeats = 0;
  private nextTime = 0;
  private count = 0;
  private timer: number | null = null;
  private pending = new Set<number>();
  private listeners = new Set<Listener>();
  private tapTimes: number[] = [];

  onBeat(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private stateListeners = new Set<() => void>();

  /** Arrow property so it can be passed straight to useSyncExternalStore. */
  onState = (fn: () => void) => {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  };

  setRamp(on: boolean) {
    this.ramp = on;
    this.rampBeats = 0;
    this.stateListeners.forEach((fn) => fn());
  }

  setBpm(bpm: number) {
    this.bpm = clampBpm(bpm);
  }

  tap(now = performance.now()) {
    const last = this.tapTimes[this.tapTimes.length - 1];
    // A long pause starts a new measurement.
    if (last != null && now - last > 2000) this.tapTimes = [];
    this.tapTimes.push(now);
    if (this.tapTimes.length > 6) this.tapTimes.shift();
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
    this.rampBeats = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 25);
    this.stateListeners.forEach((fn) => fn());
  }

  pause() {
    this.running = false;
    if (this.timer != null) window.clearInterval(this.timer);
    this.timer = null;
    this.pending.forEach((id) => window.clearTimeout(id));
    this.pending.clear();
    this.beat = 0;
    this.stateListeners.forEach((fn) => fn());
  }

  private tick() {
    const ctx = getAudioContext();
    if (!ctx || !this.running) return;
    // After the tab was throttled, skip the missed beats instead of firing them all at once.
    if (this.nextTime < ctx.currentTime - 0.2) {
      const interval = 60 / this.bpm;
      const missed = Math.ceil((ctx.currentTime - this.nextTime) / interval);
      this.nextTime += missed * interval;
      this.count += missed;
    }
    while (this.nextTime < ctx.currentTime + 0.12) {
      const beatIndex = this.count % this.meter;
      if (this.ramp) {
        if (beatIndex === 0 && this.rampBeats >= this.meter * SPEED_BARS) {
          this.rampBeats = 0;
          this.setBpm(this.bpm + SPEED_STEP);
          this.onRamp?.(this.bpm);
        }
        this.rampBeats += 1;
      }
      const accented = this.accent && beatIndex === 0;
      clickAt(this.nextTime, accented);
      const scheduled = this.nextTime;
      const displayBeat = beatIndex + 1;
      const delay = Math.max(0, (scheduled - ctx.currentTime) * 1000);
      const id = window.setTimeout(() => {
        this.pending.delete(id);
        if (!this.running) return;
        this.beat = displayBeat;
        this.listeners.forEach((fn) => fn(displayBeat, scheduled));
      }, delay);
      this.pending.add(id);
      this.count += 1;
      this.nextTime += 60 / this.bpm;
    }
  }
}

export const metronome = new MetronomeClock();
