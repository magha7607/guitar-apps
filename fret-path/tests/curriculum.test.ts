import assert from "node:assert/strict";
import { test } from "node:test";
import { INTERMEDIATE_UNITS, LESSONS as OUTLINE, UNITS, lessonAfter, lessonById as outlineById, lessonUnlocked, nextLesson, unlockedUnitIds } from "../src/lib/curriculum";
import { expectedFindAll, expectedFindFret, type Exercise, type Lesson } from "../src/lib/exercises";
import { DRILLS, INTERMEDIATE_LESSONS, buildDrill, intermediateLesson } from "../src/lib/intermediate";
import { riffById, soundingName } from "../src/lib/riffs";
import { PLACEMENT_SIZE } from "../src/lib/placement";
import { adaptForSound, explain, fretboardDrill, needsSound, placementLesson, retryOf, reviewLesson, statsFor, usesHearts } from "../src/lib/session";
import { isNatural, midiAt, namesMatch, pitchClass, pitchClassOf, type Spot } from "../src/lib/theory";

const lessonById = (id: string) => intermediateLesson(id) ?? outlineById(id);
const LESSONS = OUTLINE.map((l) => lessonById(l.id)!);

const LEGACY_IDS = [
  "low-e-1", "low-e-2", "low-e-3", "a-1", "a-2", "acc-1", "acc-2", "acc-3", "oct-1", "oct-2", "d-1", "d-2", "g-1", "g-2",
  "b-1", "b-2", "he-1", "he-2", "mix-1", "mix-2", "chr-1", "pick-1", "pent-1", "pent-2", "pow-1",
  "sweet-child-learn", "jungle-learn", "paradise-city-learn", "knockin-learn", "patience-learn",
  "even-flow-learn", "alive-learn", "black-learn", "yellow-ledbetter-learn", "better-man-learn",
];

const inRange = (s: Spot, [a, b]: [number, number]) => s.string >= 0 && s.string <= 5 && s.fret >= a && s.fret <= b;

function check(e: Exercise, where: string) {
  const msg = `${where}: ${e.prompt}`;
  assert.ok(!/undefined|NaN|\b[aA] octave/.test(JSON.stringify(e)), msg);
  if ("choices" in e) {
    assert.ok(e.choices.includes(e.answer), `answer missing in ${msg}`);
    assert.equal(new Set(e.choices).size, e.choices.length, msg);
    // A triad has only three inversions.
    assert.equal(e.choices.length, e.prompt.endsWith("Which inversion is it?") ? 3 : 4, msg);
  }
  if (e.kind === "name-note" || e.kind === "hear-note") {
    const midi = midiAt(e.string, e.fret);
    assert.ok(namesMatch(e.answer, midi), msg);
    assert.equal(new Set(e.choices.map(pitchClassOf)).size, e.choices.length, `duplicate pitch in ${msg}`);
  }
  if (e.kind === "hear-note") assert.ok(e.fret > 0 && e.fret < 12, msg);
  if (e.kind === "find-fret") {
    assert.ok(expectedFindFret(e).length > 0, msg);
    for (const h of e.hints ?? []) assert.ok(inRange(h, [e.fretMin, e.fretMax]), msg);
  }
  if (e.kind === "find-all") {
    assert.ok(expectedFindAll(e).length > 0, msg);
    for (const h of e.hints ?? []) assert.ok(inRange(h, [e.fretMin, e.fretMax]), msg);
  }
  if (e.kind === "quiz" || e.kind === "practice") {
    for (const m of e.marks ?? []) assert.ok(e.frets && e.frets[0] >= 0 && inRange(m, e.frets), msg);
  }
  if (e.kind === "next-step") {
    const riff = riffById(e.riffId);
    const note = riff.notes[e.index];
    if (note.label) {
      assert.equal(e.answer, note.label);
      assert.ok(e.choices.every((c) => /^[A-G]/.test(c)), msg);
    } else if (e.ask === "fret") {
      assert.equal(e.answer, String(note.fret));
      assert.ok(e.choices.every((c) => /^\d+$/.test(c)), msg);
    } else assert.equal(e.answer, soundingName(note, riff.tuningOffset));
  }
  if (e.kind !== "practice") assert.ok(explain(e).length > 5, msg);
}
const checkLesson = (l: Lesson) => {
  assert.ok(l.exercises.length > 0, l.id);
  l.exercises.forEach((e) => check(e, l.id));
};

test("every original lesson id survives, in order", () => {
  assert.deepEqual(UNITS.flatMap((u) => u.lessons.map((l) => l.id)), LEGACY_IDS);
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
});

test("the outline matches the lessons that load on demand", () => {
  const listed = INTERMEDIATE_UNITS.flatMap((u) => u.lessons.map((l) => l.id));
  assert.deepEqual(INTERMEDIATE_LESSONS.map((l) => l.id), listed);
  assert.ok(UNITS.every((u) => u.lessons.every((l) => l.exercises.length > 0)));
});

