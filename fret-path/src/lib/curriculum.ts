import type { Exercise, Highlight, Lesson, PracticeCard, Unit } from "./exercises";
import { RIFFS, soundingName, type Riff, type RiffNote } from "./riffs";
import { SKILL_LESSONS, SKILL_UNITS } from "./skills";
import {
  E_MINOR_PENT_BOX1_12,
  E_MINOR_PENT_BOX1_OPEN,
  E_MINOR_PENT_BOX2,
  SHARP_NAMES,
  choicesFor,
  isNatural,
  listStrings,
  midiAt,
  mulberry32,
  noteLabel,
  noteName,
  otherChoices,
  octaveShape,
  pitchClass,
  positionsForPitchClass,
  powerChord,
  shuffle,
  stringName,
  type AccidentalStyle,
} from "./theory";

export type { Exercise, Highlight, Lesson, Unit } from "./exercises";
export { SKILL_LESSONS, SKILL_UNITS };

function fretsIn(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

function allowed(midi: number, naturalsOnly: boolean, accidentalsOnly: boolean): boolean {
  if (naturalsOnly) return isNatural(midi);
  if (accidentalsOnly) return !isNatural(midi);
  return true;
}

function nameLesson(
  id: string,
  title: string,
  strings: number | number[],
  fretMin: number,
  fretMax: number,
  style: AccidentalStyle,
  naturalsOnly: boolean,
  seed: number,
  accidentalsOnly = false,
): Lesson {
  const rand = mulberry32(seed);
  const spots = [strings].flat().flatMap((string) =>
    fretsIn(fretMin, fretMax)
      .filter((fret) => allowed(midiAt(string, fret), naturalsOnly, accidentalsOnly))
      .map((fret) => ({ string, fret })),
  );
  const exercises: Exercise[] = [];
  let last = -1;
  for (let i = 0; i < 12; i++) {
    let choice = Math.floor(rand() * spots.length);
    if (choice === last) choice = (choice + 1) % spots.length;
    last = choice;
    const spot = spots[choice];
    const midi = midiAt(spot.string, spot.fret);
    const answer = noteLabel(midi, style);
    const hear = i % 4 === 3;
    exercises.push(
      hear
        ? {
            kind: "hear-note",
            prompt: `Listen. Which note is this on the ${stringName(spot.string)}?`,
            string: spot.string,
            fret: spot.fret,
            choices: choicesFor(midi, style === "both" ? "sharp" : style, rand, naturalsOnly),
            answer: style === "flat" ? noteName(midi, "flat") : noteName(midi, "sharp"),
          }
        : {
            kind: "name-note",
            prompt: `Name the highlighted note on the ${stringName(spot.string)}.`,
            string: spot.string,
            fret: spot.fret,
            choices: choicesFor(midi, style, rand, naturalsOnly),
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
  accidentalsOnly = false,
): Lesson {
  const rand = mulberry32(seed);
  const exercises: Exercise[] = [];
  let last = -1;
  for (let i = 0; i < 12; i++) {
    const string = strings[i % strings.length];
    const candidates = fretsIn(fretMin, fretMax).filter((fret) => allowed(midiAt(string, fret), naturalsOnly, accidentalsOnly));
    let choice = Math.floor(rand() * candidates.length);
    if (pitchClass(midiAt(string, candidates[choice])) === last) choice = (choice + 1) % candidates.length;
    const midi = midiAt(string, candidates[choice]);
    last = pitchClass(midi);
    const label = noteLabel(midi, style);
    if (i % 3 === 2) {
      exercises.push({
        kind: "find-all",
        prompt: `Tap every ${label} from fret ${fretMin} to ${fretMax} on ${listStrings(strings)}.`,
        strings,
        fretMin,
        fretMax,
        pitchClass: pitchClass(midi),
        style,
      });
    } else {
      exercises.push({
        kind: "find-fret",
        prompt: `Find ${label} on the ${stringName(string)}, frets ${fretMin} to ${fretMax}.`,
        string,
        fretMin,
        fretMax,
        pitchClasses: [pitchClass(midi)],
        style,
      });
    }
  }
  return { id, title, exercises };
}

function octaveLesson(id: string, title: string, strings: number[], seed: number): Lesson {
  const rand = mulberry32(seed);
  const exercises: Exercise[] = [];
  const shift = strings[0] >= 2 ? 3 : 2;
  for (let i = 0; i < 12; i++) {
    const string = strings[Math.floor(i / 2) % strings.length];
    const fret = 1 + Math.floor(rand() * 8);
    const shape = octaveShape(string, fret);
    if (!shape) continue;
    const midi = midiAt(string, fret);
    const explain = `From the ${stringName(string)}, the octave is two strings over and ${shift} frets up.`;
    if (i % 2 === 0) {
      exercises.push({
        kind: "find-fret",
        prompt: `${noteName(midi)} is marked at fret ${fret} on the ${stringName(string)}. Tap its octave on the ${stringName(shape.string)}.`,
        string: shape.string,
        fretMin: 0,
        fretMax: 12,
        pitchClasses: [pitchClass(midi)],
        anchor: { string, fret },
        explain,
      });
    } else {
      exercises.push({
        kind: "name-note",
        prompt: `This is the octave of fret ${fret} on the ${stringName(string)}. Name the note.`,
        string: shape.string,
        fret: shape.fret,
        choices: choicesFor(midi, "sharp", rand),
        answer: noteName(midi, "sharp"),
        style: "sharp",
        explain,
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
        prompt: `Find ${noteLabel(midi, "both")} on the ${stringName(string)}.`,
        string,
        fretMin: 0,
        fretMax: 12,
        pitchClasses: [pitchClass(midi)],
        style: "both",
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
      const strings = string === 5 ? [4, 5] : [string, string + 1];
      exercises.push({
        kind: "find-all",
        prompt: `Find every ${noteName(midi, "sharp")} on ${listStrings(strings)}, frets 0 to 12.`,
        strings,
        fretMin: 0,
        fretMax: 12,
        pitchClass: pitchClass(midi),
      });
    }
  }
  return { id, title, exercises };
}

function practiceLesson(id: string, title: string, cards: PracticeCard[], quiz: Exercise[]): Lesson {
  const rand = mulberry32(id.length * 97 + quiz.length);
  return {
    id,
    title,
    exercises: [...cards, ...quiz.map((item) => ("choices" in item ? { ...item, choices: shuffle(item.choices, rand) } : item))],
  };
}

const COMMON_CHORDS = ["G", "C", "D", "Em", "Am", "F", "E", "A"];

function riffLessons(riff: Riff, riffIndex: number): Lesson[] {
  const rand = mulberry32(500 + riffIndex);
  const frets = riff.notes.flatMap((note) => [note.fret, ...(note.chord ?? []).map((part) => part.fret)]);
  const teach: Exercise = {
    kind: "practice",
    prompt: riff.title,
    detail: `${riff.about} Play it slowly with the click, then continue to the quiz.`,
    bpm: Math.max(60, riff.bpm - 24),
    targetBpm: riff.bpm,
    marks: riff.notes.flatMap((note) => [{ string: note.string, fret: note.fret }, ...(note.chord ?? [])]),
    frets: [Math.max(0, Math.min(...frets) - 1), Math.min(15, Math.max(...frets) + 1)],
  };
  const isChords = riff.notes.every((note) => note.label);
  const nameOf = (note: RiffNote) => soundingName(note, riff.tuningOffset);

  const question = (index: number, ask: "note" | "fret", byStep: boolean): Exercise => {
    const prev = riff.notes[index - 1];
    const note = riff.notes[index];
    const base = { kind: "next-step" as const, riffId: riff.id, index };
    if (isChords) {
      const answer = nameOf(note);
      const nearby = [...new Set(riff.notes.map(nameOf))].filter((c) => c !== answer);
      const filler = shuffle(COMMON_CHORDS.filter((c) => c !== answer && !nearby.includes(c)), rand);
      return {
        ...base,
        ask: "note",
        prompt: byStep ? `Which chord is step ${index + 1}?` : `After ${nameOf(prev)}, which chord comes next?`,
        choices: otherChoices(answer, [...nearby, ...filler].slice(0, 3), rand),
        answer,
      };
    }
    if (ask === "note") {
      const answer = nameOf(note);
      const midi = midiAt(note.string, note.fret, riff.tuningOffset);
      return {
        ...base,
        ask,
        prompt: byStep ? `Which note sounds on step ${index + 1}?` : `After ${nameOf(prev)}, which note comes next?`,
        choices: otherChoices(answer, [-3, -2, -1, 1, 2, 3, 5].map((d) => SHARP_NAMES[pitchClass(midi + d)]), rand),
        answer,
      };
    }
    const answer = String(note.fret);
    const pool = [-3, -2, -1, 1, 2, 3, 4, 5].map((d) => note.fret + d).filter((f) => f >= 0 && f <= 17).map(String);
    return {
      ...base,
      ask,
      prompt: byStep
        ? `Which fret is step ${index + 1}?`
        : `After fret ${prev.fret} on the ${stringName(prev.string)}, which fret comes next?`,
      choices: otherChoices(answer, pool, rand),
      answer,
    };
  };

  const quiz: Exercise[] = [];
  for (let index = 1; index < riff.notes.length; index++) quiz.push(question(index, index % 2 === 0 ? "fret" : "note", false));
  const steps = riff.notes.length - 1;
  for (let i = 0; quiz.length < 10; i++) {
    const index = (i % steps) + 1;
    quiz.push(question(index, index % 2 === 0 ? "note" : "fret", true));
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
      nameLesson("acc-1", "Sharps on low E and A", [0, 1], 0, 12, "sharp", false, 31, true),
      nameLesson("acc-2", "Flats on the A string", 1, 0, 12, "flat", false, 32, true),
      findLesson("acc-3", "Find the accidentals", [0, 1], 0, 12, "both", false, 33, true),
    ],
  },
  {
    id: "octaves",
    title: "Octave shapes",
    subtitle: "Same note, two strings over",
    accent: "#ff9600",
    lessons: [
      octaveLesson("oct-1", "Octaves from E and A", [0, 1], 41),
      octaveLesson("oct-2", "Octaves from D and G", [2, 3], 42),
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
            detail: "Play the open low E four times, then the open A four times: down, up, down, up. The pick should change direction on every note, even when you change strings.",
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
            detail: "E minor pentatonic is E G A B D. In this box the low E uses frets 0 and 3, the A, D, and G strings use frets 0 and 2, and the B and high E strings use frets 0 and 3.",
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
  ...RIFFS.map((riff, index) => ({
    id: riff.id,
    title: riff.title,
    subtitle: riff.artist,
    accent: riff.artist === "Pearl Jam" ? "#1cb0f6" : "#ff4b4b",
    lessons: riffLessons(riff, index),
  })),
];

/** Lessons on the main path, in unlock order. */
export const LESSONS: Lesson[] = UNITS.flatMap((unit) => unit.lessons);

/** Every lesson whose completion is saved. */
export const ALL_LESSONS: Lesson[] = [...LESSONS, ...SKILL_LESSONS];

const SKILL_IDS = new Set(SKILL_LESSONS.map((lesson) => lesson.id));

export function isSkillLesson(id: string): boolean {
  return SKILL_IDS.has(id);
}

export function lessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((lesson) => lesson.id === id);
}

export function unitForLesson(lessonId: string): Unit | undefined {
  return [...UNITS, ...SKILL_UNITS].find((unit) => unit.lessons.some((lesson) => lesson.id === lessonId));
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
  if (isSkillLesson(lessonId)) return true;
  const unit = unitForLesson(lessonId);
  if (!unit) return false;
  if (!unlockedUnitIds(completed).includes(unit.id)) return false;
  const index = unit.lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index <= 0) return true;
  return completed.includes(unit.lessons[index - 1].id) || completed.includes(lessonId);
}

/** The next unfinished lesson in the same track, if it is open. */
export function nextLesson(completed: string[], after?: string): Lesson | undefined {
  const track = after && isSkillLesson(after) ? SKILL_LESSONS : LESSONS;
  const start = after ? track.findIndex((lesson) => lesson.id === after) + 1 : 0;
  const ordered = [...track.slice(start), ...track.slice(0, start)];
  return ordered.find((lesson) => !completed.includes(lesson.id) && lessonUnlocked(lesson.id, completed));
}

export function expectedFindAll(exercise: Extract<Exercise, { kind: "find-all" }>): Highlight[] {
  return positionsForPitchClass(exercise.pitchClass, exercise.strings, exercise.fretMin, exercise.fretMax);
}

export { RIFFS };
