import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const c = load("src/lib/curriculum.ts");
const t = load("src/lib/theory.ts");
const r = load("src/lib/riffs.ts");
const s = load("src/lib/session.ts");
const k = load("src/lib/skills.ts");

const ORIGINAL = ["low-e-1","low-e-2","low-e-3","a-1","a-2","acc-1","acc-2","acc-3","oct-1","oct-2","d-1","d-2","g-1","g-2","b-1","b-2","he-1","he-2","mix-1","mix-2","chr-1","pick-1","pent-1","pent-2","pow-1","sweet-child-learn","jungle-learn","paradise-city-learn","knockin-learn","patience-learn","even-flow-learn","alive-learn","black-learn","yellow-ledbetter-learn","better-man-learn"];

function check(ex, where) {
  assert.ok(ex.prompt && !/undefined|NaN/.test(ex.prompt), where);
  if (ex.choices) {
    assert.ok(ex.choices.includes(ex.answer), `${where}: answer ${ex.answer} missing`);
    assert.equal(new Set(ex.choices).size, ex.choices.length, where);
    assert.ok(ex.choices.length >= 3, where);
    assert.ok(s.grade(ex, { choice: ex.answer }).correct, where);
    const wrong = s.grade(ex, { choice: ex.choices.find((x) => x !== ex.answer) });
    assert.ok(!wrong.correct && wrong.explain && !/undefined|NaN/.test(wrong.explain), where);
  }
  if (ex.kind === "name-note" || ex.kind === "hear-note") {
    assert.ok(t.namesMatch(ex.answer, t.midiAt(ex.string, ex.fret)), where);
  }
  if (ex.kind === "find-fret") {
    const answers = s.findFretAnswers(ex);
    assert.ok(answers.length > 0, where);
    assert.ok(s.grade(ex, { taps: [answers[0]] }).correct, where);
    if (ex.anchor) assert.ok(ex.anchor.fret >= ex.fretMin && ex.anchor.fret <= ex.fretMax, where);
  }
  if (ex.kind === "find-all") {
    const expected = c.expectedFindAll(ex);
    assert.ok(expected.length > 0, where);
    assert.ok(s.grade(ex, { taps: expected }).correct, where);
  }
  if (ex.kind === "next-step") {
    const riff = r.riffById(ex.riffId);
    const note = riff.notes[ex.index];
    assert.equal(ex.answer, ex.ask === "note" ? r.soundingName(note, riff.tuningOffset) : String(note.fret), where);
    if (note.label) assert.ok(ex.choices.every((x) => /^[A-G]/.test(x)), where);
    else if (ex.ask === "fret") assert.ok(ex.choices.every((x) => /^\d+$/.test(x)), where);
    else assert.ok(ex.choices.every((x) => t.SHARP_NAMES.includes(x)), where);
  }
  if (ex.marks) {
    for (const m of ex.marks) {
      assert.ok(m.string >= 0 && m.string <= 5 && m.fret >= ex.frets[0] && m.fret <= ex.frets[1] && m.fret >= 0 && m.fret <= 20, `${where}: mark ${m.string}:${m.fret}`);
    }
  }
  if (ex.kind === "practice") assert.ok(ex.bpm >= s.MIN_BPM && (ex.targetBpm ?? ex.bpm) >= ex.bpm, where);
}

test("every original lesson id survives in the same order", () => {
  assert.deepEqual(c.LESSONS.map((l) => l.id), ORIGINAL);
  assert.equal(new Set(c.ALL_LESSONS.map((l) => l.id)).size, c.ALL_LESSONS.length);
});

test("every exercise in every lesson is answerable", () => {
  for (const lesson of c.ALL_LESSONS) {
    assert.ok(lesson.exercises.length > 0);
    lesson.exercises.forEach((ex, i) => check(ex, `${lesson.id}#${i}`));
  }
});