test("every lesson question is answerable", () => LESSONS.forEach(checkLesson));

test("generated drills, reviews and placement checks are answerable", () => {
  for (let seed = 1; seed <= 60; seed++) {
    for (const d of DRILLS) checkLesson(buildDrill(d.id, seed));
    checkLesson(placementLesson(seed));
    checkLesson(fretboardDrill([0, 3], seed % 2 === 0, seed));
    checkLesson(reviewLesson(["0:5", "3:14", "bad"], seed));
  }
  assert.equal(placementLesson(1).exercises.length, PLACEMENT_SIZE);
  assert.equal(reviewLesson(["2:4"], 1).exercises.length, 8);
  assert.equal(reviewLesson([], 1).exercises.length, 0);
  assert.equal(fretboardDrill([], true, 1).exercises.length, 0);
});

test("correct answers are not always in the same slot", () => {
  const slots = new Set<number>();
  for (const l of LESSONS) for (const e of l.exercises) if (e.kind === "next-step") slots.add(e.choices.indexOf(e.answer));
  assert.equal(slots.size, 4);
});

test("lesson content matches lesson titles", () => {
  const strings = (id: string) => new Set(lessonById(id)!.exercises.map((e) => ("string" in e ? e.string : -1)));
  assert.deepEqual([...strings("acc-1")].sort(), [0, 1]);
  for (const e of lessonById("oct-1")!.exercises) assert.ok("string" in e && [2, 3].includes(e.string));
  for (const e of lessonById("oct-2")!.exercises) assert.ok("string" in e && [4, 5].includes(e.string));
  for (const e of lessonById("low-e-1")!.exercises) if ("choices" in e) assert.ok(e.choices.every((c) => isNatural(pitchClassOf(c))));
  for (const e of lessonById("acc-2")!.exercises) if ("choices" in e) assert.ok(e.choices.every((c) => !c.includes("#")));
});

test("unlocking keeps the original order and adds placement", () => {
  assert.deepEqual(unlockedUnitIds([]), ["low-e"]);
  assert.deepEqual(unlockedUnitIds(["low-e-1", "low-e-2", "low-e-3"]), ["low-e", "a-string"]);
  assert.equal(lessonUnlocked("low-e-2", []), false);
  assert.equal(lessonUnlocked("low-e-2", ["low-e-1"]), true);
  assert.equal(lessonUnlocked("alive-learn", [], true), true);
  assert.equal(unlockedUnitIds([], true).length, UNITS.length);
  assert.equal(lessonUnlocked("nope", [], true), false);
  for (const u of INTERMEDIATE_UNITS) for (const l of u.lessons) assert.ok(lessonUnlocked(l.id, []));
  assert.equal(nextLesson(UNITS, ["low-e-1"])?.id, "low-e-2");
  assert.equal(nextLesson(UNITS, LEGACY_IDS), undefined);
  assert.equal(lessonAfter("low-e-1", ["low-e-1"])?.id, "low-e-2");
  assert.equal(lessonAfter("better-man-learn", LEGACY_IDS), undefined);
});

test("session rules", () => {
  const find: Exercise = { kind: "find-fret", prompt: "x", string: 0, fretMin: 0, fretMax: 11, pitchClasses: [7] };
  assert.deepEqual(statsFor(find, false, [{ string: 0, fret: 4 }]), [{ spot: { string: 0, fret: 3 }, correct: false }]);
  assert.match(explain(find, [{ string: 0, fret: 4 }]), /Fret 4 is G#\. G is at fret 3/);
  assert.deepEqual(statsFor({ ...find, noStats: true }, true, [{ string: 0, fret: 3 }]), []);
  const all: Exercise = { kind: "find-all", prompt: "x", strings: [0], fretMin: 0, fretMax: 12, pitchClass: pitchClass(40) };
  assert.deepEqual(statsFor(all, false, [{ string: 0, fret: 0 }]).map((s) => s.correct), [true, false]);

  const hear = lessonById("low-e-1")!.exercises.find((e) => e.kind === "hear-note")!;
  assert.equal(adaptForSound(hear, false).kind, "name-note");
  assert.equal(adaptForSound(hear, true), hear);
  assert.deepEqual(statsFor(hear, false, []), []);
  assert.ok(needsSound(lessonById("adv-ear-1")!));
  assert.ok(!needsSound(lessonById("adv-int-1")!));
  assert.ok(usesHearts(lessonById("low-e-1")!));
  assert.ok(!usesHearts(reviewLesson(["0:1"], 1)));
  const again = retryOf(hear, 3);
  assert.notEqual(again, hear);
  check(again, "retry");
});
