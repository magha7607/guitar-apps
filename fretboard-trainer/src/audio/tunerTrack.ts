import { centsBetween, median } from "./pitch";

export const HOLD_MS = 2500;
export const IN_TUNE_ENTER_CENTS = 4;
export const IN_TUNE_LEAVE_CENTS = 8;
export const IN_TUNE_LEAVE_MS = 300;

/** Readings further than this from the tracked pitch count as a different note. */
const JUMP_CENTS = 80;
const SWITCH_FRAMES = 3;
const OCTAVE_SWITCH_FRAMES = 8;

export type TrackedPitch = {
  frequency: number;
  confidence: number;
  held: boolean;
};

function isHarmonicJump(cents: number) {
  const abs = Math.abs(cents);
  return [1200, 1902, 2400].some((interval) => Math.abs(abs - interval) < 60);
}

/**
 * Follows one note at a time. Outliers are ignored until several frames agree on a new pitch,
 * and the last stable pitch is held while a pluck dies away.
 */
export class PitchSmoother {
  private history: number[] = [];
  private candidate: number[] = [];
  private lastGood: TrackedPitch | null = null;
  private lastGoodAt = 0;
  private value = 0;
  private fresh = 0;
  private readonly acquireFrames: number;

  /** @param acquireFrames agreeing frames required before a new pitch is shown. */
  constructor(acquireFrames = 1) {
    this.acquireFrames = acquireFrames;
  }

  get current(): number | null {
    return this.lastGood?.frequency ?? null;
  }

  reset() {
    this.history = [];
    this.candidate = [];
    this.lastGood = null;
    this.lastGoodAt = 0;
    this.value = 0;
    this.fresh = 0;
  }

  /** A fresh pluck lets the tracker move to another string sooner. */
  onset() {
    this.fresh = 12;
  }

  private adopt(values: number[], confidence: number, now: number): TrackedPitch {
    this.history = values.slice(-9);
    this.candidate = [];
    this.value = median(this.history);
    this.fresh = 0;
    return this.emit(confidence, now);
  }

  private emit(confidence: number, now: number): TrackedPitch {
    this.lastGood = { frequency: this.value, confidence, held: false };
    this.lastGoodAt = now;
    return this.lastGood;
  }

  private hold(now: number): TrackedPitch | null {
    if (this.lastGood && now - this.lastGoodAt <= HOLD_MS) return { ...this.lastGood, held: true };
    if (this.lastGood) {
      this.history = [];
      this.lastGood = null;
      this.value = 0;
    }
    return null;
  }

  private collect(frequency: number) {
    const last = this.candidate[this.candidate.length - 1];
    if (last != null && Math.abs(centsBetween(frequency, last)) > 50) this.candidate = [];
    this.candidate.push(frequency);
  }

  push(frequency: number | null, confidence: number, now: number): TrackedPitch | null {
    if (this.fresh > 0) this.fresh -= 1;
    const tracking = this.lastGood != null && now - this.lastGoodAt <= HOLD_MS;
    if (this.lastGood && !tracking) this.hold(now);

    if (frequency == null || !Number.isFinite(frequency)) return this.hold(now);

    if (!this.lastGood) {
      if (confidence < 0.5) return null;
      this.collect(frequency);
      return this.candidate.length >= this.acquireFrames ? this.adopt(this.candidate, confidence, now) : null;
    }

    const delta = centsBetween(frequency, this.value);
    if (Math.abs(delta) <= JUMP_CENTS) {
      if (confidence < 0.4) return this.hold(now);
      this.candidate = [];
      this.history.push(frequency);
      if (this.history.length > 9) this.history.shift();
      const mid = median(this.history);
      const move = Math.abs(centsBetween(mid, this.value));
      // Calm small jitter, follow a turning peg quickly.
      const alpha = move < 3 ? 0.25 : move < 12 ? 0.45 : 0.7;
      this.value = this.value * Math.pow(mid / this.value, alpha);
      return this.emit(confidence, now);
    }

    if (confidence < 0.6) return this.hold(now);
    this.collect(frequency);
    const needed = isHarmonicJump(delta) ? (this.fresh > 0 ? SWITCH_FRAMES + 2 : OCTAVE_SWITCH_FRAMES) : SWITCH_FRAMES;
    if (this.candidate.length >= needed) return this.adopt(this.candidate, confidence, now);
    return this.hold(now);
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
  if (previous == null || Math.abs(next - previous) > 60) return next;
  const alpha = nearTarget ? 0.16 : 0.32;
  return previous * (1 - alpha) + next * alpha;
}

export type TunerDisplay = {
  frequency: number | null;
  targetIndex: number;
  cents: number;
  inTune: boolean;
  held: boolean;
};

/** Converts tracked pitch into what the tuner shows: target string, smoothed cents, and in-tune state. */
export class TunerReadout {
  private lock = new TuneLock();
  private smooth: number | null = null;
  private target: number | null = null;

  reset() {
    this.lock.reset();
    this.smooth = null;
    this.target = null;
  }

  update(pitch: TrackedPitch | null, targets: readonly number[], locked: number | null, now: number): TunerDisplay {
    if (!pitch) {
      this.reset();
      return { frequency: null, targetIndex: locked ?? 0, cents: 0, inTune: false, held: false };
    }
    const index = locked ?? this.pick(pitch.frequency, targets);
    if (index !== this.target) {
      this.lock.reset();
      this.smooth = null;
      this.target = index;
    }
    const raw = centsBetween(pitch.frequency, targets[index]);
    if (pitch.held && this.smooth != null) {
      return { frequency: pitch.frequency, targetIndex: index, cents: this.smooth, inTune: this.lock.inTune, held: true };
    }
    const cents = smoothCents(this.smooth, raw, Math.abs(raw) <= 12);
    this.smooth = cents;
    return { frequency: pitch.frequency, targetIndex: index, cents, inTune: this.lock.update(cents, now), held: pitch.held };
  }

  /** Nearest string, with a margin so a pitch between two strings does not flicker. */
  private pick(frequency: number, targets: readonly number[]): number {
    let best = 0;
    let bestDistance = Infinity;
    targets.forEach((target, index) => {
      const distance = Math.abs(centsBetween(frequency, target));
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    if (this.target != null && this.target < targets.length && this.target !== best) {
      const kept = Math.abs(centsBetween(frequency, targets[this.target]));
      if (kept - bestDistance < 40) return this.target;
    }
    return best;
  }
}

export function formatCents(cents: number): string {
  const rounded = Math.round(cents);
  if (rounded === 0) return "0 cents";
  return `${rounded > 0 ? "+" : ""}${rounded} cents`;
}
