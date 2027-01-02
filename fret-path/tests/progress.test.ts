import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { mergeProgress } from "../src/lib/merge";
import {
  XP_PER_ANSWER, completionBonus, levelForXp, activeStreak, addDays, addXp, dailyXpFor, emptyProgress, isStamp, masteryOf, reviewNote, rollDay, streakState, stringMastery, weakNotes, weekStrip, type Progress,
} from "../src/lib/progress";
import { share, sharePayload, SITE_URL } from "../src/lib/share";
import { loadProgress, saveProgress, type Query } from "../src/lib/store";
import { createSync } from "../src/lib/sync";

const D = "2027-01-10";
const merge = (p: Progress, body: Record<string, unknown>, day = D) => mergeProgress(p, body, day);

test("dates", () => {
  assert.ok(isStamp("2028-02-29"));
  for (const bad of ["2027-02-30", "2027-13-01", "tomorrow", 5, null]) assert.ok(!isStamp(bad));
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(addDays("2027-03-14", 1), "2027-03-15");
});

test("streaks grow, lapse and restart", () => {
  let p = merge(emptyProgress(), { xp: 40, dailyXp: 40 }, "2027-01-08");
  p = merge(p, { xp: 80, dailyXp: 40 }, "2027-01-09");
  p = merge(p, { xp: 90, dailyXp: 50 }, "2027-01-09");
  assert.equal(p.streak, 2);
  assert.equal(streakState(p, "2027-01-09"), "safe");
  assert.equal(streakState(p, D), "at-risk");
  assert.equal(activeStreak(p, D), 2);
  assert.equal(activeStreak(p, "2027-01-11"), 0);
  assert.equal(streakState(p, "2027-01-11"), "lapsed");
  assert.equal(streakState(emptyProgress(), D), "none");
  const again = merge(p, { xp: 200, dailyXp: 40 }, "2027-01-12");
  assert.equal(again.streak, 1);
  assert.equal(again.extras.bestStreak, 2);
});

test("yesterday's XP does not carry into today", () => {
  const p = { ...emptyProgress(), xp: 100, dailyXp: 100, dailyDate: "2027-01-09" };
  assert.equal(dailyXpFor(p, D), 0);
  const rolled = rollDay(p, D);
  assert.equal(rolled.dailyXp, 0);
  const saved = merge(p, rolled);
  assert.equal(saved.dailyXp, 0);
  assert.equal(saved.streak, 0);
  assert.equal(addXp(p, 10, D).dailyXp, 10);
  assert.equal(addXp(p, 10, "2027-01-08").dailyXp, 110);
  assert.equal(addXp(p, 10, "2027-01-08").dailyDate, "2027-01-09");
});

test("client and server agree on XP and streak", () => {
  const start = merge(emptyProgress(), { xp: 40, dailyXp: 40 }, "2027-01-09");
  const local = addXp(start, 40, D);
  const saved = merge(start, local);
  assert.equal(saved.streak, local.streak);
  assert.equal(saved.dailyXp, local.dailyXp);
  assert.deepEqual(saved.extras.history, local.extras.history);
});

test("an earlier date does not rewind the day or the streak", () => {
  const p = merge(emptyProgress(), { xp: 100, dailyXp: 60 });
  const old = merge(p, { xp: 110, dailyXp: 50 }, "2027-01-09");
  assert.equal(old.dailyDate, D);
  assert.equal(old.lastGoalDate, D);
  assert.equal(old.dailyXp, 60);
  assert.equal(old.xp, 110);
  const fixed = merge({ ...p, dailyDate: "2030-01-01", lastGoalDate: "2030-01-01", streak: 4 }, { dailyXp: 40 });
  assert.equal(fixed.lastGoalDate, D);
  assert.equal(fixed.streak, 4);
});

