import { centsBetween, median } from "./pitch";

export const HOLD_MS = 2500;
export const IN_TUNE_ENTER_CENTS = 4;
export const IN_TUNE_LEAVE_CENTS = 8;
export const IN_TUNE_LEAVE_MS = 300;
/** A jump larger than this is treated as a different note. */
const JUMP_CENTS = 70;

export type TrackedPitch = {
  frequency: number;
  confidence: number;
  held: boolean;
};

/**
 * Follows one note at a time. Readings near the current note are averaged in cents.
 * A different note must repeat before it takes over, and the last pitch is held
 * while a pluck dies away.
 */
export class PitchSmoother {
  private history: number[] = [];
  private pending: number[] = [];
  private lastGood: TrackedPitch | null = null;
  private lastGoodAt = 0;
  private value = 0;

  reset() {
    this.history = [];
    this.pending = [];
    this.lastGood = null;
    this.lastGoodAt = 0;
    this.value = 0;
  }

  get current(): number | null {
    return this.lastGood ? this.lastGood.frequency : null;
  }

  private accept(frequency: number, confidence: number, now: number): TrackedPitch {
    this.history.push(frequency);
    if (this.history.length > 7) this.history.shift();
    const mid = median(this.history);
    if (!this.value) this.value = mid;
    else {
      const delta = centsBetween(mid, this.value);
      // Small wobble is damped; a real turn of the tuning peg is followed quickly.
      const alpha = Math.min(0.8, 0.18 + Math.abs(delta) / 30);
      this.value *= Math.pow(2, (delta * alpha) / 1200);
    }
    this.lastGood = { frequency: this.value, confidence, held: false };
    this.lastGoodAt = now;
    return this.lastGood;
  }

  private adopt(frequencies: number[], confidence: number, now: number): TrackedPitch {
    this.history = frequencies.slice();
    this.pending = [];
    this.value = median(this.history);
    return this.accept(this.history.pop()!, confidence, now);
  }

  push(frequency: number | null, confidence: number, now: number): TrackedPitch | null {
    const live = this.lastGood != null && now - this.lastGoodAt <= HOLD_MS;
    if (frequency != null && Number.isFinite(frequency) && frequency > 0) {
      if (!live) {
        if (confidence >= 0.5) return this.adopt([frequency], confidence, now);
      } else if (Math.abs(centsBetween(frequency, this.value)) <= JUMP_CENTS) {
        if (confidence >= 0.5) {
          this.pending = [];
          return this.accept(frequency, confidence, now);
        }
      } else if (confidence >= 0.6) {
        const last = this.pending[this.pending.length - 1];
        if (last != null && Math.abs(centsBetween(frequency, last)) > JUMP_CENTS) this.pending = [];
        this.pending.push(frequency);
        const ratio = Math.abs(centsBetween(frequency, this.value));
        const octave = Math.abs(ratio - 1200) < 60 || Math.abs(ratio - 1902) < 60 || Math.abs(ratio - 2400) < 60;
        if (this.pending.length >= (octave ? 5 : 3)) return this.adopt(this.pending, confidence, now);
      }
    }
    if (live && this.lastGood) return { ...this.lastGood, held: true };
    this.reset();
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
  const alpha = Math.abs(next - previous) > 25 ? 0.6 : nearTarget ? 0.25 : 0.4;
  return previous * (1 - alpha) + next * alpha;
}

export function centsOff(frequency: number, target: number): number {
  return centsBetween(frequency, target);
}
