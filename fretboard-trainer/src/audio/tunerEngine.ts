import { centsBetween, detectPitch, PITCH_MAX_HZ, PITCH_MIN_HZ, PITCH_RMS_GATE, rms } from "./pitch";
import { PitchSmoother, type TrackedPitch } from "./tunerTrack";

export const ANALYSIS_INTERVAL_MS = 40;

/** Samples per analysis frame: about 170 ms at any sample rate. */
export function frameSizeFor(sampleRate: number): number {
  let size = 2048;
  while (size < sampleRate * 0.15 && size < 32768) size *= 2;
  return size;
}

/** Turns a stream of microphone frames into one steady pitch. Independent of the browser. */
export class TunerEngine {
  private smoother = new PitchSmoother(2);
  private targets: readonly number[] = [];
  private noiseFloor = PITCH_RMS_GATE;
  private lastLevel = 0;
  private peakLevel = 0;
  private sinceOnset = Infinity;
  private misses = 0;

  setTargets(targets: readonly number[]) {
    this.targets = targets;
  }

  reset() {
    this.smoother.reset();
    this.noiseFloor = PITCH_RMS_GATE;
    this.lastLevel = 0;
    this.peakLevel = 0;
    this.sinceOnset = Infinity;
    this.misses = 0;
  }

  process(frame: Float32Array, sampleRate: number, now: number): { pitch: TrackedPitch | null; level: number } {
    const level = rms(frame.subarray(Math.floor(frame.length * 0.75)));

    if (level > this.lastLevel * 1.8 && level > this.noiseFloor * 3 && level > PITCH_RMS_GATE * 2) {
      this.sinceOnset = 0;
      this.peakLevel = level;
      this.smoother.onset();
    } else {
      this.sinceOnset += 1;
      this.peakLevel = Math.max(level, this.peakLevel * 0.995);
    }
    this.lastLevel = level;

    // Track the room's noise floor: fall quickly, rise slowly.
    if (level < this.noiseFloor) this.noiseFloor = Math.max(PITCH_RMS_GATE * 0.5, level);
    else if (this.misses > 10) this.noiseFloor = Math.min(0.01, this.noiseFloor * 1.05 + 1e-6);

    const current = this.smoother.current;
    const gate = Math.max(PITCH_RMS_GATE, this.noiseFloor * (current ? 1.2 : 1.8));
    // Right after a pluck, judge the new note on its own merits.
    const prior = this.sinceOnset > 6 ? current : null;
    // Just after a pluck most of the frame is still the silence before it, which blurs the
    // spectrum and invites octave errors. Wait until the new note fills the frame.
    const filling = this.sinceOnset < 4 && rms(frame.subarray(0, Math.floor(frame.length * 0.4))) < level * 0.3;
    let reading = filling ? null : detectPitch(frame, sampleRate, PITCH_MIN_HZ, PITCH_MAX_HZ, { prior, targets: this.targets, gate });
    if (!filling) this.misses = reading ? 0 : this.misses + 1;

    // Deep in the tail, only accept readings that continue the same note.
    if (reading && current && this.sinceOnset > 6 && level < this.peakLevel * 0.15 && Math.abs(centsBetween(reading.frequency, current)) > 80) {
      reading = null;
    }
    const pitch = this.smoother.push(reading?.frequency ?? null, reading?.confidence ?? 0, now);
    return { pitch, level };
  }
}
