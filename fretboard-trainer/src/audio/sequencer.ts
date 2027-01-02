export type SeqStep<T> = { at: number; data: T };

export type SeqOptions<T> = {
  steps: SeqStep<T>[];
  /** Loop length in beats. */
  length: number;
  bpm: () => number;
  loop: () => boolean;
  /** Beats of count-in before the first pass. */
  countIn?: number;
  now: () => number;
  /** Called slightly ahead of time. `delay` is seconds until the step sounds. */
  onStep: (data: T, delay: number, beatSeconds: number) => void;
  onBeat?: (beat: number, delay: number) => void;
  onEnd?: () => void;
};

const LOOKAHEAD = 0.15;

/** Lookahead scheduler for looping phrases. Tempo changes apply from the next step. */
export class Sequencer<T> {
  private timer: ReturnType<typeof setInterval> | null = null;
  private queue: { at: number; step?: SeqStep<T>; beat?: number }[] = [];
  private cursor = 0;
  private origin = 0;
  private anchorBeat = 0;
  private opts: SeqOptions<T> | null = null;

  get running() {
    return this.opts != null;
  }

  start(opts: SeqOptions<T>) {
    this.stop();
    this.opts = opts;
    const countIn = opts.countIn ?? 0;
    this.queue = [];
    for (let b = -countIn; b < opts.length; b++) this.queue.push({ at: b, beat: b });
    for (const step of opts.steps) this.queue.push({ at: step.at, step });
    this.queue.sort((a, b) => a.at - b.at);
    this.cursor = 0;
    this.anchorBeat = -countIn;
    this.origin = opts.now() + 0.08;
    this.tick();
    if (this.opts) this.timer = setInterval(() => this.tick(), 25);
  }

  stop() {
    if (this.timer != null) clearInterval(this.timer);
    this.timer = null;
    this.opts = null;
  }

  tick() {
    const opts = this.opts;
    if (!opts) return;
    const now = opts.now();
    for (;;) {
      const spb = 60 / opts.bpm();
      const item = this.queue[this.cursor];
      const beat = item ? item.at : opts.length;
      const time = this.origin + (beat - this.anchorBeat) * spb;
      if (!item) {
        if (opts.loop()) {
          if (time > now + LOOKAHEAD) return;
          this.origin = time;
          this.anchorBeat = 0;
          this.cursor = this.queue.findIndex((q) => q.at >= 0);
          if (this.cursor < 0) return this.finish();
          continue;
        }
        if (time <= now) this.finish();
        return;
      }
      if (time > now + LOOKAHEAD) return;
      this.origin = time;
      this.anchorBeat = beat;
      this.cursor++;
      // Steps missed while the tab was in the background are dropped.
      if (time < now - 0.25) continue;
      const delay = Math.max(0, time - now);
      if (item.step) opts.onStep(item.step.data, delay, spb);
      else if (item.beat != null) opts.onBeat?.(item.beat, delay);
      if (this.opts !== opts) return;
    }
  }

  private finish() {
    const done = this.opts?.onEnd;
    this.stop();
    done?.();
  }
}
