import { FLAT_NAMES, SHARP_NAMES, midiAt, pitchClass, type Spot } from "./theory";

export type Interval = { semitones: number; name: string; degree: string; feel: string };

export const INTERVALS: Interval[] = [
  { semitones: 1, name: "Minor 2nd", degree: "b2", feel: "Tense and dark, one fret apart." },
  { semitones: 2, name: "Major 2nd", degree: "2", feel: "A plain whole step, two frets apart." },
  { semitones: 3, name: "Minor 3rd", degree: "b3", feel: "The note that makes a chord minor." },
  { semitones: 4, name: "Major 3rd", degree: "3", feel: "The note that makes a chord major." },
  { semitones: 5, name: "Perfect 4th", degree: "4", feel: "Open and suspended. The gap between most neighboring strings." },
  { semitones: 6, name: "Tritone", degree: "b5", feel: "Restless and bluesy. The blue note." },
  { semitones: 7, name: "Perfect 5th", degree: "5", feel: "Hollow and stable. The power chord interval." },
  { semitones: 8, name: "Minor 6th", degree: "b6", feel: "Wide and bittersweet." },
  { semitones: 9, name: "Major 6th", degree: "6", feel: "Warm and open. The color note of Dorian." },
  { semitones: 10, name: "Minor 7th", degree: "b7", feel: "Bluesy. The color note of Mixolydian and dominant 7th chords." },
  { semitones: 11, name: "Major 7th", degree: "7", feel: "Dreamy and tense, one fret below the octave." },
  { semitones: 12, name: "Octave", degree: "8", feel: "The same note, higher." },
];

export function intervalOf(semitones: number): Interval {
  const found = INTERVALS.find((item) => item.semitones === semitones);
  if (!found) throw new Error(`Unknown interval ${semitones}`);
  return found;
}

export function degreeOf(root: number, midi: number): string {
  const gap = pitchClass(midi - root);
  return gap === 0 ? "R" : intervalOf(gap).degree;
}

export type Scale = { id: string; name: string; steps: number[]; tip: string };

export const SCALES: Scale[] = [
  { id: "minor-pent", name: "Minor pentatonic", steps: [0, 3, 5, 7, 10], tip: "The backbone of classic rock solos. Land phrases on R, b3, or 5." },
  { id: "major-pent", name: "Major pentatonic", steps: [0, 2, 4, 7, 9], tip: "Sweeter than minor pentatonic. Lean on the 3 and 6 over major chords." },
  { id: "blues", name: "Blues scale", steps: [0, 3, 5, 6, 7, 10], tip: "Pass through the b5 on the way to 4 or 5. Don't sit on it." },
  { id: "major", name: "Major (Ionian)", steps: [0, 2, 4, 5, 7, 9, 11], tip: "Bright and resolved. The 7 pulls up to the root." },
  { id: "minor", name: "Natural minor (Aeolian)", steps: [0, 2, 3, 5, 7, 8, 10], tip: "The b6 gives it a darker sound than minor pentatonic." },
  { id: "dorian", name: "Dorian", steps: [0, 2, 3, 5, 7, 9, 10], tip: "Minor with a raised 6. Emphasize that 6 over a minor vamp." },
  { id: "mixolydian", name: "Mixolydian", steps: [0, 2, 4, 5, 7, 9, 10], tip: "Major with a b7. Emphasize the b7 over a dominant or major vamp." },
  { id: "major-arp", name: "Major arpeggio", steps: [0, 4, 7], tip: "Only chord tones. Aim for the 3 when the chord changes." },
  { id: "minor-arp", name: "Minor arpeggio", steps: [0, 3, 7], tip: "Only chord tones. Aim for the b3 when the chord changes." },
  { id: "dom7-arp", name: "Dominant 7 arpeggio", steps: [0, 4, 7, 10], tip: "The 3 and b7 together define the dominant sound." },
];

export function scaleById(id: string): Scale {
  const found = SCALES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown scale ${id}`);
  return found;
}

export type ChordQuality = { id: string; name: string; suffix: string; steps: number[] };

export const QUALITIES: ChordQuality[] = [
  { id: "major", name: "Major", suffix: "", steps: [0, 4, 7] },
  { id: "minor", name: "Minor", suffix: "m", steps: [0, 3, 7] },
  { id: "sus2", name: "Sus2", suffix: "sus2", steps: [0, 2, 7] },
  { id: "sus4", name: "Sus4", suffix: "sus4", steps: [0, 5, 7] },
  { id: "dim", name: "Diminished", suffix: "dim", steps: [0, 3, 6] },
  { id: "dom7", name: "Dominant 7", suffix: "7", steps: [0, 4, 7, 10] },
  { id: "maj7", name: "Major 7", suffix: "maj7", steps: [0, 4, 7, 11] },
  { id: "min7", name: "Minor 7", suffix: "m7", steps: [0, 3, 7, 10] },
];

export function qualityById(id: string): ChordQuality {
  const found = QUALITIES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown chord quality ${id}`);
  return found;
}

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const LETTER_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

export const KEY_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

