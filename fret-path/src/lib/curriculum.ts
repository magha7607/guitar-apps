import { RIFFS, soundingName, type Riff } from "./riffs";
import {
  E_MINOR_PENT_BOX1_12,
  E_MINOR_PENT_BOX1_OPEN,
  E_MINOR_PENT_BOX2,
  STRING_LABELS,
  isNatural,
  midiAt,
  noteLabel,
  noteName,
  octaveShape,
  pitchClass,
  positionsForPitchClass,
  powerChord,
  type AccidentalStyle,
} from "./theory";

export type Highlight = { string: number; fret: number };

export type Exercise =
  | {
      kind: "name-note";
      prompt: string;
      string: number;
      fret: number;
      choices: string[];
      answer: string;
      style: AccidentalStyle;
    }
  | {
      kind: "find-fret";
      prompt: string;
      string: number;
      fretMin: number;
      fretMax: number;
      pitchClasses: number[];
    }
  | {
      kind: "find-all";
      prompt: string;
      strings: number[];
      fretMin: number;
      fretMax: number;
      pitchClass: number;
    }
  | {
      kind: "hear-note";
      prompt: string;
      string: number;
      fret: number;
      choices: string[];
      answer: string;
    }
  | {
      kind: "next-step";
      prompt: string;
      riffId: string;
      index: number;
      ask: "note" | "fret";
      choices: string[];
      answer: string;
    }
  | {
      kind: "practice";
      prompt: string;
      detail: string;
      bpm: number;
      marks: Highlight[];
      frets: [number, number];
    };

export type Lesson = {
  id: string;
  title: string;
  exercises: Exercise[];
};

export type Unit = {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  lessons: Lesson[];
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function choicesFor(midi: number, style: AccidentalStyle, rand: () => number): string[] {
  const answer = style === "both" ? noteLabel(midi, "both") : noteName(midi, style === "flat" ? "flat" : "sharp");
  const pool = ["C", "D", "E", "F", "G", "A", "B", "C#", "D#", "F#", "G#", "A#", "Db", "Eb", "Gb", "Ab", "Bb"];
  const wrong = shuffle(
    pool.filter((name) => name !== answer && name !== noteName(midi, "sharp") && name !== noteName(midi, "flat")),
    rand,
  ).slice(0, 3);
  return shuffle([answer, ...wrong], rand);
}

function fretsIn(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

function nameLesson(
  id: string,
  title: string,
  string: number,
  fretMin: number,
  fretMax: number,
  style: AccidentalStyle,
  naturalsOnly: boolean,
  seed: number,
): Lesson {
  const rand = mulberry32(seed);
  const spots = fretsIn(fretMin, fretMax)
    .filter((fret) => !naturalsOnly || isNatural(midiAt(string, fret)))
    .map((fret) => ({ string, fret }));
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const spot = spots[Math.floor(rand() * spots.length)];
    const midi = midiAt(spot.string, spot.fret);
    const answer = style === "both" ? noteLabel(midi, "both") : noteName(midi, style === "flat" ? "flat" : "sharp");
    const hear = i % 4 === 3;
    exercises.push(
      hear
        ? {
            kind: "hear-note",
            prompt: `Listen. Which note is this on the ${STRING_LABELS[string]} string?`,
            string: spot.string,
            fret: spot.fret,
            choices: choicesFor(midi, style === "both" ? "sharp" : style, rand),
            answer: style === "flat" ? noteName(midi, "flat") : noteName(midi, "sharp"),
          }
        : {
            kind: "name-note",
            prompt: `Name the highlighted note on the ${STRING_LABELS[string]} string.`,
            string: spot.string,
            fret: spot.fret,
            choices: choicesFor(midi, style, rand),
            answer,
            style,
          },
    );
  }
  return { id, title, exercises };
}

function findLesson(
  id: string,
  title: string,
  strings: number[],
  fretMin: number,
  fretMax: number,
  style: AccidentalStyle,
  naturalsOnly: boolean,
  seed: number,
): Lesson {
  const rand = mulberry32(seed);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const string = strings[i % strings.length];
    const candidates = fretsIn(fretMin, fretMax).filter((fret) => !naturalsOnly || isNatural(midiAt(string, fret)));
    const fret = candidates[Math.floor(rand() * candidates.length)];
    const midi = midiAt(string, fret);
    const label = style === "flat" ? noteName(midi, "flat") : style === "both" ? noteLabel(midi, "both") : noteName(midi, "sharp");
    if (i % 3 === 2) {
      exercises.push({
        kind: "find-all",
        prompt: `Tap every ${label} from fret ${fretMin} to ${fretMax} on the ${strings.map((s) => STRING_LABELS[s]).join(" and ")}.`,
        strings,
        fretMin,
        fretMax,
        pitchClass: pitchClass(midi),
      });
    } else {
      const pcs = [pitchClass(midi)];
      exercises.push({
        kind: "find-fret",
        prompt: `Find ${label} on the ${STRING_LABELS[string]} string, frets ${fretMin} to ${fretMax}.`,
        string,
        fretMin,
        fretMax,
        pitchClasses: pcs,
      });
    }
  }
  return { id, title, exercises };
}

