/** Musical constants preserved from the original trainer. Strings run low E → high E. */

export const OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const;
export const STRING_NAMES = ["Low E", "A", "D", "G", "B", "High E"] as const;
export const STRING_SHORT = ["E", "A", "D", "G", "B", "e"] as const;
export const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;
export const NATURAL = [true, false, true, false, true, true, false, true, false, true, false, true] as const;
export const FRETS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] as const;
export const MARKERS = [3, 5, 7, 9, 15] as const;
export const STRING_WIDTH = [5.4, 4.5, 3.7, 2.9, 2.05, 1.35] as const;

export type Spelling = "sharps" | "both";
export type RangeId = "0-5" | "0-12" | "5-12" | "7-12" | "12-15" | "0-15";
export const RANGE_IDS: RangeId[] = ["0-5", "5-12", "7-12", "0-12", "12-15", "0-15"];

export function pcOf(stringIndex: number, fret: number): number {
  return (OPEN_MIDI[stringIndex] + fret) % 12;
}

export function midiOf(stringIndex: number, fret: number): number {
  return OPEN_MIDI[stringIndex] + fret;
}

export function freqOf(stringIndex: number, fret: number): number {
  return 440 * Math.pow(2, (midiOf(stringIndex, fret) - 69) / 12);
}

export function noteLabel(pc: number, spelling: Spelling): string {
  if (NATURAL[pc]) return SHARPS[pc];
  return spelling === "both" ? `${SHARPS[pc]}/${FLATS[pc]}` : SHARPS[pc];
}

export function boundsOf(range: RangeId): [number, number] {
  const [lo, hi] = range.split("-").map(Number);
  return [lo, hi];
}

export function rangeLabel(range: RangeId): string {
  return range.replace("-", " to ");
}

export function allPositions(): { s: number; f: number; pc: number; label: string }[] {
  const out = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 15; f++) {
      const pc = pcOf(s, f);
      out.push({ s, f, pc, label: SHARPS[pc] });
    }
  }
  return out;
}

export function occurrencesOf(pc: number, fretLo = 0, fretHi = 15): { s: number; f: number }[] {
  const spots: { s: number; f: number }[] = [];
  for (let s = 0; s < 6; s++) {
    for (let f = fretLo; f <= fretHi; f++) {
      if (pcOf(s, f) === pc) spots.push({ s, f });
    }
  }
  return spots;
}

export function randInt(n: number): number {
  return Math.floor(Math.random() * n);
}

export type Question = { s: number; f: number };

export function pickQuestion(
  strings: boolean[],
  range: RangeId,
  prev: Question | null,
  missWeights?: number[],
): Question {
  const [lo, hi] = boundsOf(range);
  const avail = [0, 1, 2, 3, 4, 5].filter((s) => strings[s]);
  const pool = avail.length ? avail : [0, 1, 2, 3, 4, 5];
  const candidates: Question[] = [];
  for (const s of pool) {
    for (let f = lo; f <= hi; f++) candidates.push({ s, f });
  }
  const weighted: Question[] = [];
  for (const q of candidates) {
    const w = missWeights ? 1 + Math.min(4, missWeights[q.s * 16 + q.f] || 0) : 1;
    for (let i = 0; i < w; i++) weighted.push(q);
  }
  let next = weighted[randInt(weighted.length)] ?? { s: pool[0], f: lo };
  for (let i = 0; i < 20; i++) {
    next = weighted[randInt(weighted.length)] ?? next;
    if (!prev || prev.s !== next.s || prev.f !== next.f) break;
  }
  return next;
}

export function findFretCorrect(question: Question, tapS: number, tapF: number): boolean {
  if (tapS !== question.s) return false;
  return pcOf(tapS, tapF) === pcOf(question.s, question.f);
}

export function spotsOnString(question: Question): number[] {
  return FRETS.filter((f) => pcOf(question.s, f) === pcOf(question.s, question.f));
}
