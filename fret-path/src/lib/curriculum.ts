import { expectedFindAll, type Exercise, type Highlight, type Lesson, type Unit } from "./exercises";
import { INTERMEDIATE_UNITS } from "./intermediate";
import { deck, mulberry32, shuffle, withDistractors, type Rand } from "./random";
import { RIFFS, soundingName, type Riff, type RiffNote } from "./riffs";
import {
  E_MINOR_PENT_BOX1_12,
  E_MINOR_PENT_BOX1_OPEN,
  E_MINOR_PENT_BOX2,
  STRING_LABELS,
  isNatural,
  listStrings,
  midiAt,
  noteLabel,
  noteName,
  octaveShape,
  pitchClass,
  powerChord,
  type AccidentalStyle,
  type Spot,
} from "./theory";

export { expectedFindAll, type Exercise, type Highlight, type Lesson, type Unit };

export function labelFor(midi: number, style: AccidentalStyle): string {
  return noteLabel(midi, style);
}

/** Four choices in one spelling style, favoring nearby notes. */
export function choicesFor(midi: number, style: AccidentalStyle, rand: Rand, naturalsOnly = false): string[] {
  const answer = labelFor(midi, style);
  const near = shuffle([-4, -3, -2, -1, 1, 2, 3, 4, 5], rand)
    .map((d) => midi + d)
    .filter((m) => !naturalsOnly || isNatural(m))
    .map((m) => labelFor(m, style));
  return shuffle([answer, ...near.slice(0, 3)], rand);
}

function fretsIn(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

function spotsOn(strings: number[], min: number, max: number, naturalsOnly: boolean): Spot[] {
  return strings.flatMap((string) =>
    fretsIn(min, max).filter((fret) => !naturalsOnly || isNatural(midiAt(string, fret))).map((fret) => ({ string, fret })),
  );
}

export function nameQ(spot: Spot, style: AccidentalStyle, rand: Rand, naturalsOnly = false, prompt?: string): Exercise {
  const midi = midiAt(spot.string, spot.fret);
  return {
    kind: "name-note",
    prompt: prompt ?? `Name the highlighted note on the ${STRING_LABELS[spot.string]} string.`,
    ...spot,
    choices: choicesFor(midi, style, rand, naturalsOnly),
    answer: labelFor(midi, style),
    style,
  };
}

export function findQ(spot: Spot, style: AccidentalStyle, fretMin: number, fretMax: number): Exercise {
  return {
    kind: "find-fret",
    prompt: `Find ${labelFor(midiAt(spot.string, spot.fret), style)} on the ${STRING_LABELS[spot.string]} string, frets ${fretMin} to ${fretMax}.`,
    string: spot.string,
    fretMin,
    fretMax,
    pitchClasses: [pitchClass(midiAt(spot.string, spot.fret))],
  };
}

function findAllQ(pc: number, strings: number[], style: AccidentalStyle, fretMin: number, fretMax: number): Exercise {
  return {
    kind: "find-all",
    prompt: `Tap every ${labelFor(pc, style)} on ${listStrings(strings)}, frets ${fretMin} to ${fretMax}.`,
    strings,
    fretMin,
    fretMax,
    pitchClass: pc,
  };
}

function hearQ(spot: Spot, style: AccidentalStyle, rand: Rand, naturalsOnly: boolean): Exercise {
  const midi = midiAt(spot.string, spot.fret);
  const plain = style === "flat" ? "flat" : "sharp";
  return {
    kind: "hear-note",
    prompt: `You'll hear the open ${STRING_LABELS[spot.string]} string, then a second note. Name the second note.`,
    ...spot,
    choices: choicesFor(midi, plain, rand, naturalsOnly),
    answer: noteName(midi, plain),
  };
}

function nameLesson(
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
  const spots = spotsOn(strings, fretMin, fretMax, naturalsOnly).filter(
    (spot) => !accidentalsOnly || !isNatural(midiAt(spot.string, spot.fret)),
  );
  const next = deck(spots, rand);
  const nextHeard = deck(spots.filter((spot) => spot.fret > 0 && spot.fret < 12), rand);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    exercises.push(i % 4 === 3 ? hearQ(nextHeard(), style, rand, naturalsOnly) : nameQ(next(), style, rand, naturalsOnly));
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
  const allowed = (spot: Spot) => !accidentalsOnly || !isNatural(midiAt(spot.string, spot.fret));
  const decks = strings.map((s) => deck(spotsOn([s], fretMin, Math.min(fretMax, 11), naturalsOnly).filter(allowed), rand));
  // Prefer notes that appear more than once so "every" means something.
  const pcs = [...new Set(spotsOn(strings, fretMin, fretMax, naturalsOnly).filter(allowed).map((s) => pitchClass(midiAt(s.string, s.fret))))];
  const multi = pcs.filter((pc) => expectedFindAll(findAllQ(pc, strings, style, fretMin, fretMax) as Extract<Exercise, { kind: "find-all" }>).length > 1);
  const nextPc = deck(multi.length >= 2 ? multi : pcs, rand);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    if (i % 3 === 2) exercises.push(findAllQ(nextPc(), strings, style, fretMin, fretMax));
    else exercises.push(findQ(decks[i % strings.length](), style, fretMin, fretMax));
  }
  return { id, title, exercises };
}