function octaveLesson(id: string, title: string, seed: number): Lesson {
  const rand = mulberry32(seed);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const string = i % 4;
    const fret = 1 + Math.floor(rand() * 8);
    const shape = octaveShape(string, fret);
    if (!shape) continue;
    const midi = midiAt(string, fret);
    if (i % 2 === 0) {
      exercises.push({
        kind: "find-fret",
        prompt: `The ${noteName(midi)} is on the ${STRING_LABELS[string]} string, fret ${fret}. Tap its octave on the ${STRING_LABELS[shape.string]} string.`,
        string: shape.string,
        fretMin: 0,
        fretMax: 15,
        pitchClasses: [pitchClass(midi)],
      });
    } else {
      exercises.push({
        kind: "name-note",
        prompt: `Same note, two strings over. Name the octave of fret ${fret} on the ${STRING_LABELS[string]} string.`,
        string: shape.string,
        fret: shape.fret,
        choices: choicesFor(midi, "sharp", rand),
        answer: noteName(midi, "sharp"),
        style: "sharp",
      });
    }
  }
  return { id, title, exercises };
}

function mixedLesson(id: string, title: string, seed: number): Lesson {
  const rand = mulberry32(seed);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const string = Math.floor(rand() * 6);
    const fret = Math.floor(rand() * 13);
    const midi = midiAt(string, fret);
    const mode = i % 4;
    if (mode === 0) {
      exercises.push({
        kind: "name-note",
        prompt: "Name the highlighted note.",
        string,
        fret,
        choices: choicesFor(midi, "both", rand),
        answer: noteLabel(midi, "both"),
        style: "both",
      });
    } else if (mode === 1) {
      exercises.push({
        kind: "find-fret",
        prompt: `Find ${noteLabel(midi, "both")} on the ${STRING_LABELS[string]} string.`,
        string,
        fretMin: 0,
        fretMax: 15,
        pitchClasses: [pitchClass(midi)],
      });
    } else if (mode === 2) {
      exercises.push({
        kind: "hear-note",
        prompt: "Listen, then name the note.",
        string,
        fret,
        choices: choicesFor(midi, "sharp", rand),
        answer: noteName(midi, "sharp"),
      });
    } else {
      exercises.push({
        kind: "find-all",
        prompt: `Find every ${noteName(midi, "sharp")} on the neck, frets 0 to 12.`,
        strings: [string, (string + 1) % 6],
        fretMin: 0,
        fretMax: 12,
        pitchClass: pitchClass(midi),
      });
    }
  }
  return { id, title, exercises };
}

function practiceLesson(id: string, title: string, cards: Extract<Exercise, { kind: "practice" }>[], quiz: Exercise[]): Lesson {
  return { id, title, exercises: [...cards, ...quiz] };
}

