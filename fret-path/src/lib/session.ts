import { findQ, nameQ } from "./curriculum";
import { expectedFindAll, expectedFindFret, type Exercise, type Lesson } from "./exercises";
import { deck, mulberry32, shuffle } from "./random";
import { riffById, soundingName } from "./riffs";
import { OPEN_MIDI, STRING_LABELS, isNatural, midiAt, noteName, parseNoteKey, pitchClass, spotLabel, type Spot } from "./theory";

export const HEARTS = 5;
export const PLACEMENT_PASS = 10;
export const PLACEMENT_SIZE = 12;

export function reviewLesson(keys: string[], seed: number): Lesson {
  const rand = mulberry32(seed);
  const spots = keys.map(parseNoteKey).filter((s): s is Spot => s !== null && s.fret <= 15).slice(0, 12);
  const exercises: Exercise[] = [];
  if (spots.length > 0) {
    const total = Math.max(8, spots.length);
    for (let i = 0; i < total; i++) {
      const spot = spots[i % spots.length];
      const round = Math.floor(i / spots.length);
      if ((i + round) % 2 === 1) {
        exercises.push(findQ(spot, "sharp", 0, Math.max(12, spot.fret)));
      } else {
        exercises.push(nameQ(spot, "sharp", rand, false, `Review: name this note on the ${STRING_LABELS[spot.string]} string.`));
      }
    }
  }
  return { id: "review-session", title: "Weak notes", exercises, mode: "review" };
}

export function fretboardDrill(strings: number[], naturalsOnly: boolean, seed: number, count = 10): Lesson {
  const rand = mulberry32(seed);
  const spots = strings.flatMap((string) =>
    Array.from({ length: 12 }, (_, i) => ({ string, fret: i + 1 })).filter((s) => !naturalsOnly || isNatural(midiAt(s.string, s.fret))),
  );
  const next = deck(spots, rand);
  const exercises = spots.length === 0 ? [] : Array.from({ length: count }, (_, i) => (i % 2 ? findQ(next(), "sharp", 0, 12) : nameQ(next(), "sharp", rand, naturalsOnly)));
  return { id: "drill-fretboard", title: "Fretboard drill", exercises, mode: "drill" };
}

export function placementLesson(seed: number): Lesson {
  const rand = mulberry32(seed);
  const spots = shuffle([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5], rand).map((string) => ({ string, fret: 1 + Math.floor(rand() * 11) }));
  const exercises = spots.map((spot, i) => (i % 2 ? findQ(spot, "both", 0, 12) : nameQ(spot, "both", rand)));
  return { id: "placement", title: "Placement check", exercises, mode: "placement" };
}

export function usesHearts(lesson: Lesson): boolean {
  return (lesson.mode ?? "lesson") === "lesson";
}

export function scoredCount(lesson: Lesson): number {
  return lesson.exercises.filter((e) => e.kind !== "practice").length;
}

/** With sound off, listening questions on the main path become reading questions. */
export function adaptForSound(exercise: Exercise, soundOn: boolean): Exercise {
  if (soundOn || exercise.kind !== "hear-note") return exercise;
  return {
    kind: "name-note",
    prompt: `Sound is off. Name the highlighted note on the ${STRING_LABELS[exercise.string]} string.`,
    string: exercise.string,
    fret: exercise.fret,
    choices: exercise.choices,
    answer: exercise.answer,
    style: "sharp",
  };
}

export function needsSound(lesson: Lesson): boolean {
  return lesson.exercises.some((e) => e.kind === "quiz" && e.sound);
}

/** Which fretboard notes to record for this answer. */
export function statsFor(exercise: Exercise, correct: boolean, taps: Spot[]): { spot: Spot; correct: boolean }[] {
  switch (exercise.kind) {
    case "name-note":
      return [{ spot: { string: exercise.string, fret: exercise.fret }, correct }];
    case "find-fret": {
      if (exercise.noStats) return [];
      const spot = correct ? taps[0] : expectedFindFret(exercise)[0];
      return spot ? [{ spot: { string: spot.string, fret: spot.fret }, correct }] : [];
    }
    case "find-all": {
      if (exercise.noStats) return [];
      return expectedFindAll(exercise).map((spot) => ({
        spot,
        correct: taps.some((t) => t.string === spot.string && t.fret === spot.fret),
      }));
    }
    default:
      return [];
  }
}

function howToFind(spot: Spot): string {
  const open = noteName(OPEN_MIDI[spot.string]);
  if (spot.fret === 0) return `The open string is ${open}.`;
  if (spot.fret === 12) return `Fret 12 repeats the open ${open}.`;
  const anchor = spot.fret > 8 ? 12 : 0;
  const steps = Math.abs(spot.fret - anchor);
  return `Count ${steps} half ${steps === 1 ? "step" : "steps"} ${anchor === 0 ? "up from" : "down from"} ${open} at fret ${anchor}.`;
}

/** The explanation shown under the verdict. */
export function explain(exercise: Exercise, taps: Spot[] = []): string {
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  switch (exercise.kind) {
    case "name-note":
      return `${cap(spotLabel(exercise))} is ${exercise.answer}. ${exercise.explain ?? howToFind(exercise)}`;
    case "hear-note": {
      const steps = exercise.fret;
      return `That was ${exercise.answer}, ${steps} half ${steps === 1 ? "step" : "steps"} above the open ${noteName(OPEN_MIDI[exercise.string])}.`;
    }
    case "find-fret": {
      const spots = expectedFindFret(exercise);
      const tapped = taps[0];
      const hit = tapped && exercise.pitchClasses.includes(pitchClass(midiAt(tapped.string, tapped.fret)));
      const where = spots.map((s) => `fret ${s.fret}`).join(" or ");
      const name = noteName(exercise.pitchClasses[0]);
      const lead = hit ? `${cap(spotLabel(tapped))}.` : `${tapped ? `Fret ${tapped.fret} is ${noteName(midiAt(tapped.string, tapped.fret))}. ` : ""}${name} is at ${where}.`;
      return `${lead} ${exercise.explain ?? (spots[0] ? howToFind(spots[0]) : "")}`.trim();
    }
    case "find-all": {
      const spots = expectedFindAll(exercise);
      const list = spots.map((s) => `${STRING_LABELS[s.string]} ${s.fret}`).join(", ");
      return `${noteName(exercise.pitchClass)}: ${list}.${exercise.explain ? ` ${exercise.explain}` : ""}`;
    }
    case "next-step": {
      if (exercise.explain) return exercise.explain;
      const riff = riffById(exercise.riffId);
      return `The answer is ${soundingName(riff.notes[exercise.index], riff.tuningOffset)}.`;
    }
    case "quiz":
      return exercise.explain ?? `The answer is ${exercise.answer}.`;
    default:
      return "";
  }
}

export const MAX_RETRIES = 3;

/** A missed question comes back once at the end, with choices reshuffled. */
export function retryOf(exercise: Exercise, seed: number): Exercise {
  if ("choices" in exercise && exercise.kind !== "quiz") {
    return { ...exercise, choices: shuffle(exercise.choices, mulberry32(seed)) };
  }
  return { ...exercise };
}

export function canRetry(lesson: Lesson): boolean {
  return lesson.mode !== "placement";
}