function octaveLesson(id: string, title: string, strings: number[], seed: number): Lesson {
  const rand = mulberry32(seed);
  const next = deck(spotsOn(strings, 1, 9, false), rand);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const { string, fret } = next();
    const shape = octaveShape(string, fret);
    if (!shape) continue;
    const midi = midiAt(string, fret);
    const shift = shape.fret - fret;
    const explain = `From the ${STRING_LABELS[string]} string, the octave is two strings over and ${shift} frets up${shift === 3 ? ", because the shape crosses the B string" : ""}.`;
    if (i % 2 === 0) {
      exercises.push({
        kind: "find-fret",
        prompt: `${noteName(midi)} is on the ${STRING_LABELS[string]} string, fret ${fret}. Tap its octave on the ${STRING_LABELS[shape.string]} string.`,
        string: shape.string,
        fretMin: 0,
        fretMax: 15,
        pitchClasses: [pitchClass(midi)],
        hints: [{ string, fret, label: noteName(midi), root: true }],
        explain,
      });
    } else {
      exercises.push({
        ...nameQ(shape, "sharp", rand, false, `Two strings over from fret ${fret} on the ${STRING_LABELS[string]} string. Name this octave.`),
        explain,
      });
    }
  }
  return { id, title, exercises };
}

const ALL = [0, 1, 2, 3, 4, 5];

function mixedLesson(id: string, title: string, seed: number): Lesson {
  const rand = mulberry32(seed);
  const next = deck(spotsOn(ALL, 1, 11, false), rand);
  const exercises: Exercise[] = [];
  for (let i = 0; i < 12; i++) {
    const spot = next();
    const mode = i % 4;
    if (mode === 0) exercises.push(nameQ(spot, "both", rand));
    else if (mode === 1) exercises.push(findQ(spot, "both", 0, 12));
    else if (mode === 2) exercises.push(hearQ(spot, "sharp", rand, false));
    else {
      const low = Math.min(spot.string, 3);
      exercises.push(findAllQ(pitchClass(midiAt(spot.string, spot.fret)), [low, low + 1, low + 2], "sharp", 0, 12));
    }
  }
  return { id, title, exercises };
}

function practiceLesson(id: string, title: string, cards: Extract<Exercise, { kind: "practice" }>[], quiz: Exercise[]): Lesson {
  return { id, title, exercises: [...cards, ...quiz] };
}

const CHORD_POOL = ["G", "C", "D", "Em", "Am", "F", "A", "E"];

function stepText(note: RiffNote, riff: Riff): string {
  return note.label ?? `${soundingName(note, riff.tuningOffset)} (${STRING_LABELS[note.string]} string, fret ${note.fret})`;
}

