import { positionsForPitchClass, type AccidentalStyle, type Spot } from "./theory";

export type Highlight = Spot & { label?: string; root?: boolean };

/** One playback event: several notes sound together, one note sounds alone. */
export type Sound = { midis: number[]; at: number };

type Common = {
  prompt: string;
  /** Shown after answering, right or wrong. */
  explain?: string;
};

export type Exercise =
  | (Common & {
      kind: "name-note";
      string: number;
      fret: number;
      choices: string[];
      answer: string;
      style: AccidentalStyle;
    })
  | (Common & {
      kind: "find-fret";
      string: number;
      fretMin: number;
      fretMax: number;
      pitchClasses: number[];
      /** Reference notes shown on the neck, such as the root of an interval. */
      hints?: Highlight[];
      /** Skip fretboard-note stats when the question tests something else. */
      noStats?: boolean;
    })
  | (Common & {
      kind: "find-all";
      strings: number[];
      fretMin: number;
      fretMax: number;
      pitchClass: number;
      hints?: Highlight[];
      noStats?: boolean;
    })
  | (Common & {
      kind: "hear-note";
      string: number;
      fret: number;
      choices: string[];
      answer: string;
    })
  | (Common & {
      kind: "next-step";
      riffId: string;
      index: number;
      ask: "note" | "fret";
      choices: string[];
      answer: string;
    })
  | (Common & {
      kind: "quiz";
      choices: string[];
      answer: string;
      marks?: Highlight[];
      frets?: [number, number];
      sound?: Sound[];
    })
  | (Common & {
      kind: "practice";
      detail: string;
      bpm: number;
      marks: Highlight[];
      frets: [number, number];
      sound?: Sound[];
    });

export type Lesson = {
  id: string;
  title: string;
  exercises: Exercise[];
  /** "lesson" counts toward the path. Other modes never add a completed lesson. */
  mode?: "lesson" | "review" | "drill" | "placement";
};

export type Unit = {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  lessons: Lesson[];
};

export function expectedFindAll(exercise: Extract<Exercise, { kind: "find-all" }>): Spot[] {
  return positionsForPitchClass(exercise.pitchClass, exercise.strings, exercise.fretMin, exercise.fretMax);
}

export function expectedFindFret(exercise: Extract<Exercise, { kind: "find-fret" }>): Spot[] {
  return exercise.pitchClasses.flatMap((pc) => positionsForPitchClass(pc, [exercise.string], exercise.fretMin, exercise.fretMax));
}

export function sameSpots(a: Spot[], b: Spot[]): boolean {
  return a.length === b.length && a.every((spot) => b.some((other) => other.string === spot.string && other.fret === spot.fret));
}

export function sequence(midis: number[], gap = 0.4, start = 0): Sound[] {
  return midis.map((midi, i) => ({ midis: [midi], at: start + i * gap }));
}