test("merging never drops earned progress and ignores junk", () => {
  const p = merge(emptyProgress(), {
    xp: 500, dailyXp: 50, completedLessons: ["low-e-1", "review-session"],
    noteStats: { "0:3": { correct: 5, wrong: 1, interval: 2, due: D } },
    extras: { placed: true, tempos: { legato: 100 } },
  });
  const q = merge(p, {
    xp: 10, completedLessons: "nope", dailyGoal: 7, soundOn: "x",
    noteStats: { "0:3": { correct: 1, wrong: 0 }, "9:9": { correct: 1 } },
    extras: { placed: false, tempos: { legato: 80, hack: 100 }, bestStreak: 999, history: { "2020-01-01": 50 } },
  });
  assert.equal(q.xp, 500);
  assert.deepEqual(q.completedLessons, ["low-e-1", "review-session"]);
  assert.equal(q.dailyGoal, 40);
  assert.equal(q.soundOn, true);
  assert.deepEqual(Object.keys(q.noteStats), ["0:3"]);
  assert.equal(q.noteStats["0:3"].correct, 5);
  assert.equal(q.extras.placed, true);
  assert.deepEqual(q.extras.tempos, { legato: 100 });
  assert.equal(q.extras.bestStreak, 1);
  assert.deepEqual(q.extras.history, { [D]: 50 });
  for (const b of ["first-lesson", "level-5", "reviewer", "tempo"]) assert.ok(q.badges.includes(b));
  assert.ok(q.unlockedUnits.includes("better-man"));
});

test("lowering the daily goal below today's XP counts the day", () => {
  const p = merge(emptyProgress(), { xp: 30, dailyXp: 30 });
  assert.equal(p.streak, 0);
  const q = merge(p, { dailyXp: 30, dailyGoal: 20 });
  assert.equal(q.dailyGoal, 20);
  assert.equal(q.streak, 1);
});

test("history is capped", () => {
  let p = emptyProgress();
  for (let i = 0; i < 70; i++) p = merge(p, { dailyXp: 10 }, addDays(D, i));
  assert.equal(Object.keys(p.extras.history).length, 60);
});

test("spaced repetition", () => {
  let s = reviewNote(undefined, false, D);
  assert.equal(masteryOf(s), "weak");
  assert.deepEqual(weakNotes({ "0:1": s, "9:1": s }, D), ["0:1"]);
  s = reviewNote(s, true, D);
  s = reviewNote(s, true, D);
  assert.equal(s.interval, 1);
  assert.equal(s.correct, 2);
  s = reviewNote(s, true, addDays(D, 1));
  assert.equal(s.interval, 2);
  s = reviewNote(s, true, addDays(D, 3));
  assert.equal(masteryOf(s), "strong");
  assert.equal(masteryOf(undefined), "new");
  const m = stringMastery({ "0:1": s });
  assert.equal(m[0].accuracy, 80);
  assert.equal(m[1].accuracy, null);
});

test("week strip includes streak days from before history existed", () => {
  const p = { ...emptyProgress(), streak: 3, lastGoalDate: "2027-01-09", dailyDate: "2027-01-09", dailyXp: 50 };
  assert.deepEqual(weekStrip(p, D).map((d) => d.met), [false, false, false, true, true, true, false]);
});

