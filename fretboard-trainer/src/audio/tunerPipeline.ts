import { nearestString, stringFrequency, type Tuning } from "../music/tunings";
import { centsBetween, detectPitch, PITCH_MAX_HZ, PITCH_MIN_HZ, rms } from "./pitch";
import { PitchSmoother, smoothCents, TuneLock, type TrackedPitch } from "./tunerTrack";

export const ANALYSIS_INTERVAL_MS = 50;

/** Analysis window of roughly 170 ms at any sample rate. */
export function windowSizeFor(sampleRate: number): number {
  if (sampleRate > 64000) return 16384;
  if (sampleRate < 32000) return 4096;
  return 8192;
}

/** Turns raw microphone frames into one steady pitch. */
export class TunerPipeline {
  private smoother = new PitchSmoother();
  private onset: number | null = null;

  reset() {
    this.smoother.reset();
    this.onset = null;
  }

  process(buffer: Float32Array, sampleRate: number, now: number): { pitch: TrackedPitch | null; level: number } {
    const level = rms(buffer);
    const prior = this.smoother.current;
    const reading = detectPitch(buffer, sampleRate, PITCH_MIN_HZ, PITCH_MAX_HZ, prior);
    let frequency = reading?.frequency ?? null;
    if (prior == null) {
      // Two agreeing frames are needed to start, which skips the noisy pick attack.
      const agrees = frequency != null && this.onset != null && Math.abs(centsBetween(frequency, this.onset)) < 60;
      this.onset = frequency;
      if (!agrees) frequency = null;
    }
    const pitch = this.smoother.push(frequency, reading?.confidence ?? 0, now);
    if (pitch) this.onset = null;
    return { pitch, level };
  }
}

export type TunerDisplay = {
  frequency: number;
  targetIndex: number;
  cents: number;
  inTune: boolean;
  held: boolean;
};

/** Maps a tracked pitch onto a target string with steady cents and an in-tune lock. */
export class TunerDisplayModel {
  private lock = new TuneLock();
  private target: number | null = null;
  private cents: number | null = null;
  private inTuneSince: number | null = null;

  reset() {
    this.lock.reset();
    this.target = null;
    this.cents = null;
    this.inTuneSince = null;
  }

  /** How long the current string has stayed in tune. */
  inTuneFor(now: number): number {
    return this.inTuneSince == null ? 0 : now - this.inTuneSince;
  }

  update(pitch: TrackedPitch | null, tuning: Tuning, a4: number, locked: number | null, now: number): TunerDisplay | null {
    if (!pitch) {
      this.reset();
      return null;
    }
    let target = locked ?? nearestString(pitch.frequency, tuning, a4);
    if (locked == null && this.target != null && target !== this.target) {
      // Hysteresis keeps the choice from flickering halfway between two strings.
      const off = (i: number) => Math.abs(centsBetween(pitch.frequency, stringFrequency(tuning.strings[i].midi, a4)));
      if (off(this.target) - off(target) < 30) target = this.target;
    }
    if (target !== this.target) {
      this.reset();
      this.target = target;
    }
    const raw = centsBetween(pitch.frequency, stringFrequency(tuning.strings[target].midi, a4));
    this.cents = smoothCents(this.cents, raw, Math.abs(raw) <= 12);
    const inTune = this.lock.update(this.cents, now);
    if (!inTune) this.inTuneSince = null;
    else if (this.inTuneSince == null) this.inTuneSince = now;
    return { frequency: pitch.frequency, targetIndex: target, cents: this.cents, inTune, held: pitch.held };
  }
}

export function formatCents(cents: number): string {
  const rounded = Math.round(cents) || 0;
  return `${rounded > 0 ? "+" : ""}${rounded} cents`;
}
