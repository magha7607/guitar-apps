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
  const shift = stringIndex === 2 ? 3 : 2;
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