/** Spells the note `semitones` above a root with the letter that fits the interval. */
export function spell(rootName: string, semitones: number): string {
  const letter = LETTERS.indexOf(rootName[0]);
  const acc = rootName[1] === "#" ? 1 : rootName[1] === "b" ? -1 : 0;
  const rootPc = pitchClass(LETTER_PC[letter] + acc);
  const gap = pitchClass(semitones);
  const target = pitchClass(rootPc + gap);
  // The tritone reads as a b5, which is the fifth letter.
  const steps = LETTER_STEPS[gap];
  const next = (letter + steps) % 7;
  const diff = pitchClass(target - LETTER_PC[next] + 6) - 6;
  if (diff === 0) return LETTERS[next];
  if (diff === 1) return `${LETTERS[next]}#`;
  if (diff === -1) return `${LETTERS[next]}b`;
  return (acc < 0 ? FLAT_NAMES : SHARP_NAMES)[target];
}

export function chordName(rootName: string, qualityId: string): string {
  return `${rootName}${qualityById(qualityId).suffix}`;
}

export function chordTones(rootName: string, qualityId: string): string[] {
  return qualityById(qualityId).steps.map((step) => spell(rootName, step));
}

/** Every scale tone on the neck inside a fret window, low to high. */
export function scaleSpots(rootPc: number, steps: number[], fretMin: number, fretMax: number, strings = [0, 1, 2, 3, 4, 5]): Spot[] {
  const spots: Spot[] = [];
  for (const string of strings) {
    for (let fret = fretMin; fret <= fretMax; fret++) {
      if (steps.includes(pitchClass(midiAt(string, fret) - rootPc))) spots.push({ string, fret });
    }
  }
  return spots;
}

/** Ascending pitches for playback, without repeated unisons. */
export function ascendingMidis(spots: Spot[]): number[] {
  return [...new Set(spots.map((spot) => midiAt(spot.string, spot.fret)))].sort((a, b) => a - b);
}

/** Fret of a root on a string, kept in a comfortable range. */
export function rootFret(string: number, pc: number, min = 3): number {
  const fret = pitchClass(pc - midiAt(string, 0));
  return fret < min ? fret + 12 : fret;
}

/** A nearby spot that sounds `semitones` above `from`, preferring the next string up. */
export function intervalSpot(from: Spot, semitones: number): Spot {
  const target = midiAt(from.string, from.fret) + semitones;
  const options: Spot[] = [];
  for (let string = from.string; string <= Math.min(5, from.string + 2); string++) {
    const fret = target - midiAt(string, 0);
    if (fret >= 1 && fret <= 15) options.push({ string, fret });
  }
  const cost = (spot: Spot) => Math.abs(spot.fret - from.fret) + (spot.string - from.string) * 0.5;
  return options.sort((a, b) => cost(a) - cost(b))[0];
}

/** A close-voiced triad on three neighboring strings. inversion 0 = root position. */
export function triadVoicing(rootPc: number, qualityId: string, lowString: number, inversion: number): Spot[] {
  const steps = qualityById(qualityId).steps.slice(0, 3);
  const order = [0, 1, 2].map((i) => steps[(i + inversion) % 3]);
  for (let fret = 1; fret <= 14; fret++) {
    const low = midiAt(lowString, fret);
    if (pitchClass(low - rootPc) !== order[0]) continue;
    const spots: Spot[] = [{ string: lowString, fret }];
    let prev = low;
    for (let i = 1; i < 3; i++) {
      let midi = prev + 1;
      while (pitchClass(midi - rootPc) !== order[i]) midi++;
      spots.push({ string: lowString + i, fret: midi - midiAt(lowString + i, 0) });
      prev = midi;
    }
    if (spots.every((spot) => spot.fret >= 0 && spot.fret <= 15)) return spots;
  }
  throw new Error("No triad voicing in range");
}

/** Five minor pentatonic boxes, as fret offsets from the box 1 root on the low E string. */
const PENT_BOXES: number[][][] = [
  [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]],
  [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]],
  [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]],
  [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]],
  [[10, 12], [10, 12], [9, 12], [9, 12], [10, 12], [10, 12]],
];

export function pentatonicBox(rootPc: number, box: number): Spot[] {
  let base = pitchClass(rootPc - 40);
  const shape = PENT_BOXES[box - 1];
  const top = Math.max(...shape.flat());
  if (base + top > 15) base -= 12;
  return shape.flatMap((frets, string) => frets.map((offset) => ({ string, fret: base + offset })));
}

export function fretWindow(spots: Spot[], pad = 1): [number, number] {
  const frets = spots.map((spot) => spot.fret);
  let min = Math.max(0, Math.min(...frets) - pad);
  let max = Math.min(17, Math.max(...frets) + pad);
  while (max - min < 4) {
    if (max < 15 || min === 0) max++;
    else min--;
  }
  return [min, max];
}

export const NUMERALS = ["I", "ii", "iii", "IV", "V", "vi"];
const DIATONIC = ["major", "minor", "minor", "major", "major", "minor"];

/** The six main chords of a major key, I through vi. */
export function diatonicChords(key: string): string[] {
  const steps = scaleById("major").steps;
  return DIATONIC.map((q, i) => chordName(spell(key, steps[i]), q));
}