test("migration keeps existing rows and old-style writes still work", async () => {
  const db = new PGlite();
  const sql: Query = async <T,>(text: string, params: unknown[] = []) => (await db.query<T>(text, params)).rows;
  const files = readdirSync("migrations").sort();
  const apply = (f: string) => db.exec(readFileSync(`migrations/${f}`, "utf8"));
  await apply(files[0]);
  const legacy = `insert into learner_progress (user_sub, stage, xp, streak, last_goal_date, daily_xp, daily_date, completed_lessons, badges, note_stats, sound_on)
    values ($1,'production',$2,6,'2027-01-09',80,'2027-01-09','["low-e-1","review-session"]','["streak-3"]','{"1:3":{"correct":2,"wrong":1,"interval":2,"due":"2027-01-10"}}',false)
    on conflict (user_sub, stage) do update set xp = excluded.xp`;
  await sql(legacy, ["u1", 900]);
  for (const f of files.slice(1)) {
    assert.ok(!/\b(drop|rename|delete|truncate|update)\b/i.test(readFileSync(`migrations/${f}`, "utf8").replace(/--.*$/gm, "")));
    await apply(f);
    await apply(f); // idempotent
  }
  const viewer = { sub: "u1", stage: "production", name: "A", simulated: false };
  const before = await loadProgress(sql, viewer);
  assert.equal(before.xp, 900);
  assert.equal(before.streak, 6);
  assert.equal(before.soundOn, false);
  assert.equal(before.extras.bestStreak, 6);
  assert.deepEqual(before.completedLessons, ["low-e-1", "review-session"]);

  // An old client sends no extras.
  const { extras: _drop, ...oldBody } = { ...before, xp: 950, dailyXp: 50 };
  const after = await saveProgress(sql, viewer, oldBody, D);
  assert.equal(after.streak, 7);
  assert.ok(after.badges.includes("streak-7"));
  assert.deepEqual(after.noteStats, before.noteStats);

  await saveProgress(sql, viewer, { ...after, extras: { tempos: { strum: 90 } } }, D);
  await sql(legacy, ["u1", 960]);
  assert.equal((await loadProgress(sql, viewer)).extras.tempos.strum, 90);

  // Concurrent first saves for a new user both survive.
  const other = { ...viewer, sub: "u2" };
  await Promise.all([
    saveProgress(sql, other, { xp: 10, completedLessons: ["low-e-1"] }, D),
    saveProgress(sql, other, { xp: 20, completedLessons: ["adv-int-1"] }, D),
  ]);
  const both = await loadProgress(sql, other);
  assert.deepEqual([...both.completedLessons].sort(), ["adv-int-1", "low-e-1"]);
  assert.equal(both.xp, 20);
  // An older app version rewriting completed_lessons can't erase intermediate lessons.
  await sql(`update learner_progress set completed_lessons = '["low-e-1"]' where user_sub = 'u2'`);
  assert.deepEqual((await loadProgress(sql, other)).completedLessons, ["low-e-1", "adv-int-1"]);
  assert.equal((await loadProgress(sql, { ...viewer, stage: "preview" })).xp, 0);
  await db.close();
});

test("sync queue serializes saves and keeps failed ones", async () => {
  const sent: number[] = [];
  const applied: number[] = [];
  const status: string[] = [];
  let fail = false;
  const sync = createSync(
    async (p) => {
      sent.push(p.xp);
      await new Promise((r) => setTimeout(r, 5));
      if (fail) throw new Error("offline");
      return p;
    },
    (p) => applied.push(p.xp),
    (s) => status.push(s),
  );
  const at = (xp: number) => ({ ...emptyProgress(), xp });
  void sync.save(at(1));
  void sync.save(at(2));
  assert.equal(await sync.save(at(3)), true);
  assert.deepEqual(sent, [1, 3]);
  assert.deepEqual(applied, [3]);
  fail = true;
  assert.equal(await sync.save(at(4)), false);
  assert.equal(status.at(-1), "error");
  assert.ok(sync.hasPending());
  fail = false;
  assert.equal(await sync.retry(), true);
  assert.deepEqual(applied, [3, 4]);
  assert.ok(!sync.hasPending());
});

test("sharing uses the bare app link and falls back to copying", async () => {
  const payload = sharePayload({ lesson: "Box 3", accuracy: 90, streak: 4 });
  assert.equal(payload.url, `${SITE_URL}/`);
  assert.match(payload.text, /Box 3.*90%.*4-day/);
  assert.match(sharePayload({ streak: 2 }).text, /2-day/);
  assert.match(sharePayload({ level: 3 }).text, /level 3/);
  let copied = "";
  const clipboard = { writeText: async (t: string) => { copied = t; } };
  assert.equal(await share(payload, { share: async () => undefined, clipboard }), "shared");
  assert.equal(await share(payload, { share: async () => { throw { name: "AbortError" }; }, clipboard }), "cancelled");
  assert.equal(copied, "");
  assert.equal(await share(payload, { share: async () => { throw new Error("no"); }, clipboard }), "copied");
  assert.ok(copied.endsWith(payload.url));
  assert.equal(await share(payload, {}), "manual");
});

test("link preview image is a 1200x630 PNG", () => {
  const png = readFileSync("public/og.png");
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(png.length < 300_000);
});

test("XP and levels keep the original rates", () => {
  // 12 correct answers plus the completion bonus, as before this change.
  const total = 12 * XP_PER_ANSWER + completionBonus(12);
  assert.equal(total, 147);
  assert.equal(levelForXp(275), 3);
  assert.equal(levelForXp(275 + total), 5);
});
