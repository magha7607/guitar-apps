export type Mode = "major" | "minor";

export type CircleKey = {
  id: string;
  major: string;
  minor: string;
  accidentals: number;
  signature: string;
};

export type DiatonicChord = {
  roman: string;
  name: string;
  degree: number;
};

export type ProgressionStep = {
  roman: string;
  bars: number;
};

export type Progression = {
  id: string;
  name: string;
  numerals: string;
  mode: Mode;
  defaultKey: string;
  pattern: string;
  style: string;
  steps: ProgressionStep[];
};

export type SoloNote = {
  s: number;
  f: number;
  beat: number;
};

export type Solo = {
  progressionId: string;
  scale: "major pentatonic" | "minor pentatonic" | "blues";
  tip: string;
  notes: SoloNote[];
};

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const SHARP_ORDER = ["F", "C", "G", "D", "A", "E", "B"];
const FLAT_ORDER = ["B", "E", "A", "D", "G", "C", "F"];

export const CIRCLE: CircleKey[] = [
  { id: "C", major: "C", minor: "Am", accidentals: 0, signature: "No sharps or flats" },
  { id: "G", major: "G", minor: "Em", accidentals: 1, signature: "1 sharp: F#" },
  { id: "D", major: "D", minor: "Bm", accidentals: 2, signature: "2 sharps: F#, C#" },
  { id: "A", major: "A", minor: "F#m", accidentals: 3, signature: "3 sharps: F#, C#, G#" },
  { id: "E", major: "E", minor: "C#m", accidentals: 4, signature: "4 sharps: F#, C#, G#, D#" },
  { id: "B", major: "B", minor: "G#m", accidentals: 5, signature: "5 sharps: F#, C#, G#, D#, A#" },
  { id: "F#", major: "F#", minor: "D#m", accidentals: 6, signature: "6 sharps: F#, C#, G#, D#, A#, E#" },
  { id: "Db", major: "Db", minor: "Bbm", accidentals: -5, signature: "5 flats: Bb, Eb, Ab, Db, Gb" },
  { id: "Ab", major: "Ab", minor: "Fm", accidentals: -4, signature: "4 flats: Bb, Eb, Ab, Db" },
  { id: "Eb", major: "Eb", minor: "Cm", accidentals: -3, signature: "3 flats: Bb, Eb, Ab" },
  { id: "Bb", major: "Bb", minor: "Gm", accidentals: -2, signature: "2 flats: Bb, Eb" },
  { id: "F", major: "F", minor: "Dm", accidentals: -1, signature: "1 flat: Bb" },
];

export const MAJOR_KEYS = CIRCLE.map((key) => key.major);
export const MINOR_KEYS = CIRCLE.map((key) => key.minor);

function parseNote(name: string): { letter: string; pc: number } {
  const letter = name[0];
  const accidental = name.slice(1);
  const base = LETTER_PC[LETTERS.indexOf(letter as (typeof LETTERS)[number])];
  const delta = accidental === "#" ? 1 : accidental === "b" ? -1 : accidental === "##" ? 2 : accidental === "bb" ? -2 : 0;
  return { letter, pc: (base + delta + 12) % 12 };
}

function spell(letter: string, pc: number): string {
  const natural = LETTER_PC[LETTERS.indexOf(letter as (typeof LETTERS)[number])];
  let diff = (pc - natural + 12) % 12;
  if (diff > 6) diff -= 12;
  if (diff === 0) return letter;
  if (diff === 1) return `${letter}#`;
  if (diff === -1) return `${letter}b`;
  if (diff === 2) return `${letter}##`;
  return `${letter}bb`;
}

export function keyById(id: string): CircleKey {
  return CIRCLE.find((key) => key.major === id || key.minor === id || key.id === id) ?? CIRCLE[0];
}

export function signatureNotes(key: CircleKey): string[] {
  if (key.accidentals > 0) return SHARP_ORDER.slice(0, key.accidentals).map((letter) => `${letter}#`);
  if (key.accidentals < 0) return FLAT_ORDER.slice(0, -key.accidentals).map((letter) => `${letter}b`);
  return [];
}

export function scaleNotes(tonic: string, minor: boolean): string[] {
  const intervals = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const parsed = parseNote(tonic);
  const start = LETTERS.indexOf(parsed.letter as (typeof LETTERS)[number]);
  return intervals.map((interval, index) => {
    const letter = LETTERS[(start + index) % 7];
    return spell(letter, (parsed.pc + interval) % 12);
  });
}

