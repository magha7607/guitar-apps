import assert from "node:assert/strict";
import { after, test } from "node:test";
import { load, root } from "./load.mjs";

// Always an in-memory database, whatever the shell has set.
delete process.env.DATABASE_URL;
delete process.env.CURSOR_APP_ID;
process.env.NODE_ENV = "production";
process.chdir(root);

const { sql } = load("src/lib/db.ts");
const { loadProgress, saveProgress } = load("src/lib/store.ts");
const owner = (sub, stage = "production") => ({ sub, stage, name: "Test", simulated: true });

after(() => globalThis.dbLocal?.then((db) => db.close()));

test("rows written by the previous version load and survive a save", async () => {
  const stats = { "1:4": { correct: 3, wrong: 1, interval: 2, due: "2027-01-03" } };
  await sql(
    `insert into learner_progress (user_sub, stage, xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
      completed_lessons, unlocked_units, badges, note_stats, sound_on, updated_at)
     values ('old','production',900,6,'2027-01-01',150,'2027-01-01',40,$1::jsonb,'["low-e","a-string"]','["first-lesson","low-e","streak-3"]',$2::jsonb,false,'2027-01-01 10:00:00.123456+00')`,
    [JSON.stringify(["low-e-1", "low-e-2", "low-e-3", "review-session"]), JSON.stringify(stats)],
  );
  const before = await loadProgress(owner("old"));
  assert.equal(before.xp, 900);
  assert.ok(before.completedLessons.includes("review-session"));
  assert.deepEqual(before.unlockedUnits, ["low-e", "a-string"]);
  await saveProgress(owner("old"), { ...before, xp: 950, dailyXp: 50, completedLessons: [...before.completedLessons, "skill-int-1"] }, "2027-01-02");
  const now = await loadProgress(owner("old"));
  assert.deepEqual([now.xp, now.streak, now.dailyXp, now.soundOn], [950, 7, 50, false]);
  assert.deepEqual(now.noteStats, stats);
  assert.equal(now.completedLessons.length, 5);
  assert.ok(now.badges.includes("streak-7"));
});

test("concurrent saves all land", async () => {
  const ids = ["low-e-1", "low-e-2", "low-e-3", "a-1"];
  await Promise.all(ids.map((id, i) => saveProgress(owner("race"), { xp: (i + 1) * 10, completedLessons: [id] }, "2027-01-01")));
  const now = await loadProgress(owner("race"));
  assert.deepEqual([...now.completedLessons].sort(), [...ids].sort());
  assert.equal(now.xp, 40);
});

test("users and stages are isolated", async () => {
  await saveProgress(owner("one"), { xp: 50 }, "2027-01-01");
  assert.equal((await loadProgress(owner("two"))).xp, 0);
  assert.equal((await loadProgress(owner("one", "preview"))).xp, 0);
});
