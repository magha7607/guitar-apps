import { FLATS, OPEN_MIDI, SHARPS, STRING_NAMES, STRING_SHORT, boundsOf, noteLabel, pcOf, type Question, type RangeId, type Spelling } from "./theory";

/** Pitch class that sounds at a position. `shift` is -1 for half-step-down tuning. */
export function soundingPc(s: number, f: number, shift = 0): number {
  return (pcOf(s, f) + shift + 12) % 12;
}

export function soundingLabel(pc: number, spelling: Spelling, shift = 0): string {
  return shift < 0 && spelling === "sharps" ? FLATS[pc] : noteLabel(pc, spelling);
}

const EB_NAMES = ["Low Eb", "Ab", "Db", "Gb", "Bb", "High Eb"];
const EB_SHORT = ["Eb", "Ab", "Db", "Gb", "Bb", "eb"];

export function stringName(s: number, shift = 0): string {
  return shift < 0 ? EB_NAMES[s] : STRING_NAMES[s];
}

export function stringShort(s: number, shift = 0): string {
  return shift < 0 ? EB_SHORT[s] : STRING_SHORT[s];
}

export function fretText(f: number): string {
  return f === 0 ? "open" : `fret ${f}`;
}

export const INTERVALS = [
  { semis: 3, short: "b3", name: "minor 3rd" },
  { semis: 4, short: "3", name: "major 3rd" },
  { semis: 5, short: "4", name: "perfect 4th" },
  { semis: 7, short: "5", name: "perfect 5th" },
  { semis: 9, short: "6", name: "major 6th" },
  { semis: 10, short: "b7", name: "minor 7th" },
  { semis: 12, short: "8", name: "octave" },
] as const;

export type Interval = (typeof INTERVALS)[number];
export type IntervalQuestion = { root: Question; interval: Interval; answers: Question[] };

/** Positions above the root, on a higher string and within a hand's reach. */
export function intervalAnswers(root: Question, semis: number): Question[] {
  const target = OPEN_MIDI[root.s] + root.f + semis;
  const out: Question[] = [];
  for (let s = root.s + 1; s < 6; s++) {
    const f = target - OPEN_MIDI[s];
    if (f >= 0 && f <= 15 && Math.abs(f - root.f) <= 4) out.push({ s, f });
  }
  return out;
}

export function pickIntervalQuestion(strings: boolean[], range: RangeId, prev: IntervalQuestion | null, random = Math.random): IntervalQuestion {
  const [lo, hi] = boundsOf(range);
  const build = (allowed: number[]) => {
    const pool: IntervalQuestion[] = [];
    for (const s of allowed) {
      for (let f = Math.max(lo, 1); f <= hi; f++) {
        for (const interval of INTERVALS) {
          const answers = intervalAnswers({ s, f }, interval.semis);
          if (answers.length) pool.push({ root: { s, f }, interval, answers });
        }
      }
    }
    return pool;
  };
  let pool = build([0, 1, 2, 3, 4].filter((s) => strings[s]));
  if (!pool.length) pool = build([0, 1]);
  const fresh = prev ? pool.filter((q) => q.root.s !== prev.root.s || q.root.f !== prev.root.f) : pool;
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(random() * from.length)];
}

export function intervalCorrect(q: IntervalQuestion, s: number, f: number): boolean {
  return OPEN_MIDI[s] + f === OPEN_MIDI[q.root.s] + q.root.f + q.interval.semis;
}

/** A window of `size` frets inside the range that contains `f`. */
export function focusWindow(f: number, lo: number, hi: number, size = 6, offset = 2): number[] {
  const span = Math.min(size, hi - lo + 1);
  const start = Math.max(lo, Math.min(hi - span + 1, f - offset));
  return Array.from({ length: span }, (_, i) => start + i);
}

/** Maps letter keys to a pitch class. Shift raises a half step. */
export function pcFromKey(key: string, shift: boolean): number | null {
  if (key.length !== 1) return null;
  const pc = (SHARPS as readonly string[]).indexOf(key.toUpperCase());
  return pc < 0 ? null : (pc + (shift ? 1 : 0)) % 12;
}

/** Accepts a played pitch once it has held steady on one note. */
export class PlayedNoteGate {
  private midi: number | null = null;
  private since = 0;
  private blocked: number | null = null;
  private fired = false;
  private heard: number | null = null;

  constructor(private holdMs = 250) {}

  /** Starts listening for a new answer. A note still ringing from before is ignored. */
  arm() {
    this.blocked = this.heard;
    this.fired = false;
    this.since = 0;
    this.midi = null;
  }

  push(midiFloat: number | null, now: number): number | null {
    this.heard = midiFloat == null ? null : Math.round(midiFloat);
    if (this.fired) return null;
    if (midiFloat == null) {
      this.midi = null;
      this.blocked = null;
      return null;
    }
    const midi = Math.round(midiFloat);
    if (Math.abs(midiFloat - midi) > 0.4) return null;
    if (midi === this.blocked) return null;
    this.blocked = null;
    if (midi !== this.midi) {
      this.midi = midi;
      this.since = now;
      return null;
    }
    if (now - this.since < this.holdMs) return null;
    this.fired = true;
    return midi;
  }
}
