export const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

/** Open-string MIDI notes, low E to high E. Low E is E2, MIDI 40, 82.41 Hz. */
export const OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const;
export const STRING_LABELS = ["Low E", "A", "D", "G", "B", "High E"] as const;
export const STRING_SHORT = ["E", "A", "D", "G", "B", "e"] as const;

export type AccidentalStyle = "sharp" | "flat" | "both";

export function midiAt(stringIndex: number, fret: number, tuningOffset = 0): number {
  return OPEN_MIDI[stringIndex] + fret + tuningOffset;
}

export function frequencyForMidi(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function noteName(midi: number, style: AccidentalStyle = "sharp"): string {
  const pc = pitchClass(midi);
  if (style === "flat") return FLAT_NAMES[pc];
  return SHARP_NAMES[pc];
}

export function noteLabel(midi: number, style: AccidentalStyle = "both"): string {
  const pc = pitchClass(midi);
  const sharp = SHARP_NAMES[pc];
  const flat = FLAT_NAMES[pc];
  if (style === "sharp" || sharp === flat) return sharp;
  if (style === "flat") return flat;
  return `${sharp}/${flat}`;
}

export function namesMatch(answer: string, midi: number): boolean {
  const pc = pitchClass(midi);
  return answer === SHARP_NAMES[pc] || answer === FLAT_NAMES[pc] || answer === noteLabel(midi, "both");
}

export function isNatural(midi: number): boolean {
  return !noteName(midi, "sharp").includes("#");
}

export function positionsForPitchClass(
  pc: number,
  strings: number[],
  fretMin: number,
  fretMax: number,
  tuningOffset = 0,
): { string: number; fret: number }[] {
  const found: { string: number; fret: number }[] = [];
  for (const string of strings) {
    for (let fret = fretMin; fret <= fretMax; fret++) {
      if (pitchClass(midiAt(string, fret, tuningOffset)) === pc) found.push({ string, fret });
    }
  }
  return found;
}

export function octaveShape(stringIndex: number, fret: number): { string: number; fret: number } | null {
  if (stringIndex > 3 || fret > 12) return null;
  const string = stringIndex + 2;
  // Shapes that cross the G-to-B major third need one extra fret.
  const shift = stringIndex >= 2 ? 3 : 2;
  const next = fret + shift;
  if (next > 15) return null;
  return { string, fret: next };
}

export const E_MINOR_PENT_BOX1_OPEN: { string: number; fret: number }[] = [
  { string: 0, fret: 0 },
  { string: 0, fret: 3 },
  { string: 1, fret: 0 },
  { string: 1, fret: 2 },
  { string: 2, fret: 0 },
  { string: 2, fret: 2 },
  { string: 3, fret: 0 },
  { string: 3, fret: 2 },
  { string: 4, fret: 0 },
  { string: 4, fret: 3 },
  { string: 5, fret: 0 },
  { string: 5, fret: 3 },
];

export const E_MINOR_PENT_BOX1_12: { string: number; fret: number }[] = E_MINOR_PENT_BOX1_OPEN.map((p) => ({
  string: p.string,
  fret: p.fret + 12,
}));

/** Box 2 of E minor pentatonic, frets 3–5. */
export const E_MINOR_PENT_BOX2: { string: number; fret: number }[] = [
  { string: 0, fret: 3 },
  { string: 0, fret: 5 },
  { string: 1, fret: 2 },
  { string: 1, fret: 5 },
  { string: 2, fret: 2 },
  { string: 2, fret: 5 },
  { string: 3, fret: 2 },
  { string: 3, fret: 4 },
  { string: 4, fret: 3 },
  { string: 4, fret: 5 },
  { string: 5, fret: 3 },
  { string: 5, fret: 5 },
];

export function powerChord(rootString: 0 | 1, rootFret: number): { string: number; fret: number }[] {
  return [
    { string: rootString, fret: rootFret },
    { string: rootString + 1, fret: rootFret + 2 },
    { string: rootString + 2, fret: rootFret + 2 },
  ];
}

export function noteKey(stringIndex: number, fret: number): string {
  return `${stringIndex}:${fret}`;
}

export type Position = { string: number; fret: number };

export function parseNoteKey(key: string): Position | null {
  const match = /^([0-5]):(\d{1,2})$/.exec(key);
  if (!match) return null;
  const fret = Number(match[2]);
  return fret <= 24 ? { string: Number(match[1]), fret } : null;
}

/** "low E string", "A string" for use mid-sentence. */
export function stringName(stringIndex: number): string {
  const label = STRING_LABELS[stringIndex];
  return `${label.replace(/^(Low|High)/, (word) => word.toLowerCase())} string`;
}

export function listStrings(strings: number[]): string {
  const names = [...strings].sort((a, b) => a - b).map((s) => STRING_LABELS[s].replace(/^(Low|High)/, (w) => w.toLowerCase()));
  if (names.length === 1) return `the ${names[0]} string`;
  return `the ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} strings`;
}

export function describePosition({ string, fret }: Position): string {
  return fret === 0 ? `the open ${stringName(string)}` : `fret ${fret} on the ${stringName(string)}`;
}

/** A short hint that ties a fret to the nearest landmark. */
export function landmarkHint({ string, fret }: Position, style: AccidentalStyle = "sharp"): string {
  const name = (f: number) => noteLabel(midiAt(string, f), style);
  if (fret === 0) return "";
  if (fret === 12) return `Fret 12 repeats the open string, ${name(0)}, an octave up.`;
  if (fret > 12) return `Fret ${fret} has the same name as fret ${fret - 12}.`;
  const landmark = [0, 5, 7, 12].reduce((best, f) => (Math.abs(f - fret) < Math.abs(best - fret) ? f : best));
  if (landmark === fret) return `Memorize fret ${fret} as a landmark for finding nearby notes.`;
  const steps = Math.abs(fret - landmark);
  const from = landmark === 0 ? `the open string (${name(0)})` : `fret ${landmark} (${name(landmark)})`;
  return `That is ${steps} ${steps === 1 ? "fret" : "frets"} ${fret > landmark ? "up" : "down"} from ${from}.`;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)];
}

