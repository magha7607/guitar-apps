import { boundsOf, type Question, type RangeId } from "./theory";

export type TrainMode = "quiz" | "reverse";
export type Answer = { pc?: number; fret?: number; correct: boolean };
export type Score = { asked: number; right: number; streak: number; best: number };

export const EMPTY_SCORE: Score = { asked: 0, right: 0, streak: 0, best: 0 };

export function scoreAnswer(score: Score, correct: boolean): Score {
  const streak = correct ? score.streak + 1 : 0;
  return { asked: score.asked + 1, right: score.right + (correct ? 1 : 0), streak, best: Math.max(score.best, streak) };
}

export function accuracyOf(score: { asked: number; right: number }): number {
  return score.asked ? Math.round((score.right / score.asked) * 100) : 0;
}

/**
 * Six frets around the question, kept inside the chosen range.
 * `offset` shifts the window so its position does not give the answer away.
 */
export function focusWindow(fret: number, range: RangeId, offset = 2, size = 6): number[] {
  const [lo, hi] = boundsOf(range);
  const span = Math.min(size, hi - lo + 1);
  const start = Math.max(lo, Math.min(hi - span + 1, fret - Math.min(span - 1, Math.max(0, offset))));
  return Array.from({ length: span }, (_, i) => start + i);
}

export function pickFrom(pool: readonly Question[], prev: Question | null, random = Math.random): Question {
  const options = pool.length > 1 && prev ? pool.filter((q) => q.s !== prev.s || q.f !== prev.f) : pool;
  return options[Math.floor(random() * options.length)] ?? pool[0];
}

const LETTER_PC: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** Maps a key press to a pitch class. Shift raises it a half step. */
export function pitchForKey(e: { key: string; shiftKey: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): number | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return null;
  const pc = LETTER_PC[e.key.toLowerCase()];
  return pc == null ? null : (pc + (e.shiftKey ? 1 : 0)) % 12;
}

export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