export function diatonicChords(majorKey: string): DiatonicChord[] {
  const notes = scaleNotes(majorKey, false);
  const qualities = ["", "m", "m", "", "", "m", "dim"];
  const romans = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  return notes.map((note, index) => ({
    roman: romans[index],
    name: `${note}${qualities[index]}`,
    degree: index + 1,
  }));
}

export function neighbors(majorKey: string): { iv: CircleKey; v: CircleKey; relative: string } {
  const index = CIRCLE.findIndex((key) => key.major === majorKey);
  const current = CIRCLE[index] ?? CIRCLE[0];
  return {
    iv: CIRCLE[(index + CIRCLE.length - 1) % CIRCLE.length],
    v: CIRCLE[(index + 1) % CIRCLE.length],
    relative: current.minor,
  };
}

function majorRoot(keyId: string, mode: Mode): string {
  if (mode === "major") return keyId;
  return keyById(keyId).major;
}

function minorRoot(keyId: string): string {
  return keyId.endsWith("m") ? keyId.slice(0, -1) : keyId;
}

export function chordFor(keyId: string, mode: Mode, roman: string): string {
  if (mode === "minor") {
    const tonic = minorRoot(keyId);
    const notes = scaleNotes(tonic, true);
    if (roman === "i") return `${notes[0]}m`;
    if (roman === "VII") return notes[6];
    if (roman === "VI") return notes[5];
    if (roman === "V") return notes[4];
    if (roman === "III") return notes[2];
    if (roman === "iv") return `${notes[3]}m`;
    if (roman === "v") return `${notes[4]}m`;
    return `${notes[0]}m`;
  }
  const chords = diatonicChords(majorRoot(keyId, mode));
  const borrowed: Record<string, number> = { bIII: 2, bVI: 5, bVII: 6 };
  if (roman in borrowed) return scaleNotes(keyId, true)[borrowed[roman]];
  const seventh = roman.endsWith("7");
  const bare = seventh ? roman.slice(0, -1) : roman;
  const found = chords.find((chord) => chord.roman === bare);
  if (!found) return chords[0].name;
  return seventh ? `${found.name}7` : found.name;
}

export function realize(progression: Progression, keyId: string): { roman: string; name: string; bars: number }[] {
  return progression.steps.map((step) => ({
    roman: step.roman,
    name: chordFor(keyId, progression.mode, step.roman),
    bars: step.bars,
  }));
}

export function keysFor(mode: Mode): string[] {
  return mode === "major" ? MAJOR_KEYS : MINOR_KEYS;
}

const MAJOR_PENT = [0, 2, 4, 7, 9];
const MINOR_PENT = [0, 3, 5, 7, 10];
const BLUES = [0, 3, 5, 6, 7, 10];

export function scalePcs(keyId: string, scale: Solo["scale"]): number[] {
  const tonic = scale === "major pentatonic" ? parseNote(keyId).pc : parseNote(minorRoot(keyId)).pc;
  const intervals = scale === "major pentatonic" ? MAJOR_PENT : scale === "blues" ? BLUES : MINOR_PENT;
  return intervals.map((interval) => (tonic + interval) % 12);
}

export function notePc(note: SoloNote): number {
  const open = [40, 45, 50, 55, 59, 64];
  return (open[note.s] + note.f) % 12;
}

export function noteName(note: SoloNote, keyId: string, scale: Solo["scale"]): string {
  const pc = notePc(note);
  const tonicName = scale === "major pentatonic" ? keyId : minorRoot(keyId);
  const tonic = parseNote(tonicName);
  const intervals = scale === "major pentatonic" ? MAJOR_PENT : scale === "blues" ? BLUES : MINOR_PENT;
  const letters = scale === "major pentatonic" ? [0, 1, 2, 4, 5] : scale === "blues" ? [0, 2, 3, 4, 4, 6] : [0, 2, 3, 4, 6];
  const index = intervals.findIndex((interval) => (tonic.pc + interval) % 12 === pc);
  if (index < 0) return spell(LETTERS[0], pc);
  const start = LETTERS.indexOf(tonic.letter as (typeof LETTERS)[number]);
  const letter = LETTERS[(start + letters[index]) % 7];
  return spell(letter, pc);
}

function bar(steps: string[]): ProgressionStep[] {
  return steps.map((roman) => ({ roman, bars: 1 }));
}

