import { centsBetween, median } from "./pitch";

export const HOLD_MS = 1200;
export const IN_TUNE_ENTER_CENTS = 4;
export const IN_TUNE_LEAVE_CENTS = 8;
export const IN_TUNE_LEAVE_MS = 300;

export type TrackedPitch = {
  frequency: number;
  confidence: number;
  held: boolean;
};

/** Median of recent pitches, with a hold through short dropouts and decaying plucks. */
export class PitchSmoother {
  private history: number[] = [];
  private lastGood: TrackedPitch | null = null;
  private lastGoodAt = 0;

  reset() {
    this.history = [];
    this.lastGood = null;
    this.lastGoodAt = 0;
  }

  push(frequency: number | null, confidence: number, now: number): TrackedPitch | null {
    const confident = frequency != null && confidence >= 0.5;
    const decaying = frequency != null && confidence >= 0.34 && this.lastGood != null;
    if (frequency != null && (confident || decaying)) {
      this.history.push(frequency);
      if (this.history.length > 9) this.history.shift();
      const tracked = { frequency: median(this.history), confidence, held: false };
      this.lastGood = tracked;
      this.lastGoodAt = now;
      return tracked;
    }
    if (this.lastGood && now - this.lastGoodAt <= HOLD_MS) {
      return { ...this.lastGood, held: true };
    }
    this.history = [];
    this.lastGood = null;
    return null;
  }
}

export class TuneLock {
  private locked = false;
  private outSince: number | null = null;

  reset() {
    this.locked = false;
    this.outSince = null;
  }

  get inTune() {
    return this.locked;
  }

  update(cents: number | null, now: number): boolean {
    if (cents == null) {
      this.reset();
      return false;
    }
    const abs = Math.abs(cents);
    if (!this.locked) {
      if (abs <= IN_TUNE_ENTER_CENTS) this.locked = true;
      this.outSince = null;
      return this.locked;
    }
    if (abs <= IN_TUNE_LEAVE_CENTS) {
      this.outSince = null;
      return true;
    }
    if (this.outSince == null) this.outSince = now;
    if (now - this.outSince >= IN_TUNE_LEAVE_MS) {
      this.locked = false;
      this.outSince = null;
    }
    return this.locked;
  }
}

export function smoothCents(previous: number | null, next: number, nearTarget: boolean): number {
  if (previous == null) return next;
  const alpha = nearTarget ? 0.16 : 0.32;
  return previous * (1 - alpha) + next * alpha;
}

export function centsOff(frequency: number, target: number): number {
  return centsBetween(frequency, target);
}