function riffLessons(riff: Riff): Lesson[] {
  const teach: Exercise = {
    kind: "practice",
    prompt: riff.title,
    detail: `${riff.about} ${riff.tuningNote} Play it slowly with the click, then continue to the quiz.`,
    bpm: Math.max(60, riff.bpm - 24),
    marks: riff.notes.flatMap((note) => [{ string: note.string, fret: note.fret }, ...(note.chord ?? [])]),
    frets: [0, 15],
  };
  const quiz: Exercise[] = [];
  for (let index = 1; index < riff.notes.length; index++) {
    const prev = riff.notes[index - 1];
    const note = riff.notes[index];
    const answerNote = soundingName(note, riff.tuningOffset);
    const answerFret = note.label ? note.label : String(note.fret);
    const ask: "note" | "fret" = index % 2 === 0 ? "fret" : "note";
    const pool =
      ask === "note"
        ? ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "G", "D", "C", "Am", "E", "Aadd9", "F"]
        : ["0", "1", "2", "3", "4", "5", "6", "7", "9", "11", "12", "14", "15", "G", "D", "C", "Am", "E", "F", "Aadd9"];
    const answer = ask === "note" ? answerNote : answerFret;
    const choices = [answer, ...pool.filter((item) => item !== answer)].filter((item, i, all) => all.indexOf(item) === i).slice(0, 4);
    quiz.push({
      kind: "next-step",
      prompt:
        ask === "note"
          ? `After ${soundingName(prev, riff.tuningOffset)}, which note comes next?`
          : `After fret ${prev.label ?? prev.fret} on the ${prev.label ? "chord" : STRING_LABELS[prev.string]}, what comes next?`,
      riffId: riff.id,
      index,
      ask,
      choices,
      answer,
    });
  }
  while (quiz.length < 10) {
    const index = (quiz.length % (riff.notes.length - 1)) + 1;
    const note = riff.notes[index];
    quiz.push({
      kind: "next-step",
      prompt: `Which fret is step ${index + 1}?`,
      riffId: riff.id,
      index,
      ask: "fret",
      choices: [String(note.fret), "0", "3", "5", "7", "12"].filter((item, i, all) => all.indexOf(item) === i).slice(0, 4),
      answer: note.label ?? String(note.fret),
    });
  }
  return [{ id: `${riff.id}-learn`, title: riff.title, exercises: [teach, ...quiz.slice(0, 11)] }];
}

const chromaticMarks: Highlight[] = [];
for (let string = 0; string < 6; string++) {
  for (let fret = 1; fret <= 4; fret++) chromaticMarks.push({ string, fret });
}