test("generated practice sessions are answerable", () => {
  const rand = t.mulberry32(9);
  const stats = { "0:0": { correct: 0, wrong: 2, interval: 0, due: "2027-01-01" }, "4:12": { correct: 0, wrong: 1, interval: 0, due: "2027-01-01" }, "9:1": { correct: 0, wrong: 1, interval: 0, due: "2027-01-01" } };
  const review = s.reviewSession(stats, "2027-01-02", rand);
  assert.equal(review.exercises.length, 8);
  review.exercises.forEach((ex, i) => check(ex, `review#${i}`));
  for (const ex of review.exercises.filter((e) => e.kind === "find-fret")) assert.equal(s.findFretAnswers(ex).length, 1);
  assert.equal(s.reviewSession({}, "2027-01-02").exercises.length, 0);
  for (const [fretMin, fretMax] of [[0, 5], [5, 12], [0, 12], [12, 17]]) {
    const drill = s.drillSession({ strings: [0, 3], fretMin, fretMax, naturalsOnly: true }, rand);
    assert.equal(drill.exercises.length, 10);
    drill.exercises.forEach((ex, i) => {
      check(ex, `drill#${i}`);
      assert.ok([0, 3].includes(ex.string));
      const fret = ex.kind === "find-fret" ? s.findFretAnswers(ex)[0].fret : ex.fret;
      assert.ok(fret >= fretMin && fret <= fretMax && t.isNatural(t.midiAt(ex.string, fret)));
    });
  }
  for (let n = 0; n < 20; n++) s.earSession(rand).exercises.forEach((ex, i) => check(ex, `ear#${i}`));
});

test("correct answers are spread across positions", () => {
  const quizzes = c.ALL_LESSONS.flatMap((l) => l.exercises).filter((e) => e.choices);
  const first = quizzes.filter((e) => e.choices[0] === e.answer).length / quizzes.length;
  assert.ok(first > 0.15 && first < 0.4, `first-position share ${first}`);
});

test("lessons cover what their titles promise", () => {
  const strings = (id) => [...new Set(c.lessonById(id).exercises.map((e) => e.string))].sort();
  assert.deepEqual(strings("acc-1"), [0, 1]);
  const anchors = (id) => [...new Set(c.lessonById(id).exercises.filter((e) => e.anchor).map((e) => e.anchor.string))].sort();
  assert.deepEqual(anchors("oct-1"), [0, 1]);
  assert.deepEqual(anchors("oct-2"), [2, 3]);
  for (const ex of c.lessonById("low-e-1").exercises) assert.ok(ex.choices.every((x) => x.length === 1));
});

test("unlocking follows the main path and skills stay open", () => {
  assert.deepEqual(c.unlockedUnitIds([]), ["low-e"]);
  assert.ok(!c.lessonUnlocked("low-e-2", []));
  assert.ok(c.lessonUnlocked("low-e-2", ["low-e-1"]));
  assert.ok(c.lessonUnlocked("a-1", ORIGINAL.slice(0, 3)));
  assert.ok(c.SKILL_LESSONS.every((l) => c.lessonUnlocked(l.id, [])));
  assert.deepEqual(c.unlockedUnitIds(c.SKILL_LESSONS.map((l) => l.id)), ["low-e"]);
  assert.equal(c.nextLesson([]).id, "low-e-1");
  assert.equal(c.nextLesson(["low-e-1"], "low-e-1").id, "low-e-2");
  assert.equal(c.nextLesson(["skill-int-1"], "skill-int-1").id, "skill-int-2");
  assert.equal(c.nextLesson(ORIGINAL), undefined);
});

test("harmony helpers", () => {
  assert.deepEqual(k.diatonicChords("G"), ["G", "Am", "Bm", "C", "D", "Em"]);
  assert.deepEqual(k.diatonicChords("E"), ["E", "F#m", "G#m", "A", "B", "C#m"]);
  const led = k.voiceLead([{ root: "G", quality: "major" }, { root: "C", quality: "major" }, { root: "D", quality: "major" }]);
  const frets = led.flat().map((n) => n.fret);
  assert.ok(Math.max(...frets) - Math.min(...frets) <= 5);
});

test("node labels keep AA contrast on every unit color", () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const unit of c.UNITS) {
    const ratio = (lum(unit.accent) + 0.05) / (lum("#14200c") + 0.05);
    assert.ok(ratio >= 4.5, `${unit.id} ${ratio}`);
  }
});