export const PROGRESSIONS: Progression[] = [
  { id: "pop", name: "Pop", numerals: "I–V–vi–IV", mode: "major", defaultKey: "G", pattern: "campfire", style: "A bright four-chord loop used by many modern pop songs.", steps: bar(["I", "V", "vi", "IV"]) },
  { id: "folk", name: "Folk", numerals: "I–IV–V", mode: "major", defaultKey: "G", pattern: "folk", style: "The three-chord frame behind a great many folk and campfire songs.", steps: bar(["I", "IV", "V"]) },
  { id: "sensitive", name: "Sensitive", numerals: "vi–IV–I–V", mode: "major", defaultKey: "C", pattern: "ballad", style: "The same pop chords, started on the relative minor for a softer lift.", steps: bar(["vi", "IV", "I", "V"]) },
  { id: "jazz", name: "Jazz turnaround", numerals: "ii–V–I", mode: "major", defaultKey: "C", pattern: "straight", style: "The basic jazz cadence: a minor chord, the dominant, then home.", steps: bar(["ii", "V", "I"]) },
  {
    id: "blues",
    name: "12-bar blues",
    numerals: "I7–IV7–V7",
    mode: "major",
    defaultKey: "E",
    pattern: "straight",
    style: "The standard 12-bar blues form, played here with dominant seventh chords.",
    steps: bar(["I7", "I7", "I7", "I7", "IV7", "IV7", "I7", "I7", "V7", "IV7", "I7", "V7"]),
  },
  { id: "doo-wop", name: "50s doo-wop", numerals: "I–vi–IV–V", mode: "major", defaultKey: "C", pattern: "ballad", style: "The 1950s doo-wop loop, one chord per bar.", steps: bar(["I", "vi", "IV", "V"]) },
  { id: "minor-rock", name: "Minor rock", numerals: "i–VII–VI–VII", mode: "minor", defaultKey: "Am", pattern: "eighths", style: "A minor-rock loop that rocks between the tonic and the flat seventh.", steps: bar(["i", "VII", "VI", "VII"]) },
  { id: "arena", name: "Arena rock", numerals: "I–bVII–IV–I", mode: "major", defaultKey: "D", pattern: "eighths", style: "The Mixolydian loop behind countless hard-rock anthems. The borrowed bVII gives it swagger.", steps: bar(["I", "bVII", "IV", "I"]) },
  { id: "grunge", name: "Grunge lift", numerals: "I–bIII–IV", mode: "major", defaultKey: "A", pattern: "downstrokes", style: "Three major chords a minor third and a step apart. A staple of early-90s Seattle rock.", steps: [{ roman: "I", bars: 2 }, { roman: "bIII", bars: 1 }, { roman: "IV", bars: 1 }] },
  { id: "power-ballad", name: "Power ballad", numerals: "i–VI–III–VII", mode: "minor", defaultKey: "Em", pattern: "ballad", style: "A wide, cinematic minor loop. Build from soft picking to full strums.", steps: bar(["i", "VI", "III", "VII"]) },
  { id: "minor-blues-rock", name: "Minor blues rock", numerals: "i–iv–v–i", mode: "minor", defaultKey: "Em", pattern: "eighths", style: "A dark, driving frame for bluesy lead lines.", steps: bar(["i", "iv", "v", "i"]) },
  { id: "andalusian", name: "Andalusian", numerals: "i–VII–VI–V", mode: "minor", defaultKey: "Am", pattern: "ballad", style: "The descending Andalusian cadence, ending on the major dominant.", steps: bar(["i", "VII", "VI", "V"]) },
];

function n(s: number, f: number, beat: number): SoloNote {
  return { s, f, beat };
}

