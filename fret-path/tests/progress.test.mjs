import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const p = load("src/lib/progress.ts");
const { mergeProgress } = load("src/lib/merge.ts");
const { applyChange, createSync, toPayload } = load("src/lib/sync.ts");
const s = load("src/lib/session.ts");
const c = load("src/lib/curriculum.ts");

const base = (extra = {}) => ({ ...p.emptyProgress(), ...extra });
const yesterday = base({ xp: 500, streak: 4, lastGoalDate: "2027-01-01", dailyXp: 120, dailyDate: "2027-01-01", completedLessons: ["low-e-1"] });

test("dates", () => {
  assert.ok(p.isDateStamp("2028-02-29"));
  for (const bad of ["2027-02-30", "2027-13-01", "nope", 5, null]) assert.ok(!p.isDateStamp(bad));
  assert.equal(p.addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(p.dayGap("2027-03-13", "2027-03-15"), 2);
});

test("a streak shows only while it is alive", () => {
  assert.equal(p.activeStreak(yesterday, "2027-01-01"), 4);
  assert.equal(p.activeStreak(yesterday, "2027-01-02"), 4);
  assert.equal(p.activeStreak(yesterday, "2027-01-03"), 0);
  assert.equal(p.activeStreak(base(), "2027-01-03"), 0);
  const week = p.streakWeek(yesterday, "2027-01-02");
  assert.deepEqual(week.map((d) => d.hit), [false, false, true, true, true, true, false]);
  assert.ok(week[6].isToday);
});

test("streaks grow, hold and reset", () => {
  assert.equal(p.nextStreak(yesterday, 30, "2027-01-02").streak, 4);
  assert.deepEqual(p.nextStreak(yesterday, 40, "2027-01-02"), { streak: 5, lastGoalDate: "2027-01-02" });
  assert.equal(p.nextStreak(yesterday, 80, "2027-01-01").streak, 4);
  assert.equal(p.nextStreak(yesterday, 40, "2027-01-05").streak, 1);
});

test("toggling sound on a new day does not reuse yesterday's XP", () => {
  assert.equal(toPayload(yesterday, "2027-01-02").dailyXp, 0);
  const local = applyChange(yesterday, { soundOn: false }, 0, "2027-01-02");
  const saved = mergeProgress(yesterday, toPayload(local, "2027-01-02"), "2027-01-02");
  assert.equal(saved.dailyXp, 0);
  assert.equal(saved.streak, 4);
  assert.equal(saved.lastGoalDate, "2027-01-01");
  assert.equal(saved.soundOn, false);
});

test("merging never loses XP, lessons or badges", () => {
  const stored = base({ ...yesterday, badges: ["custom-old"], completedLessons: ["low-e-1", "review-session"] });
  const out = mergeProgress(stored, { xp: 10, completedLessons: ["low-e-2", "bogus", 7], dailyXp: -5 }, "2027-01-01");
  assert.equal(out.xp, 500);
  assert.equal(out.dailyXp, 120);
  assert.deepEqual(out.completedLessons, ["low-e-1", "review-session", "low-e-2"]);
  assert.ok(out.badges.includes("custom-old") && out.badges.includes("reviewer"));
  assert.deepEqual(mergeProgress(stored, { completedLessons: 42, noteStats: [1], xp: "x" }, "2027-01-01").completedLessons, stored.completedLessons);
});

test("an older date cannot roll the day back", () => {
  const out = mergeProgress(yesterday, { dailyXp: 200 }, "2026-12-31");
  assert.equal(out.dailyDate, "2027-01-01");
  assert.equal(out.dailyXp, 120);
  assert.equal(out.lastGoalDate, "2027-01-01");
});

test("older note stats do not overwrite newer ones", () => {
  const stat = { correct: 5, wrong: 2, interval: 4, due: "2027-01-05" };
  const stored = base({ noteStats: { "0:3": stat } });
  assert.deepEqual(mergeProgress(stored, { noteStats: { "0:3": { ...stat, correct: 1 } } }, "2027-01-01").noteStats["0:3"], stat);
  assert.equal(mergeProgress(stored, { noteStats: { "0:3": { ...stat, correct: 6 } } }, "2027-01-01").noteStats["0:3"].correct, 6);
});

test("skill lessons earn badges", () => {
  const out = mergeProgress(base(), { completedLessons: c.SKILL_LESSONS.map((l) => l.id) }, "2027-01-01");
  assert.ok(out.badges.includes("skills-1") && out.badges.includes("skills-all"));
});

test("spaced repetition grows once per due date", () => {
  let stat = p.reviewNote(undefined, false, "2027-01-01");
  assert.equal(p.masteryOf(stat), "weak");
  assert.deepEqual(p.weakNotes({ a: stat }, "2027-01-01"), ["a"]);
  stat = p.reviewNote(stat, true, "2027-01-01");
  stat = p.reviewNote(stat, true, "2027-01-01");
  assert.deepEqual(stat, { correct: 2, wrong: 1, interval: 1, due: "2027-01-02" });
  assert.deepEqual(p.weakNotes({ a: stat }, "2027-01-01"), []);
  stat = p.reviewNote(p.reviewNote(stat, true, "2027-01-02"), true, "2027-01-04");
  assert.equal(stat.interval, 4);
  assert.equal(p.masteryOf(stat), "solid");
  assert.equal(p.masteryOf(undefined), "unseen");
  assert.deepEqual(p.accuracyOf({ a: stat }), { answered: 5, percent: 80 });
  assert.equal(p.accuracyOf({}).percent, null);
});

const q = (answer) => ({ kind: "quiz", prompt: "?", choices: ["a", "b", "c"], answer, explain: "because" });

test("missed questions return once and XP matches the original rules", () => {
  let x = s.startSession({ id: "l", title: "l", exercises: [q("a"), q("b")] });
  assert.equal(s.advanceStep(x), x);
  x = s.answerStep(x, { choice: "c" });
  assert.equal(s.answerStep(x, { choice: "a" }), x);
  assert.equal(x.hearts, 4);
  assert.equal(x.steps.length, 3);
  x = s.advanceStep(x);
  x = s.advanceStep(s.answerStep(x, { choice: "b" }));
  assert.ok(x.steps[x.index].retry);
  x = s.answerStep(x, { choice: "c" });
  assert.equal(x.hearts, 4);
  assert.equal(x.steps.length, 3);
  x = s.advanceStep(x);
  assert.equal(x.phase, "done");
  assert.equal(x.xp, 10 + 16);
  assert.equal(s.advanceStep(x), x);
});

test("running out of hearts fails after showing the answer; practice has no hearts", () => {
  const exercises = Array.from({ length: 6 }, () => q("a"));
  let x = s.startSession({ id: "l", title: "l", exercises });
  for (let i = 0; i < 5; i++) {
    x = s.answerStep(x, { choice: "b" });
    assert.equal(x.phase, "feedback");
    x = s.advanceStep(x);
  }
  assert.equal(x.phase, "failed");
  let free = s.startSession({ id: "f", title: "f", exercises, free: true });
  for (let i = 0; i < 6; i++) free = s.advanceStep(s.answerStep(free, { choice: "b" }));
  assert.equal(free.phase, "ask");
});

test("a wrong fret is recorded against the note that was asked for", () => {
  const g = s.grade({ kind: "find-fret", prompt: "", string: 0, fretMin: 0, fretMax: 11, pitchClasses: [7] }, { taps: [{ string: 0, fret: 5 }] });
  assert.deepEqual(g.notes, [{ position: { string: 0, fret: 3 }, correct: false }]);
  assert.match(g.explain, /You tapped A\. On the low E string, G is fret 3\./);
  const all = s.grade({ kind: "find-all", prompt: "", strings: [0], fretMin: 0, fretMax: 12, pitchClass: 4 }, { taps: [{ string: 0, fret: 0 }] });
  assert.deepEqual(all.notes.map((n) => n.correct), [true, false]);
});

test("listening questions always have a different reference note", () => {
  for (let string = 0; string < 6; string++) {
    for (let fret = 0; fret <= 12; fret++) assert.notEqual(s.referenceFor({ string, fret }).midi % 12, load("src/lib/theory.ts").midiAt(string, fret) % 12);
  }
});

test("tempo helpers", () => {
  assert.equal(s.tapTempo([0]), null);
  assert.equal(s.tapTempo([0, 500, 1000]), 120);
  assert.equal(s.tapTempo([0, 10]), 200);
  assert.equal(s.rampBpm(98, 100), 100);
  assert.equal(s.rampBpm(110, 100), 110);
});

test("saves run one at a time and keep the newest change", async () => {
  let server = base();
  const calls = [];
  let release;
  const gate = new Promise((r) => (release = r));
  let seen;
  const sync = createSync(
    async (body) => {
      calls.push(body.xp);
      if (calls.length === 1) await gate;
      server = mergeProgress(server, body, body.dailyDate);
      return server;
    },
    (progress, status) => (seen = { progress, status }),
    () => "2027-01-01",
  );
  sync.load(base());
  const bump = () => sync.update((cur) => applyChange(cur, {}, 10, "2027-01-01"));
  bump();
  await new Promise((r) => setImmediate(r));
  bump();
  const last = bump();
  assert.equal(seen.progress.xp, 30);
  release();
  assert.ok(await last);
  assert.deepEqual(calls, [10, 30]);
  assert.deepEqual([seen.progress.xp, seen.status], [30, "idle"]);
});

test("a failed save keeps local progress and can be retried", async () => {
  let fail = true;
  let seen;
  const sync = createSync(
    async (body) => {
      if (fail) throw new Error("offline");
      return body;
    },
    (progress, status) => (seen = { progress, status }),
    () => "2027-01-01",
  );
  sync.load(base());
  assert.equal(await sync.update((cur) => applyChange(cur, {}, 10, "2027-01-01")), false);
  assert.deepEqual([seen.progress.xp, seen.status], [10, "error"]);
  assert.ok(sync.pending());
  fail = false;
  assert.ok(await sync.retry());
  assert.deepEqual([seen.progress.xp, seen.status], [10, "idle"]);
  assert.ok(!sync.pending());
});
