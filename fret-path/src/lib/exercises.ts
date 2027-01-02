import type { AccidentalStyle, Position } from "./theory";

export type Highlight = Position & { label?: string; root?: boolean };

export type Exercise =
  | {
      kind: "name-note";
      prompt: string;
      string: number;
      fret: number;
      choices: string[];
      answer: string;
      style: AccidentalStyle;
      /** Extra context shown after answering. */
      explain?: string;
    }
  | {
      kind: "find-fret";
      prompt: string;
      string: number;
      fretMin: number;
      fretMax: number;
      pitchClasses: number[];
      style?: AccidentalStyle;
      /** A reference note shown on the board, such as the root of an interval. */
      anchor?: Position;
      explain?: string;
    }
  | {
      kind: "find-all";
      prompt: string;
      strings: number[];
      fretMin: number;
      fretMax: number;
      pitchClass: number;
      style?: AccidentalStyle;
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
      /** A multiple-choice concept or ear-training question. */
      kind: "quiz";
      prompt: string;
      choices: string[];
      answer: string;
      explain: string;
      /** Notes played in order. Questions with audio are ear training. */
      audio?: number[];
      /** Whether the audio notes also sound together at the end. */
      together?: boolean;
      marks?: Highlight[];
      frets?: [number, number];
    }
  | {
      kind: "practice";
      prompt: string;
      detail: string;
      bpm: number;
      marks: Highlight[];
      frets: [number, number];
      /** An original demo phrase, one entry per step. */
      demo?: number[][];
      /** Clicks per beat to start with. */
      subdivision?: number;
      /** Tempo to build toward. */
      targetBpm?: number;
    };

export type PracticeCard = Extract<Exercise, { kind: "practice" }>;
export type Quiz = Extract<Exercise, { kind: "quiz" }>;

export type Lesson = {
  id: string;
  title: string;
  exercises: Exercise[];
  /** Practice sessions have no hearts and are not stored as completed lessons. */
  free?: boolean;
};

export type Unit = {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  lessons: Lesson[];
};