export const SOLOS: Solo[] = [
  {
    progressionId: "pop",
    scale: "major pentatonic",
    tip: "When the I chord returns, land on its root, third, or fifth.",
    notes: [n(5, 3, 0), n(4, 3, 1), n(3, 0, 2), n(3, 2, 3), n(4, 3, 4), n(5, 3, 5), n(4, 0, 6), n(3, 0, 7), n(3, 2, 8), n(4, 3, 9), n(5, 3, 10), n(4, 3, 11), n(3, 0, 12), n(4, 0, 13), n(3, 2, 14), n(5, 3, 15)],
  },
  {
    progressionId: "folk",
    scale: "major pentatonic",
    tip: "On the IV chord, lean on its root or third. On the V chord, lean on its root or fifth.",
    notes: [n(3, 0, 0), n(3, 2, 1), n(4, 0, 2), n(4, 3, 3), n(5, 3, 4), n(4, 3, 5), n(3, 2, 6), n(3, 0, 7), n(4, 0, 8), n(3, 2, 9), n(4, 3, 10), n(5, 3, 11), n(4, 3, 12), n(3, 0, 13), n(4, 0, 14), n(3, 0, 15)],
  },
  {
    progressionId: "sensitive",
    scale: "major pentatonic",
    tip: "The safe landing notes are the root, third, and fifth of the current chord.",
    notes: [n(4, 1, 0), n(3, 0, 1), n(3, 2, 2), n(4, 1, 3), n(5, 0, 4), n(4, 1, 5), n(3, 2, 6), n(3, 0, 7), n(4, 1, 8), n(5, 3, 9), n(5, 0, 10), n(4, 1, 11), n(3, 0, 12), n(3, 2, 13), n(4, 1, 14), n(3, 0, 15)],
  },
  {
    progressionId: "jazz",
    scale: "major pentatonic",
    tip: "Resolve to the root or third when the I chord arrives. Those notes settle the ii–V–I.",
    notes: [n(3, 2, 0), n(4, 1, 1), n(5, 0, 2), n(4, 1, 3), n(3, 0, 4), n(3, 2, 5), n(4, 1, 6), n(5, 3, 7), n(5, 0, 8), n(4, 1, 9), n(3, 2, 10), n(3, 0, 11), n(4, 1, 12), n(5, 0, 13), n(4, 1, 14), n(3, 0, 15)],
  },
  {
    progressionId: "blues",
    scale: "blues",
    tip: "Touch the blue note briefly, then resolve to the fifth or the root.",
    notes: [n(5, 0, 0), n(5, 3, 1), n(4, 0, 2), n(4, 3, 3), n(3, 0, 4), n(3, 2, 5), n(3, 3, 6), n(3, 2, 7), n(5, 0, 8), n(4, 3, 9), n(3, 3, 10), n(3, 0, 11), n(4, 0, 12), n(5, 0, 13), n(3, 3, 14), n(5, 0, 15)],
  },
  {
    progressionId: "doo-wop",
    scale: "major pentatonic",
    tip: "Hold the root or third over the I chord, and the root or third of vi over the minor chord.",
    notes: [n(3, 0, 0), n(4, 1, 1), n(5, 0, 2), n(5, 3, 3), n(4, 1, 4), n(3, 2, 5), n(3, 0, 6), n(4, 1, 7), n(5, 0, 8), n(4, 1, 9), n(3, 0, 10), n(3, 2, 11), n(4, 3, 12), n(5, 3, 13), n(4, 1, 14), n(3, 0, 15)],
  },
  {
    progressionId: "minor-rock",
    scale: "minor pentatonic",
    tip: "Target the root or minor third over the i chord, and the root of VII over that chord.",
    notes: [n(5, 0, 0), n(5, 3, 1), n(4, 1, 2), n(4, 3, 3), n(3, 0, 4), n(3, 2, 5), n(4, 1, 6), n(5, 0, 7), n(4, 3, 8), n(5, 3, 9), n(4, 1, 10), n(3, 2, 11), n(4, 1, 12), n(5, 0, 13), n(4, 3, 14), n(5, 0, 15)],
  },
  {
    progressionId: "arena",
    scale: "major pentatonic",
    tip: "Lean on the root and fifth over bVII, and land on the third of IV before coming home.",
    notes: [n(3, 7, 0), n(3, 9, 0.5), n(4, 7, 1), n(4, 10, 2), n(4, 7, 3), n(3, 9, 4), n(3, 7, 5), n(2, 9, 6), n(3, 7, 7), n(3, 9, 8), n(4, 7, 8.5), n(4, 10, 9), n(5, 7, 10), n(5, 10, 11), n(5, 7, 12), n(4, 10, 13), n(4, 7, 14), n(3, 7, 15)],
  },
  {
    progressionId: "grunge",
    scale: "minor pentatonic",
    tip: "Minor pentatonic over major chords is the classic grunge clash. Dig in and repeat short cells.",
    notes: [n(2, 7, 0), n(3, 5, 0.5), n(3, 7, 1), n(3, 5, 2), n(2, 7, 3), n(4, 5, 4), n(4, 8, 5), n(4, 5, 5.5), n(3, 7, 6), n(3, 5, 7), n(4, 8, 8), n(5, 8, 9), n(5, 5, 10), n(4, 8, 11), n(4, 5, 12), n(3, 7, 13), n(3, 5, 14), n(2, 7, 15)],
  },
  {
    progressionId: "power-ballad",
    scale: "minor pentatonic",
    tip: "Play fewer notes and hold them. Add slow vibrato to every long note.",
    notes: [n(4, 12, 0), n(4, 15, 1.5), n(5, 12, 2), n(5, 15, 4), n(5, 12, 6), n(4, 15, 7), n(4, 12, 8), n(3, 14, 9), n(3, 12, 10), n(3, 14, 12), n(4, 12, 13), n(3, 14, 14), n(2, 14, 15)],
  },
  {
    progressionId: "minor-blues-rock",
    scale: "blues",
    tip: "Pass through the blue note on the way to the fifth. Keep the eighth notes even.",
    notes: [n(2, 14, 0), n(3, 12, 0.5), n(3, 14, 1), n(3, 15, 1.5), n(4, 12, 2), n(4, 15, 3), n(3, 14, 4), n(3, 12, 5), n(2, 14, 6), n(3, 12, 7), n(4, 12, 8), n(4, 15, 8.5), n(5, 12, 9), n(4, 15, 10), n(4, 12, 11), n(3, 15, 12), n(3, 14, 12.5), n(3, 12, 13), n(2, 14, 14), n(5, 12, 15)],
  },
  {
    progressionId: "andalusian",
    scale: "minor pentatonic",
    tip: "When the cadence reaches V, aim for that chord's root or fifth so the line points home.",
    notes: [n(4, 1, 0), n(5, 0, 1), n(4, 3, 2), n(5, 3, 3), n(4, 1, 4), n(3, 2, 5), n(3, 0, 6), n(4, 1, 7), n(5, 0, 8), n(4, 1, 9), n(3, 0, 10), n(3, 2, 11), n(4, 1, 12), n(5, 0, 13), n(4, 1, 14), n(5, 0, 15)],
  },
];