function riffQuestion(riff: Riff, index: number, ask: "note" | "fret", rand: Rand, direct: boolean): Exercise {
  const note = riff.notes[index];
  const isChord = Boolean(note.label);
  const what = isChord ? "chord" : ask === "note" ? "note" : "fret";
  let answer: string;
  let pool: string[];
  if (isChord) {
    answer = note.label as string;
    pool = [...riff.notes.map((n) => n.label ?? ""), ...CHORD_POOL].filter(Boolean);
  } else if (ask === "note") {
    answer = soundingName(note, riff.tuningOffset);
    pool = [...riff.notes.map((n) => soundingName(n, riff.tuningOffset)), ...[1, 2, -2, 3].map((d) => noteName(midiAt(note.string, note.fret, riff.tuningOffset) + d))];
  } else {
    answer = String(note.fret);
    pool = [...riff.notes.map((n) => n.fret), ...[1, 2, -1, -2, 3].map((d) => note.fret + d)].filter((f) => f >= 0 && f <= 17).map(String);
  }
  const where = !isChord && ask === "fret" ? ` on the ${STRING_LABELS[note.string]} string` : "";
  return {
    kind: "next-step",
    prompt: direct ? `Which ${what}${where} is step ${index + 1}?` : `Which ${what}${where} comes next?`,
    riffId: riff.id,
    index,
    ask,
    choices: withDistractors(answer, pool, rand),
    answer,
    explain: `Step ${index + 1} is ${stepText(note, riff)}.`,
  };
}