export const UNITS: Unit[] = [
  {
    id: "low-e",
    title: "Low E string",
    subtitle: "Natural notes, frets 0 to 12",
    accent: "#58cc02",
    lessons: [
      nameLesson("low-e-1", "Open to the fifth fret", 0, 0, 5, "sharp", true, 11),
      nameLesson("low-e-2", "Up to the octave", 0, 5, 12, "sharp", true, 12),
      findLesson("low-e-3", "Find the frets", [0], 0, 12, "sharp", true, 13),
    ],
  },
  {
    id: "a-string",
    title: "A string",
    subtitle: "Natural notes on the fifth string",
    accent: "#1cb0f6",
    lessons: [
      nameLesson("a-1", "Name the A string", 1, 0, 12, "sharp", true, 21),
      findLesson("a-2", "Find notes on A", [1], 0, 12, "sharp", true, 22),
    ],
  },
  {
    id: "accidentals",
    title: "Sharps and flats",
    subtitle: "The notes between the naturals",
    accent: "#ce82ff",
    lessons: [
      nameLesson("acc-1", "Sharps on low E and A", 0, 0, 12, "sharp", false, 31),
      nameLesson("acc-2", "Flats on the A string", 1, 0, 12, "flat", false, 32),
      findLesson("acc-3", "Find the accidentals", [0, 1], 0, 12, "both", false, 33),
    ],
  },
  {
    id: "octaves",
    title: "Octave shapes",
    subtitle: "Same note, two strings over",
    accent: "#ff9600",
    lessons: [
      octaveLesson("oct-1", "Octaves from E and A", 41),
      octaveLesson("oct-2", "Octaves from D and G", 42),
    ],
  },
  {
    id: "d-string",
    title: "D string",
    subtitle: "Naturals and the notes around them",
    accent: "#ff4b4b",
    lessons: [nameLesson("d-1", "Name the D string", 2, 0, 12, "sharp", false, 51), findLesson("d-2", "Find notes on D", [2], 0, 15, "both", false, 52)],
  },
  {
    id: "g-string",
    title: "G string",
    subtitle: "The middle of the neck",
    accent: "#2ec4b6",
    lessons: [nameLesson("g-1", "Name the G string", 3, 0, 12, "sharp", false, 61), findLesson("g-2", "Find notes on G", [3], 0, 15, "both", false, 62)],
  },
  {
    id: "b-string",
    title: "B string",
    subtitle: "Watch the shift after G",
    accent: "#f4a261",
    lessons: [nameLesson("b-1", "Name the B string", 4, 0, 12, "sharp", false, 71), findLesson("b-2", "Find notes on B", [4], 0, 15, "both", false, 72)],
  },
  {
    id: "high-e",
    title: "High E string",
    subtitle: "Same names as the low E, higher pitch",
    accent: "#e76f51",
    lessons: [nameLesson("he-1", "Name the high E", 5, 0, 12, "sharp", false, 81), findLesson("he-2", "Find notes on high E", [5], 0, 15, "both", false, 82)],
  },
  {
    id: "mixed",
    title: "Whole neck",
    subtitle: "Mixed review across all six strings",
    accent: "#58cc02",
    lessons: [mixedLesson("mix-1", "Anywhere on the neck", 91), mixedLesson("mix-2", "Hear it and find it", 92)],
  },
  {
    id: "chromatic",
    title: "Chromatic warm-up",
    subtitle: "Fingers 1-2-3-4, one fret each",
    accent: "#1cb0f6",
    lessons: [
      practiceLesson(
        "chr-1",
        "Walk the frets",
        [
          {
            kind: "practice",
            prompt: "1-2-3-4 on every string",
            detail: "Index on fret 1, middle on 2, ring on 3, pinky on 4. Play low E to high E, then back. Keep the click steady.",
            bpm: 60,
            marks: chromaticMarks,
            frets: [0, 5],
          },
        ],
        [
          {
            kind: "name-note",
            prompt: "Finger 1 is on fret 1 of the low E. What note is that?",
            string: 0,
            fret: 1,
            choices: ["F", "E", "G", "F#"],
            answer: "F",
            style: "sharp",
          },
          {
            kind: "name-note",
            prompt: "Finger 4 is on fret 4 of the A string. What note is that?",
            string: 1,
            fret: 4,
            choices: ["C#", "C", "D", "B"],
            answer: "C#",
            style: "sharp",
          },
        ],
      ),
    ],
  },
  {
    id: "picking",
    title: "Alternate picking",
    subtitle: "Down, up, down, up",
    accent: "#ff9600",
    lessons: [
      practiceLesson(
        "pick-1",
        "Strict alternate picking",
        [
          {
            kind: "practice",
            prompt: "Down-up on one string",
            detail: "Play the open low E: down, up, down, up. The pick should change direction on every note, even when you change strings.",
            bpm: 70,
            marks: [
              { string: 0, fret: 0 },
              { string: 1, fret: 0 },
            ],
            frets: [0, 4],
          },
        ],
        [
          {
            kind: "name-note",
            prompt: "After a downstroke on the open low E, the next upstroke can stay on that string. What note is it?",
            string: 0,
            fret: 0,
            choices: ["E", "A", "D", "B"],
            answer: "E",
            style: "sharp",
          },
        ],
      ),
    ],
  },
  {
    id: "pent-box",
    title: "E minor pentatonic",
    subtitle: "Box 1, open and at the 12th fret",
    accent: "#ce82ff",
    lessons: [
      practiceLesson(
        "pent-1",
        "Box 1",
        [
          {
            kind: "practice",
            prompt: "Box 1 at the nut",
            detail: "E minor pentatonic is E G A B D. In this box the low E uses frets 0 and 3, and the A, D, and G strings use frets 0 and 2.",
            bpm: 66,
            marks: E_MINOR_PENT_BOX1_OPEN,
            frets: [0, 4],
          },
          {
            kind: "practice",
            prompt: "The same box, one octave up",
            detail: "The shape at the 12th fret is the same box 1, twelve frets higher.",
            bpm: 66,
            marks: E_MINOR_PENT_BOX1_12,
            frets: [11, 15],
          },
        ],
        [
          {
            kind: "name-note",
            prompt: "Box 1: name the note at fret 3 of the low E string.",
            string: 0,
            fret: 3,
            choices: ["G", "E", "A", "B"],
            answer: "G",
            style: "sharp",
          },
          {
            kind: "name-note",
            prompt: "Box 1: name the note at fret 2 of the A string.",
            string: 1,
            fret: 2,
            choices: ["B", "A", "C", "G"],
            answer: "B",
            style: "sharp",
          },
        ],
      ),
    ],
  },
  {
    id: "pent-connect",
    title: "Connecting boxes",
    subtitle: "Slide from box 1 into box 2",
    accent: "#ff4b4b",
    lessons: [
      practiceLesson(
        "pent-2",
        "Box 1 into box 2",
        [
          {
            kind: "practice",
            prompt: "Box 2 sits beside box 1",
            detail: "Box 2 uses frets 2 to 5. The shared notes, like fret 3 on the low E and fret 2 on the A string, are the doors between the boxes.",
            bpm: 66,
            marks: [...E_MINOR_PENT_BOX1_OPEN, ...E_MINOR_PENT_BOX2],
            frets: [0, 6],
          },
        ],
        [
          {
            kind: "find-fret",
            prompt: "In box 2, find A on the low E string.",
            string: 0,
            fretMin: 0,
            fretMax: 7,
            pitchClasses: [9],
          },
        ],
      ),
    ],
  },
  {
    id: "power",
    title: "Power chords",
    subtitle: "Root and fifth on the low E and A strings",
    accent: "#2ec4b6",
    lessons: [
      practiceLesson(
        "pow-1",
        "Movable fifths",
        [
          {
            kind: "practice",
            prompt: "G5 on the low E string",
            detail: "Root on fret 3 of the low E, fifth on fret 5 of the A string, octave on fret 5 of the D string. The same shape moves to any fret.",
            bpm: 72,
            marks: powerChord(0, 3),
            frets: [0, 7],
          },
          {
            kind: "practice",
            prompt: "C5 on the A string",
            detail: "Root on fret 3 of the A string, fifth on fret 5 of the D string, octave on fret 5 of the G string.",
            bpm: 72,
            marks: powerChord(1, 3),
            frets: [0, 7],
          },
        ],
        [
          {
            kind: "name-note",
            prompt: "G5: the root is fret 3 of the low E. What note is the root?",
            string: 0,
            fret: 3,
            choices: ["G", "A", "F", "C"],
            answer: "G",
            style: "sharp",
          },
          {
            kind: "name-note",
            prompt: "G5: the fifth is fret 5 of the A string. What note is that?",
            string: 1,
            fret: 5,
            choices: ["D", "G", "C", "B"],
            answer: "D",
            style: "sharp",
          },
        ],
      ),
    ],
  },
  ...RIFFS.map((riff) => ({
    id: riff.id,
    title: riff.title,
    subtitle: riff.artist,
    accent: riff.artist === "Pearl Jam" ? "#1cb0f6" : "#ff4b4b",
    lessons: riffLessons(riff),
  })),
];

export const LESSONS: Lesson[] = UNITS.flatMap((unit) => unit.lessons);

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

export function unitForLesson(lessonId: string): Unit | undefined {
  return UNITS.find((unit) => unit.lessons.some((lesson) => lesson.id === lessonId));
}

export function unlockedUnitIds(completed: string[]): string[] {
  const done = new Set(completed);
  const unlocked: string[] = [];
  for (const unit of UNITS) {
    unlocked.push(unit.id);
    const finished = unit.lessons.every((lesson) => done.has(lesson.id));
    if (!finished) break;
  }
  return unlocked;
}

export function lessonUnlocked(lessonId: string, completed: string[]): boolean {
  const unit = unitForLesson(lessonId);
  if (!unit) return false;
  if (!unlockedUnitIds(completed).includes(unit.id)) return false;
  const index = unit.lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index <= 0) return true;
  return completed.includes(unit.lessons[index - 1].id) || completed.includes(lessonId);
}

export function expectedFindAll(exercise: Extract<Exercise, { kind: "find-all" }>): Highlight[] {
  return positionsForPitchClass(exercise.pitchClass, exercise.strings, exercise.fretMin, exercise.fretMax);
}

export { RIFFS };