export function soloFor(progressionId: string): Solo {
  return SOLOS.find((solo) => solo.progressionId === progressionId) ?? SOLOS[0];
}

export function soloTab(solo: Solo): string[] {
  const bars = Math.ceil((Math.max(...solo.notes.map((note) => note.beat)) + 1) / 4);
  const rows = ["e", "B", "G", "D", "A", "E"].map((label) => `${label}|`);
  for (let slot = 0; slot < bars * 8; slot++) {
    const here = solo.notes.filter((note) => Math.round(note.beat * 2) === slot);
    if (here.length || slot % 2 === 0) {
      const width = Math.max(1, ...here.map((note) => String(note.f).length)) + 1;
      rows.forEach((_, r) => {
        const note = here.find((item) => 5 - item.s === r);
        rows[r] += (note ? String(note.f) : "").padEnd(width, "-");
      });
    }
    if (slot % 8 === 7) rows.forEach((_, r) => (rows[r] += "|"));
  }
  return rows;
}

/** True on the first beat of each chord in the loop. */
export function isChordStart(steps: { bars: number }[], beat: number): boolean {
  const total = steps.reduce((sum, step) => sum + step.bars, 0) * 4;
  let cursor = ((beat % total) + total) % total;
  for (const step of steps) {
    if (cursor === 0) return true;
    cursor -= step.bars * 4;
    if (cursor < 0) return false;
  }
  return false;
}

export function chordIndexAtBeat(steps: { bars: number }[], beat: number): number {
  const total = steps.reduce((sum, step) => sum + step.bars, 0) * 4;
  let cursor = ((beat % total) + total) % total;
  for (let index = 0; index < steps.length; index++) {
    const length = steps[index].bars * 4;
    if (cursor < length) return index;
    cursor -= length;
  }
  return 0;
}

export function scaleBoxFrets(notes: SoloNote[]): number[] {
  const fretted = notes.map((note) => note.f).filter((fret) => fret > 0);
  const low = fretted.length ? Math.min(...fretted) : 1;
  const high = Math.max(low + 3, ...notes.map((note) => note.f));
  const end = Math.min(15, Math.max(high, low + 3));
  const start = Math.max(1, Math.min(low, end - 3));
  const box = Array.from({ length: end - start + 1 }, (_, index) => start + index);
  return notes.some((note) => note.f === 0) || start === 1 ? [0, ...box] : box;
}

/** Moves the whole line by one interval so its shape and contour survive. */
export function transposeSolo(solo: Solo, fromKey: string, toKey: string, mode: Mode): SoloNote[] {
  const from = parseNote(mode === "major" ? fromKey : minorRoot(fromKey)).pc;
  const to = parseNote(mode === "major" ? toKey : minorRoot(toKey)).pc;
  const up = (to - from + 12) % 12;
  if (up === 0) return solo.notes;
  const frets = solo.notes.map((note) => note.f);
  const lo = Math.min(...frets);
  const hi = Math.max(...frets);
  const fits = [up, up - 12].filter((shift) => lo + shift >= 0 && hi + shift <= 15);
  const shift = fits.sort((a, b) => Math.abs(a) - Math.abs(b))[0] ?? up;
  return solo.notes.map((note) => ({ ...note, f: note.f + shift }));
}
