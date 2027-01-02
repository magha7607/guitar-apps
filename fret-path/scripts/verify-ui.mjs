// End-to-end check against a local server with a throwaway database.
// Usage: npm run build && npm start, then in another shell: npm run verify:ui
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { load } from "../tests/load.mjs";

const { LESSONS, SKILL_LESSONS, lessonById, expectedFindAll } = load("src/lib/curriculum.ts");
const { findFretAnswers } = load("src/lib/session.ts");
const { midiAt, pcOf } = load("src/lib/theory.ts");

const base = process.env.BASE_URL ?? "http://127.0.0.1:43123";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname)) throw new Error("verify-ui only runs against a local server");
const out = process.env.SHOTS ?? "/tmp/fret-path-shots";
await mkdir(out, { recursive: true });
const executablePath = [process.env.CHROME_PATH, "/usr/bin/google-chrome", "/usr/local/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

const api = async (body) =>
  (await fetch(`${base}/api/progress`, body && { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const today = new Date().toISOString().slice(0, 10);

async function run(name, options) {
  const context = await browser.newContext({ ...options, timezoneId: "UTC", serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (n, exact = false) => page.getByRole("button", { name: n, exact });
  const tab = (n) => page.getByRole("navigation").getByRole("button", { name: n }).click();
  const shot = async (n) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `${name}/${n} overflows by ${overflow}px`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${name}-${n}.png` });
  };
  const cell = (p) => page.locator(`[data-cell="${p.string}:${p.fret}"]`);
  const next = () => button("Continue", true).click();
  const answer = async (ex, right = true) => {
    if (ex.kind === "practice") return next();
    if (ex.choices) await page.locator(`[data-choice="${right ? ex.answer : ex.choices.find((c) => c !== ex.answer)}"]`).click();
    else if (ex.kind === "find-fret") {
      const good = findFretAnswers(ex);
      let fret = ex.fretMin;
      while (good.some((g) => g.fret === fret)) fret++;
      await cell(right ? good[0] : { string: ex.string, fret }).click();
    } else {
      const good = expectedFindAll(ex);
      if (right) for (const p of good) await cell(p).click();
      else {
        let fret = ex.fretMin;
        while (good.some((g) => g.string === ex.strings[0] && g.fret === fret)) fret++;
        await cell({ string: ex.strings[0], fret }).click();
      }
      await button(/^Check/).click();
    }
    await page.locator(`.footer.${right ? "good" : "bad"}`).waitFor();
    await next();
  };
  const finish = async (id) => {
    for (const ex of lessonById(id).exercises) await answer(ex);
    await page.getByRole("heading", { name: "Lesson complete" }).waitFor();
    await page.getByText("Progress saved.").waitFor();
  };
  // Answers a generated session by reading the screen.
  const playGenerated = async () => {
    for (let i = 0; i < 40; i++) {
      if (await page.getByRole("heading", { name: "Practice complete" }).count()) return;
      const choices = page.locator("[data-choice]");
      if (await choices.count()) await choices.first().click();
      else {
        const prompt = await page.locator("h1.prompt").innerText();
        const pc = pcOf(/ind (\S+?)[ /]/.exec(prompt)[1]);
        const keys = await page.locator("[data-cell]").evaluateAll((els) => els.map((e) => e.dataset.cell));
        const [string, fret] = keys.map((k) => k.split(":").map(Number)).find(([s, f]) => midiAt(s, f) % 12 === pc);
        await cell({ string, fret }).click();
      }
      await next();
    }
    throw new Error("generated session never ended");
  };

  // Load failure and signed-out states.
  await page.route("**/api/progress", (r) => r.fulfill({ status: 503, body: "{}" }));
  await page.goto(base);
  await page.getByText("Progress could not be loaded").waitFor();
  await shot("load-error");
  await page.unroute("**/api/progress");
  await page.route("**/api/progress", (r) => r.fulfill({ status: 401, body: "{}" }));
  await button("Try again").click();
  await page.getByText("Sign in to continue").waitFor();
  await page.unroute("**/api/progress");

  // A lapsed streak reads as zero.
  await page.route("**/api/progress", async (r) => {
    const data = await api();
    await r.fulfill({ json: { ...data, streak: 9, lastGoalDate: "2020-01-01", dailyDate: "2020-01-01", dailyXp: 300, noteStats: {} } });
  });
  await page.reload();
  await page.getByRole("img", { name: "0-day streak" }).waitFor();
  await page.getByText("Your 9-day streak ended").waitFor();
  await tab("Practice");
  assert.ok(await button("Start review").isDisabled());
  await page.unroute("**/api/progress");

  await page.reload();
  await page.locator(".today-card").waitFor();
  await shot("path");
  const openLesson = async (title) => {
    const { id } = LESSONS.find((l) => l.title === title);
    const folded = page.locator("details.folded", { has: page.locator(`[data-lesson="${id}"]`) });
    if (await folded.count()) await folded.locator("summary").click();
    await page.locator(`[data-lesson="${id}"]`).click();
    await page.locator("h1.prompt").waitFor();
  };

  // Out of hearts, then retry.
  const first = lessonById("low-e-1").exercises;
  await openLesson("Open to the fifth fret");
  for (let i = 0; i < 5; i++) await answer(first[i], false);
  await page.getByRole("heading", { name: "Out of hearts" }).waitFor();
  await shot("failed");
  await button("Try again").click();
  await page.getByRole("img", { name: "5 hearts left" }).waitFor();

  // A failed save is reported and recovers.
  await page.route("**/api/progress", (r) => (r.request().method() === "PUT" ? r.abort() : r.continue()));
  await page.keyboard.press(String(first[0].choices.indexOf(first[0].answer) + 1));
  await button("Retry save").waitFor();
  await page.unroute("**/api/progress");
  await button("Retry save").click();
  await button("Retry save").waitFor({ state: "detached" });
  await button("Close lesson").click();
  await button("Keep going").click();
  await next();
  await answer(first[1], false);
  for (const ex of first.slice(2)) await answer(ex);
  await page.getByText("Second try").waitFor();
  await answer(first[1]);
  await page.getByText("Progress saved.").waitFor();
  await shot("complete");
  await button("Back to the path").click();

  const saved = await api();
  assert.ok(saved.completedLessons.includes("low-e-1") && saved.xp >= 100);
  await page.reload();
  assert.equal(await page.locator(".pill.blue").innerText(), `${saved.xp} XP`);

  // Keyboard play on the fretboard.
  await api({ dailyDate: today, completedLessons: ["low-e-2"] });
  await page.reload();
  await openLesson("Find the frets");
  const find = lessonById("low-e-3").exercises;
  await page.locator('[data-cell][tabindex="0"]').focus();
  for (let i = 0; i < findFretAnswers(find[0])[0].fret; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.locator(".footer.good").waitFor();
  await page.keyboard.press("Enter");
  await answer(find[1]);
  await answer(find[2], false);
  for (const ex of find.slice(3)) await answer(ex);
  await answer(find[2]);
  await page.getByText("Progress saved.").waitFor();
  await button("Back to the path").click();

  // Practice flows.
  const prior = (await api()).noteStats["5:11"] ?? { correct: 0, wrong: 0 };
  await api({ dailyDate: today, noteStats: { "5:11": { correct: prior.correct, wrong: prior.wrong + 20, interval: 0, due: today } } });
  await page.reload();
  await tab("Practice");
  await page.locator(".chips").getByText("High E string, fret 11").waitFor();
  await shot("practice");
  await button("Start review").click();
  await playGenerated();
  await page.getByText("Progress saved.").waitFor();
  assert.ok((await api()).badges.includes("reviewer"));
  await button("Back to practice").click();
  await button("Start drill").click();
  await playGenerated();
  await button("Back to practice").click();
  await button("Start ear training").click();
  await playGenerated();
  await button("Back to practice").click();
  await button("Start click").click();
  await button("Faster").click();
  await page.getByText("84").first().waitFor();
  await button("Stop click").click();

  // Skills track.
  await tab("Path");
  await button(/^Skills/).click();
  await shot("skills");
  for (const lesson of name === "mobile" ? SKILL_LESSONS : SKILL_LESSONS.slice(0, 2)) {
    await page.locator(".skill-unit").getByRole("button", { name: new RegExp(`^${lesson.title}`) }).click();
    await page.locator("h1.prompt").waitFor();
    if (lesson.id === "skill-int-1") await shot("skill-card");
    await finish(lesson.id);
    await button("Back to the path").click();
  }

  // Sound setting persists and changes listening questions.
  await tab("You");
  await shot("you");
  await page.getByRole("switch").click();
  await page.waitForFunction(async () => (await (await fetch("/api/progress")).json()).soundOn === false);
  await page.reload();
  await tab("Practice");
  assert.ok(await button("Start ear training").isDisabled());
  await tab("Path");
  await openLesson("Open to the fifth fret");
  for (const ex of first.slice(0, 3)) await answer(ex);
  await button("Turn sound on").click();
  await button(/Play again/).waitFor();
  await button("Close lesson").click();
  await button("Leave lesson").click();

  // Riff lessons, including a chord lesson.
  await api({ dailyDate: today, soundOn: true, completedLessons: LESSONS.slice(0, LESSONS.findIndex((l) => l.id === "paradise-city-learn")).map((l) => l.id) });
  await page.reload();
  await openLesson("Paradise City");
  await button("Play slowly").click();
  await page.locator(".steps li.on").waitFor();
  await shot("riff");
  await finish("paradise-city-learn");
  await button("Back to the path").click();

  assert.deepEqual(errors, []);
  await context.close();
  console.log(`${name}: ok`);
}

try {
  await run("mobile", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
  await run("desktop", { viewport: { width: 1280, height: 800 }, colorScheme: "light" });
} finally {
  await browser.close();
}