function riffLessons(riff: Riff): Lesson[] {
  const marks = riff.notes.flatMap((note) => [{ string: note.string, fret: note.fret }, ...(note.chord ?? [])]);
  const frets = marks.map((m) => m.fret);
  const teach: Exercise = {
    kind: "practice",
    prompt: riff.title,
    detail: `${riff.about} Play it slowly with the click, then continue to the quiz.`,
    bpm: Math.max(60, riff.bpm - 24),
    marks,
    frets: [Math.max(0, Math.min(...frets) - 1), Math.min(15, Math.max(...frets) + 1)],
  };
  const rand = mulberry32(riff.id.length * 97 + riff.bpm);
  const quiz: Exercise[] = [];
  const steps = riff.notes.length - 1;
  const count = Math.min(11, Math.max(steps, 6));
  for (let i = 0; i < count; i++) {
    const index = (i % steps) + 1;
    quiz.push(riffQuestion(riff, index, i % 2 === 0 ? "note" : "fret", rand, i >= steps));
  }
  return [{ id: `${riff.id}-learn`, title: riff.title, exercises: [teach, ...quiz] }];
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
      nameLesson("low-e-1", "Open to the fifth fret", [0], 0, 5, "sharp", true, 11),
      nameLesson("low-e-2", "Up to the octave", [0], 5, 12, "sharp", true, 12),
      findLesson("low-e-3", "Find the frets", [0], 0, 12, "sharp", true, 13),
    ],
  },
  {
    id: "a-string",
    title: "A string",
    subtitle: "Natural notes on the fifth string",
    accent: "#1cb0f6",
    lessons: [
      nameLesson("a-1", "Name the A string", [1], 0, 12, "sharp", true, 21),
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
      nameLesson("acc-2", "Flats on the A string", [1], 0, 12, "flat", false, 32, true),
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
    lessons: [nameLesson("d-1", "Name the D string", [2], 0, 12, "sharp", false, 51), findLesson("d-2", "Find notes on D", [2], 0, 15, "both", false, 52)],
  },
  {
    id: "g-string",
    title: "G string",
    subtitle: "The middle of the neck",
    accent: "#2ec4b6",
    lessons: [nameLesson("g-1", "Name the G string", [3], 0, 12, "sharp", false, 61), findLesson("g-2", "Find notes on G", [3], 0, 15, "both", false, 62)],
  },
  {
    id: "b-string",
    title: "B string",
    subtitle: "Watch the shift after G",
    accent: "#f4a261",
    lessons: [nameLesson("b-1", "Name the B string", [4], 0, 12, "sharp", false, 71), findLesson("b-2", "Find notes on B", [4], 0, 15, "both", false, 72)],
  },
  {
    id: "high-e",
    title: "High E string",
    subtitle: "Same names as the low E, higher pitch",
    accent: "#e76f51",
    lessons: [nameLesson("he-1", "Name the high E", [5], 0, 12, "sharp", false, 81), findLesson("he-2", "Find notes on high E", [5], 0, 15, "both", false, 82)],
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
            choices: ["G", "F", "E", "F#"],
            answer: "F",
            style: "sharp",
          },
          {
            kind: "name-note",
            prompt: "Finger 4 is on fret 4 of the A string. What note is that?",
            string: 1,
            fret: 4,
            choices: ["C", "D", "B", "C#"],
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
            choices: ["A", "D", "E", "B"],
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
            choices: ["E", "A", "G", "B"],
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
            marks: [...E_MINOR_PENT_BOX1_OPEN, ...E_MINOR_PENT_BOX2.filter((b) => !E_MINOR_PENT_BOX1_OPEN.some((a) => a.string === b.string && a.fret === b.fret))],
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
            choices: ["A", "F", "C", "G"],
            answer: "G",
            style: "sharp",
          },
          {
            kind: "name-note",
            prompt: "G5: the fifth is fret 5 of the A string. What note is that?",
            string: 1,
            fret: 5,
            choices: ["G", "D", "C", "B"],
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

export const ALL_UNITS: Unit[] = [...UNITS, ...INTERMEDIATE_UNITS];
export const LESSONS: Lesson[] = ALL_UNITS.flatMap((unit) => unit.lessons);

const LESSON_INDEX = new Map(LESSONS.map((lesson) => [lesson.id, lesson]));
const UNIT_INDEX = new Map(ALL_UNITS.flatMap((unit) => unit.lessons.map((lesson) => [lesson.id, unit] as const)));
const OPEN_UNITS = new Set(INTERMEDIATE_UNITS.map((unit) => unit.id));

export function lessonById(id: string): Lesson | undefined {
  return LESSON_INDEX.get(id);
}

export function unitForLesson(lessonId: string): Unit | undefined {
  return UNIT_INDEX.get(lessonId);
}

export function unitDone(unit: Unit, completed: string[]): boolean {
  return unit.lessons.every((lesson) => completed.includes(lesson.id));
}

/** Main-path units open in order. Passing the placement check opens all of them. */
export function unlockedUnitIds(completed: string[], placed = false): string[] {
  if (placed) return UNITS.map((unit) => unit.id);
  const done = new Set(completed);
  const unlocked: string[] = [];
  for (const unit of UNITS) {
    unlocked.push(unit.id);
    const finished = unit.lessons.every((lesson) => done.has(lesson.id));
    if (!finished) break;
  }
  return unlocked;
}

export function lessonUnlocked(lessonId: string, completed: string[], placed = false): boolean {
  const unit = unitForLesson(lessonId);
  if (!unit) return false;
  if (placed || OPEN_UNITS.has(unit.id) || completed.includes(lessonId)) return true;
  if (!unlockedUnitIds(completed).includes(unit.id)) return false;
  const index = unit.lessons.findIndex((lesson) => lesson.id === lessonId);
  if (index <= 0) return true;
  return completed.includes(unit.lessons[index - 1].id);
}

export function nextLesson(units: Unit[], completed: string[], placed = false): Lesson | undefined {
  return units.flatMap((unit) => unit.lessons).find((l) => !completed.includes(l.id) && lessonUnlocked(l.id, completed, placed));
}

/** The lesson after this one on the same track, if it is open. */
export function lessonAfter(lessonId: string, completed: string[], placed = false): Lesson | undefined {
  const unit = unitForLesson(lessonId);
  if (!unit) return undefined;
  const track = (OPEN_UNITS.has(unit.id) ? INTERMEDIATE_UNITS : UNITS).flatMap((u) => u.lessons);
  const following = track[track.findIndex((l) => l.id === lessonId) + 1];
  return following && lessonUnlocked(following.id, completed, placed) ? following : undefined;
}

export { RIFFS, INTERMEDIATE_UNITS };
