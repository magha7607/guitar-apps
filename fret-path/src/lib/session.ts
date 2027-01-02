import { expectedFindAll } from "./curriculum";
import type { Exercise, Lesson } from "./exercises";
import { MAX_HEARTS, REVIEW_ID, XP_PER_ANSWER, completionBonus, weakNotes, type NoteStat } from "./progress";
import { riffById, soundingName } from "./riffs";
import { mixedEarSession } from "./skills";
import {
  choicesFor,
  describePosition,
  isNatural,
  landmarkHint,
  midiAt,
  noteLabel,
  parseNoteKey,
  pick,
  pitchClass,
  positionsForPitchClass,
  shuffle,
  stringName,
  type Position,
} from "./theory";

export type Answer = { choice: string } | { taps: Position[] };
export type Grade = { correct: boolean; notes: { position: Position; correct: boolean }[]; explain: string };

const same = (a: Position, b: Position) => a.string === b.string && a.fret === b.fret;
const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" ");

export function findFretAnswers(exercise: Extract<Exercise, { kind: "find-fret" }>): Position[] {
  return exercise.pitchClasses
    .flatMap((pc) => positionsForPitchClass(pc, [exercise.string], exercise.fretMin, exercise.fretMax))
    .sort((a, b) => a.fret - b.fret);
}

function whereIs(name: string, spots: Position[]): string {
  const places = spots.map((s) => (s.fret === 0 ? "the open string" : `fret ${s.fret}`));
  return `On the ${stringName(spots[0].string)}, ${name} is ${places.join(" or ")}.`;
}

export function grade(exercise: Exercise, answer: Answer): Grade {
  const choice = "choice" in answer ? answer.choice : "";
  const taps = "taps" in answer ? answer.taps : [];
  switch (exercise.kind) {
    case "name-note":
    case "hear-note": {
      const correct = choice === exercise.answer;
      const position = { string: exercise.string, fret: exercise.fret };
      const style = exercise.kind === "name-note" ? exercise.style : exercise.answer.includes("b") ? "flat" : "sharp";
      const extra = exercise.kind === "name-note" ? exercise.explain : undefined;
      return {
        correct,
        notes: [{ position, correct }],
        explain: join(`${cap(describePosition(position))} is ${exercise.answer}.`, extra ?? (correct ? undefined : landmarkHint(position, style))),
      };
    }
    case "find-fret": {
      const tap = taps[0];
      const answers = findFretAnswers(exercise);
      const correct = Boolean(tap) && tap.string === exercise.string && exercise.pitchClasses.includes(pitchClass(midiAt(tap.string, tap.fret)));
      const style = exercise.style ?? "sharp";
      // Credit or blame the note that was asked for, nearest to where the player tapped.
      const target = correct
        ? tap
        : answers.reduce((best, spot) => (tap && Math.abs(spot.fret - tap.fret) < Math.abs(best.fret - tap.fret) ? spot : best));
      const name = noteLabel(midiAt(target.string, target.fret), style);
      const where = whereIs(name, correct ? [tap] : answers);
      const tapped = !correct && tap ? `You tapped ${noteLabel(midiAt(tap.string, tap.fret), style)}.` : undefined;
      return {
        correct,
        notes: [{ position: { string: target.string, fret: target.fret }, correct }],
        explain: join(tapped, where, exercise.explain ?? (correct ? undefined : landmarkHint(target, style))),
      };
    }
    case "find-all": {
      const expected = expectedFindAll(exercise);
      const hit = (spot: Position) => taps.some((tap) => same(tap, spot));
      const stray = taps.some((tap) => !expected.some((spot) => same(spot, tap)));
      const correct = !stray && expected.every(hit);
      const name = noteLabel(exercise.pitchClass, exercise.style ?? "sharp");
      const found = expected.filter(hit).length;
      const list = expected.map((spot) => describePosition(spot)).join("; ");
      return {
        correct,
        notes: expected.map((position) => ({ position, correct: hit(position) })),
        explain: correct
          ? expected.length === 1 ? `That is the only ${name} here.` : `You found all ${expected.length}.`
          : `You found ${found} of ${expected.length}. ${name} is at ${list}.`,
      };
    }
    case "next-step": {
      const riff = riffById(exercise.riffId);
      const note = riff.notes[exercise.index];
      const name = soundingName(note, riff.tuningOffset);
      return {
        correct: choice === exercise.answer,
        notes: [],
        explain: note.label ? `Step ${exercise.index + 1} is the ${name} chord.` : `Step ${exercise.index + 1} is ${name}, ${describePosition(note)}.`,
      };
    }
    case "quiz":
      return { correct: choice === exercise.answer, notes: [], explain: exercise.explain };
    case "practice":
      return { correct: true, notes: [], explain: "" };
  }
}

export type Step = { exercise: Exercise; retry: boolean };

export type Session = {
  steps: Step[];
  index: number;
  hearts: number | null;
  correct: number;
  answered: number;
  xp: number;
  result: Grade | null;
  phase: "ask" | "feedback" | "done" | "failed";
};

export function startSession(lesson: Lesson): Session {
  return {
    steps: lesson.exercises.map((exercise) => ({ exercise, retry: false })),
    index: 0,
    hearts: lesson.free ? null : MAX_HEARTS,
    correct: 0,
    answered: 0,
    xp: 0,
    result: null,
    phase: lesson.exercises.length ? "ask" : "done",
  };
}