/** Four distinct answers: the right one and three others, spelled in one style. */
export function choicesFor(
  midi: number,
  style: AccidentalStyle,
  rand: () => number,
  naturalsOnly = false,
): string[] {
  const target = pitchClass(midi);
  const pool = Array.from({ length: 12 }, (_, pc) => pc).filter(
    (pc) => pc !== target && (!naturalsOnly || isNatural(pc)),
  );
  const wrong = shuffle(pool, rand).slice(0, 3);
  return shuffle([target, ...wrong], rand).map((pc) => noteLabel(pc, style));
}

export function otherChoices(answer: string, pool: readonly string[], rand: () => number, count = 4): string[] {
  const wrong = shuffle([...new Set(pool)].filter((item) => item !== answer), rand).slice(0, count - 1);
  return shuffle([answer, ...wrong], rand);
}

export type Interval = { semitones: number; name: string; short: string; feel: string };

export const INTERVALS: Interval[] = [
  { semitones: 2, name: "Major 2nd", short: "2", feel: "A whole step, two frets on one string." },
  { semitones: 3, name: "Minor 3rd", short: "b3", feel: "Three frets. The darker third in a minor chord." },
  { semitones: 4, name: "Major 3rd", short: "3", feel: "Four frets. The brighter third in a major chord." },
  { semitones: 5, name: "Perfect 4th", short: "4", feel: "Five frets, or the same fret one string higher (except G to B)." },
  { semitones: 7, name: "Perfect 5th", short: "5", feel: "Seven frets. The top note of a power chord." },
  { semitones: 9, name: "Major 6th", short: "6", feel: "Nine frets. A sweet, open sound." },
  { semitones: 10, name: "Minor 7th", short: "b7", feel: "Ten frets. The bluesy note in a dominant 7th chord." },
  { semitones: 12, name: "Octave", short: "8", feel: "Twelve frets. The same note, higher." },
];

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
export const MINOR_PENTATONIC = [0, 3, 5, 7, 10];

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

/** Spells a major scale with one of each letter, so F major has Bb and E major has G#. */
export function majorScaleNames(tonic: string): string[] {
  const letter = LETTERS.indexOf(tonic[0]);
  const rootPc = pitchClass(LETTER_PC[letter] + (tonic[1] === "#" ? 1 : tonic[1] === "b" ? -1 : 0));
  return MAJOR_SCALE.map((step, degree) => {
    const index = (letter + degree) % 7;
    const diff = ((rootPc + step - LETTER_PC[index] + 18) % 12) - 6;
    return LETTERS[index] + (diff > 0 ? "#".repeat(diff) : "b".repeat(-diff));
  });
}

export function pcOf(name: string): number {
  const letter = LETTERS.indexOf(name[0]);
  const shift = [...name.slice(1)].reduce((sum, ch) => sum + (ch === "#" ? 1 : ch === "b" ? -1 : 0), 0);
  return pitchClass(LETTER_PC[letter] + shift);
}

const DEGREES = ["R", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];
export function degreeLabel(midi: number, rootPc: number): string {
  return DEGREES[pitchClass(midi - rootPc)];
}

/**
 * One of the five minor pentatonic boxes. Box 1 starts with the root on the low E string.
 * Each box takes two scale notes per string, moving up the scale in order.
 */
export function pentatonicBox(rootPc: number, box: number): Position[] {
  const rootFret = pitchClass(rootPc - OPEN_MIDI[0]);
  let midi = OPEN_MIDI[0] + rootFret + MINOR_PENTATONIC[(box - 1) % 5];
  const notes: Position[] = [];
  for (let i = 0; i < 12; i++) {
    const string = Math.floor(i / 2);
    notes.push({ string, fret: midi - OPEN_MIDI[string] });
    do midi++;
    while (!MINOR_PENTATONIC.includes(pitchClass(midi - rootPc)));
  }
  const lowest = Math.min(...notes.map((n) => n.fret));
  const shift = lowest < 0 ? 12 : lowest >= 12 ? -12 : 0;
  return notes.map((n) => ({ ...n, fret: n.fret + shift }));
}

export type TriadQuality = "major" | "minor";

/** Close-voiced triads on the G, B and high E strings, lowest first, frets 0 to 14. */
export function topTriads(rootPc: number, quality: TriadQuality): { inversion: number; notes: Position[] }[] {
  const tones = [0, quality === "major" ? 4 : 3, 7].map((step) => pitchClass(rootPc + step));
  const found: { inversion: number; notes: Position[] }[] = [];
  for (let fret = 0; fret <= 12; fret++) {
    const low = midiAt(3, fret);
    const inversion = tones.indexOf(pitchClass(low));
    if (inversion < 0) continue;
    const notes: Position[] = [{ string: 3, fret }];
    let midi = low;
    for (let i = 1; i < 3; i++) {
      const next = tones[(inversion + i) % 3];
      midi += pitchClass(next - midi);
      notes.push({ string: 3 + i, fret: midi - OPEN_MIDI[3 + i] });
    }
    if (notes.every((n) => n.fret >= 0 && n.fret <= 14)) found.push({ inversion, notes });
  }
  return found;
}
