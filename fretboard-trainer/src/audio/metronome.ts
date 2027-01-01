import { clickAt, getAudioContext } from "./engine";

export type Meter = { beats: number; label: string };
export const METERS: Meter[] = [
  { beats: 2, label: "2/4" },
  { beats: 3, label: "3/4" },
  { beats: 4, label: "4/4" },
  { beats: 5, label: "5/4" },
  { beats: 6, label: "6/8" },
];

export type MetroState = {
  bpm: number;
  running: boolean;
  beat: number;
  meter: number;
  accent: boolean;
};

type Listener = (beat: number, time: number) => void;

export class MetronomeClock {
  bpm = 70;
  meter = 4;
  accent = true;
  running = false;
  beat = 0;
  private nextTime = 0;
  private count = 0;
  private timer: number | null = null;
  private listeners = new Set<Listener>();
  private tapTimes: number[] = [];

  onBeat(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setBpm(bpm: number) {
    this.bpm = Math.min(200, Math.max(40, Math.round(bpm)));
  }

  tap() {
    const now = performance.now();
    this.tapTimes = this.tapTimes.filter((t) => now - t < 2000);
    this.tapTimes.push(now);
    if (this.tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < this.tapTimes.length; i++) intervals.push(this.tapTimes[i] - this.tapTimes[i - 1]);
      const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      this.setBpm(60000 / avg);
    }
    return this.bpm;
  }

  start() {
    const ctx = getAudioContext();
    if (!ctx || this.running) return;
    this.running = true;
    this.count = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 25);
  }

  pause() {
    this.running = false;
    if (this.timer != null) window.clearInterval(this.timer);
    this.timer = null;
    this.beat = 0;
  }

  private tick() {
    const ctx = getAudioContext();
    if (!ctx || !this.running) return;
    while (this.nextTime < ctx.currentTime + 0.12) {
      const beatIndex = this.count % this.meter;
      const accented = this.accent && beatIndex === 0;
      clickAt(this.nextTime, accented);
      const scheduled = this.nextTime;
      const displayBeat = beatIndex + 1;
      const delay = Math.max(0, (scheduled - ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (!this.running) return;
        this.beat = displayBeat;
        this.listeners.forEach((fn) => fn(displayBeat, scheduled));
      }, delay);
      this.count += 1;
      this.nextTime += 60 / this.bpm;
    }
  }
}

export const metronome = new MetronomeClock();