export function answerStep(session: Session, answer: Answer): Session {
  if (session.phase !== "ask") return session;
  const step = session.steps[session.index];
  if (step.exercise.kind === "practice") return session;
  const result = grade(step.exercise, answer);
  if (step.retry) return { ...session, result, phase: "feedback" };
  return {
    ...session,
    result,
    phase: "feedback",
    answered: session.answered + 1,
    correct: session.correct + (result.correct ? 1 : 0),
    xp: session.xp + (result.correct ? XP_PER_ANSWER : 0),
    hearts: session.hearts === null || result.correct ? session.hearts : session.hearts - 1,
    // Each missed question comes back once at the end, with no XP or hearts at stake.
    steps: result.correct ? session.steps : [...session.steps, { exercise: step.exercise, retry: true }],
  };
}

export function advanceStep(session: Session): Session {
  const step = session.steps[session.index];
  if (!step) return session;
  const ready = session.phase === "feedback" || (session.phase === "ask" && step.exercise.kind === "practice");
  if (!ready) return session;
  if (session.hearts !== null && session.hearts <= 0) return { ...session, phase: "failed" };
  if (session.index + 1 >= session.steps.length) {
    return { ...session, phase: "done", result: null, xp: session.xp + completionBonus(session.correct) };
  }
  return { ...session, index: session.index + 1, result: null, phase: "ask" };
}

/** The note played before a listening question so the answer can be judged by ear. */
export function referenceFor(exercise: { string: number; fret: number }): { midi: number; label: string } {
  // Several landmarks, so naming one never gives the answer away.
  const options = [0, 3, 5, 7].filter((fret) => {
    const gap = Math.abs(fret - exercise.fret);
    return gap >= 2 && gap <= 9;
  });
  const fret = options[(exercise.string + exercise.fret) % options.length] ?? exercise.fret - 5;
  const midi = midiAt(exercise.string, fret);
  return { midi, label: `${noteLabel(midi)}, ${describePosition({ string: exercise.string, fret })}` };
}

function drillQuestion(spot: Position, i: number, rand: () => number, prefix = "", bounds?: [number, number]): Exercise {
  const midi = midiAt(spot.string, spot.fret);
  if (i % 3 === 2) {
    // An 11-fret window holds exactly one answer, so the intended spot gets the credit.
    const low = Math.max(bounds?.[0] ?? 0, Math.min(spot.fret - 5, (bounds?.[1] ?? Math.max(12, spot.fret)) - 11));
    const high = Math.min(bounds?.[1] ?? Math.max(12, spot.fret), low + 11);
    return {
      kind: "find-fret",
      prompt: `${prefix}${prefix ? "find" : "Find"} ${noteLabel(midi, "both")} on the ${stringName(spot.string)}.`,
      string: spot.string,
      fretMin: low,
      fretMax: high,
      pitchClasses: [pitchClass(midi)],
      style: "both",
    };
  }
  return {
    kind: "name-note",
    prompt: `${prefix}${prefix ? "name" : "Name"} the note on the ${stringName(spot.string)}.`,
    ...spot,
    choices: choicesFor(midi, "sharp", rand),
    answer: noteLabel(midi, "sharp"),
    style: "sharp",
  };
}

export function reviewSpots(stats: Record<string, NoteStat>, today: string): Position[] {
  return weakNotes(stats, today)
    .map(parseNoteKey)
    .filter((spot): spot is Position => spot !== null);
}

export function reviewSession(stats: Record<string, NoteStat>, today: string, rand: () => number = Math.random): Lesson {
  const spots = reviewSpots(stats, today).slice(0, 12);
  const count = spots.length ? Math.max(8, spots.length) : 0;
  const exercises = Array.from({ length: count }, (_, i) => drillQuestion(spots[i % spots.length], i, rand, "Review: "));
  return { id: REVIEW_ID, title: "Weak notes", exercises, free: true };
}

export type DrillOptions = { strings: number[]; fretMin: number; fretMax: number; naturalsOnly: boolean };

export function drillSession(options: DrillOptions, rand: () => number = Math.random): Lesson {
  const spots: Position[] = [];
  for (const string of options.strings) {
    for (let fret = options.fretMin; fret <= options.fretMax; fret++) {
      if (!options.naturalsOnly || isNatural(midiAt(string, fret))) spots.push({ string, fret });
    }
  }
  const chosen = shuffle(spots, rand).slice(0, 10);
  while (spots.length && chosen.length < 10) chosen.push(pick(spots, rand));
  return { id: "drill-session", title: "Fretboard drill", exercises: chosen.map((spot, i) => drillQuestion(spot, i, rand, "", [options.fretMin, options.fretMax])), free: true };
}

export function earSession(rand: () => number = Math.random): Lesson {
  return { id: "ear-session", title: "Ear training mix", exercises: mixedEarSession(rand), free: true };
}

export const MIN_BPM = 40;
export const MAX_BPM = 200;

export function clampBpm(bpm: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

/** Average tempo of recent taps in milliseconds, or null with fewer than two taps. */
export function tapTempo(taps: number[]): number | null {
  const recent = taps.slice(-5);
  if (recent.length < 2) return null;
  const span = recent[recent.length - 1] - recent[0];
  return span > 0 ? clampBpm(60000 / (span / (recent.length - 1))) : null;
}

export function rampBpm(bpm: number, target: number, step = 4): number {
  return bpm >= target ? bpm : clampBpm(Math.min(target, bpm + step));
}
