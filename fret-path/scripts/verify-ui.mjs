// End-to-end check against a local server with a fresh, disposable database.
// Usage: npm test && npm run build && npm start   then   npm run test:e2e
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const require = createRequire(import.meta.url);
const curriculum = require("../.test-build/src/lib/curriculum.js");
const { intermediateLesson } = require("../.test-build/src/lib/intermediate.js");
const { LESSONS } = curriculum;
const lessonById = (id) => intermediateLesson(id) ?? curriculum.lessonById(id);
const { expectedFindAll, expectedFindFret } = require("../.test-build/src/lib/exercises.js");
const { midiAt, pitchClassOf, pitchClass } = require("../.test-build/src/lib/theory.js");

const base = process.env.BASE_URL || "http://127.0.0.1:43123";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) throw new Error("verify-ui only runs against a local server");
const out = process.env.SHOTS_DIR || "/tmp/fret-path-shots";
await mkdir(out, { recursive: true });

const api = async () => (await fetch(`${base}/api/progress`)).json();
const put = async (body) => {
  const res = await fetch(`${base}/api/progress`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal(res.status, 200);
  return res.json();
};
const today = new Date().toISOString().slice(0, 10);
assert.equal((await api()).xp, 0, "start from a fresh local database (restart `npm start`)");

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});
const errors = [];
async function open(opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    colorScheme: "dark", timezoneId: "UTC", serviceWorkers: "block", ...opts,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  return page;
}
const btn = (page, name, exact = false) => page.getByRole("button", { name, exact });
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png` });
const settle = async (page) => { await page.locator(".prompt").waitFor(); await page.waitForTimeout(260); };
const cell = (page, s) => page.locator(`.lesson [data-cell="${s.string}:${s.fret}"]`);
const choice = (page, text) => page.locator(".choice").filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) });

async function noOverflow(page, where) {
  const over = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [...document.querySelectorAll("button, select, input, h1, h2, p, .card, svg.neck")]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1); })
      .map((el) => el.outerHTML.slice(0, 80));
    return { scroll: document.documentElement.scrollWidth - w, bad };
  });
  assert.ok(over.scroll <= 0 && over.bad.length === 0, `${where} overflows: ${JSON.stringify(over)}`);
}
async function tapTargets(page, where) {
  const small = await page.evaluate(() => [...document.querySelectorAll("button, select, summary")]
    .filter((el) => !el.closest("[inert]"))
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ el, r }) => r.width > 0 && (r.height < 43.5 || r.width < 43.5 || el.scrollWidth > el.clientWidth + 1))
    .map(({ el, r }) => `${el.textContent || el.getAttribute("aria-label")} ${r.width}x${r.height}`));
  assert.deepEqual(small, [], `${where} has small tap targets`);
}
async function answer(page, e, right = true) {
  await settle(page);
  if (e.kind === "practice") return btn(page, /^(Continue|Finish)$/).click();
  if ("choices" in e) await choice(page, right ? e.answer : e.choices.find((c) => c !== e.answer)).click();
  else if (e.kind === "find-fret") {
    const good = expectedFindFret(e)[0];
    let fret = e.fretMin;
    while (e.pitchClasses.includes(pitchClass(midiAt(e.string, fret)))) fret++;
    await cell(page, right ? good : { string: e.string, fret }).click();
  } else {
    const good = expectedFindAll(e);
    for (const s of right ? good : [{ string: e.strings[0], fret: [e.fretMin, e.fretMin + 1].find((f) => pitchClass(midiAt(e.strings[0], f)) !== e.pitchClass) }]) await cell(page, s).click();
    await btn(page, /^Check/).click();
  }
  await page.locator(`.dock.${right ? "good" : "bad"}`).waitFor();
}
const next = (page) => btn(page, /^(Continue|See results)$/).click();
async function play(page, id, saved = "Progress saved.") {
  for (const e of lessonById(id).exercises) {
    await answer(page, e);
    if (e.kind !== "practice") await next(page);
  }
  await page.getByRole("heading", { name: "Lesson complete" }).waitFor();
  await page.getByText(saved).waitFor();
}
/** Answers whatever generated question is on screen. */
async function guess(page) {
  await settle(page);
  const choices = page.locator(".choice");
  if (await choices.count()) {
    const target = page.locator('.lesson [data-tone="target"]');
    if ((await target.count()) === 1) {
      const [s, f] = (await target.getAttribute("data-cell")).split(":").map(Number);
      const texts = await choices.allInnerTexts();
      const i = texts.findIndex((t) => pitchClassOf(t) === pitchClass(midiAt(s, f)));
      await choices.nth(Math.max(0, i)).click();
    } else await choices.first().click();
  } else {
    const prompt = await page.locator(".prompt").innerText();
    const m = /^Find (\S+) on/.exec(prompt);
    const cells = await page.locator(".cell").evaluateAll((els) => els.map((el) => el.getAttribute("data-cell")));
    const hit = m && cells.find((c) => { const [s, f] = c.split(":").map(Number); return pitchClass(midiAt(s, f)) === pitchClassOf(m[1]); });
    await page.locator(`.lesson [data-cell="${hit || cells[0]}"]`).click();
    if (await btn(page, /^Check/).count()) await btn(page, /^Check/).click();
  }
  await next(page);
}
async function finishAny(page) {
  for (let i = 0; i < 30 && (await page.locator(".prompt").count()); i++) await guess(page);
  await page.locator("#result-title").waitFor();
}
const tab = (page, name) => page.getByRole("navigation").getByRole("button", { name }).click();
const lessonBtn = (page, title) => page.getByRole("button", { name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, `) });

// ---------- empty state and first lesson ----------
let page = await open();
await page.goto(base);
await page.getByRole("heading", { name: "Daily goal" }).waitFor();
await noOverflow(page, "home"); await tapTargets(page, "home");
await shot(page, "home-empty");
assert.ok(await lessonBtn(page, "Up to the octave").isDisabled());

await tab(page, "Practice");
await page.getByText("Nothing due right now").waitFor();
await noOverflow(page, "practice"); await tapTargets(page, "practice");
await tab(page, "You");
await page.getByText("your strengths and weak spots").waitFor();
await noOverflow(page, "you"); await tapTargets(page, "you");
await tab(page, "Path");

await btn(page, "Start lesson").click();
const first = lessonById("low-e-1").exercises;
await settle(page);
assert.equal(await page.locator(".choice").count(), 4);
await answer(page, first[0], false);
assert.match(await page.locator(".verdict").innerText(), /4 hearts left/);
await shot(page, "feedback-bad");
await btn(page, "Close lesson").click();
await btn(page, "Keep going").click();
await next(page);
for (const e of first.slice(1)) { await answer(page, e); await next(page); }
await page.getByText("Second try").waitFor();
await answer(page, first[0]);
await next(page);
await page.getByRole("heading", { name: "Lesson complete" }).waitFor();
await page.getByText("Progress saved.").waitFor();
await page.getByText("New badge: First lesson").waitFor();
await noOverflow(page, "result"); await tapTargets(page, "result");
await shot(page, "complete");

// Share falls back to copying.
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
await btn(page, "Share this win").click();
await page.getByText("Copied to your clipboard").waitFor();
const copied = await page.evaluate(() => navigator.clipboard.readText());
assert.ok(copied.endsWith(" https://fret-path-14fd.apps.grok.bot/"), copied);
assert.ok(!copied.includes("Dev Viewer"));

// Next lesson, then run out of hearts.
await btn(page, /^Next:/).click();
const second = lessonById("low-e-2").exercises;
for (let i = 0; i < 5; i++) { await answer(page, second[i], false); await next(page); }
await page.getByRole("heading", { name: "Out of hearts" }).waitFor();
await shot(page, "failed");
await btn(page, "Try again").click();
await page.getByText("1 of 12").waitFor();
await btn(page, "Close lesson").click();

await page.reload();
await page.getByText("1 day").first().waitFor();
let saved = await api();
assert.deepEqual(saved.completedLessons, ["low-e-1"]);
assert.equal(saved.xp, 11 * 10 + 26);
assert.equal(saved.streak, 1);

await lessonBtn(page, "Up to the octave").click();
await play(page, "low-e-2");
await btn(page, /^Next:/).click();
const third = lessonById("low-e-3").exercises;
await answer(page, third[0], false);
await page.locator('.lesson [data-tone="missed"]').first().waitFor();
await next(page);
await answer(page, third[1]); await next(page);
assert.ok(await btn(page, "Select notes to check").isDisabled());
await answer(page, third[2], false);
await shot(page, "find-all");
await btn(page, "Close lesson").click();
await btn(page, "Leave lesson").click();

// ---------- practice ----------
await tab(page, "Practice");
await btn(page, "Start review").click();
await finishAny(page);
await page.getByText("Progress saved.").waitFor();
await btn(page, "Back to practice").click();
assert.ok((await api()).badges.includes("reviewer"));

await btn(page, /^Intervals by ear/).click();
await btn(page, "Play again").waitFor();
await guess(page);
await btn(page, "Close lesson").click();
await btn(page, "Leave lesson").click();
await btn(page, /^Chord tones/).click();
await finishAny(page);
await btn(page, "Back to practice").click();

for (const s of ["Low E", "A", "D", "G", "B", "High E"]) await btn(page, `${s} string`, true).click();
assert.ok(await btn(page, "Pick at least one string").isDisabled());
await btn(page, "G string", true).click();
await btn(page, "Start fretboard drill").click();
assert.match(await page.locator(".prompt").innerText(), /G string/);
await btn(page, "Close lesson").click();

await page.getByLabel("Exercise", { exact: true }).selectOption("legato");
await btn(page, "Faster").click();
await btn(page, "Start", true).click();
await page.locator(".beats .on").waitFor();
await btn(page, "Stop", true).click();
await btn(page, /I played this cleanly at 74 BPM/).click();
await page.getByText("New best: 74 BPM").waitFor();
await btn(page, /I played this cleanly/).click();
await page.getByText("already 74 BPM").waitFor();
await page.getByLabel("Key", { exact: true }).selectOption({ label: "C" });
await page.getByLabel("Scale", { exact: true }).selectOption("dorian");
await page.getByText("C · D · Eb · F · G · A · Bb").waitFor();
await btn(page, "Higher position").click();
await page.getByLabel("Show note names").check();
await page.locator("#explore-h").scrollIntoViewIfNeeded();
await shot(page, "explorer");

// ---------- settings ----------
await tab(page, "You");
await page.getByText("74 / 120 BPM").waitFor();
await btn(page, "80", true).click();
await page.getByRole("switch", { name: "Sound" }).click();
await page.waitForTimeout(500);
await page.reload();
await tab(page, "You");
assert.equal(await page.getByRole("switch", { name: "Sound" }).getAttribute("aria-checked"), "false");
saved = await api();
assert.equal(saved.dailyGoal, 80);
assert.equal(saved.soundOn, false);

// ---------- intermediate track with sound off ----------
await tab(page, "Path");
await btn(page, /^Intermediate/).click();
await lessonBtn(page, "Hear the core intervals").click();
await page.getByRole("heading", { name: "This lesson needs sound" }).waitFor();
await btn(page, "Turn sound on").click();
await btn(page, "Play again").waitFor();
await btn(page, "Close lesson").click();
await lessonBtn(page, "3rds, 4ths and 5ths").click();
await page.locator(".prompt").waitFor();
await noOverflow(page, "practice card"); await tapTargets(page, "practice card");
await shot(page, "intermediate-card");
await play(page, "adv-int-1");
await btn(page, "Back to the path").click();
for (const [title, id] of [["Move a progression", "adv-key-2"], ["Solo with limits", "adv-solo-2"]]) {
  await lessonBtn(page, title).click();
  await settle(page);
  await noOverflow(page, id); await tapTargets(page, id);
  await play(page, id);
  await btn(page, "Back to the path").click();
}
await lessonBtn(page, "Dorian").click();
await play(page, "adv-mode-1");
await btn(page, "Back to the path").click();
await page.reload();
await page.getByRole("heading", { name: "Intervals on the neck" }).waitFor();

// ---------- placement ----------
await btn(page, /^Foundations/).click();
await btn(page, "Take placement check").click();
await page.locator(".prompt").waitFor();
await finishAny(page);
await page.getByRole("heading", { name: "Placement passed" }).waitFor();
await page.getByText("Progress saved.").waitFor();
await btn(page, "Back to the path").click();
assert.equal((await api()).extras.placed, true);

// ---------- riffs, including a chord riff ----------
await lessonBtn(page, "Sweet Child O' Mine").click();
await btn(page, "Play slowly").click();
await page.locator(".chips li.on").waitFor();
await noOverflow(page, "riff");
await shot(page, "riff");
await play(page, "sweet-child-learn");
await btn(page, "Back to the path").click();
await lessonBtn(page, "Paradise City").click();
await play(page, "paradise-city-learn");
await btn(page, "Back to the path").click();

// ---------- save failure and retry ----------
await tab(page, "You");
await page.route("**/api/progress", (r) => (r.request().method() === "PUT" ? r.abort() : r.continue()));
await btn(page, "120", true).click();
await page.getByText("hasn't saved yet").waitFor();
await page.unroute("**/api/progress");
await btn(page, "Retry").click();
await page.getByText("hasn't saved yet").waitFor({ state: "hidden" });
assert.equal((await api()).dailyGoal, 120);
await page.context().close();

// ---------- load errors ----------
page = await open();
await page.route("**/api/progress", (r) => r.fulfill({ status: 500, body: "{}" }));
await page.goto(base);
await page.getByText("We couldn't load your progress").waitFor();
await page.unroute("**/api/progress");
await btn(page, "Try again").click();
await page.getByRole("heading", { name: "Daily goal" }).waitFor();
await page.route("**/api/progress", (r) => r.fulfill({ status: 401, body: "{}" }));
await page.reload();
await page.getByText("You're signed out").waitFor();
await btn(page, "Practice as a guest").click();
await page.getByText("Guest mode.").waitFor();
await btn(page, "Start lesson").click();
await play(page, "low-e-1", "Guest mode: this progress");
await page.getByText("New badge: First lesson").waitFor();
await page.context().close();

// ---------- lapsed streak and native share ----------
page = await open();
const real = await api();
await page.addInitScript(() => {
  navigator.canShare = () => true;
  navigator.share = async (d) => { window.__shared = d; };
});
await page.route("**/api/progress", (r) => r.fulfill({ json: { ...real, streak: 5, lastGoalDate: "2020-01-01", dailyDate: "2020-01-01", dailyXp: 300 } }));
await page.goto(base);
await page.getByText("Your last streak ended").waitFor();
await page.getByText("0 / 120 XP").waitFor();
await tab(page, "You");
await btn(page, "Share Fret Path").click();
assert.equal((await page.evaluate(() => window.__shared)).url, "https://fret-path-14fd.apps.grok.bot/");
await page.context().close();

// ---------- desktop, light mode, keyboard ----------
page = await open({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, colorScheme: "light" });
await page.goto(base);
await lessonBtn(page, "Find the frets").click();
await settle(page);
await page.locator('.cell[tabindex="0"]').focus();
const target = expectedFindFret(third[0])[0];
for (let i = 0; i < target.fret; i++) await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.locator(".dock.good").waitFor();
await page.keyboard.press("Enter");
await page.getByText("2 of 12").waitFor();
await shot(page, "desktop-lesson");
await page.keyboard.press("Escape");
await btn(page, "Leave lesson").click();
await lessonBtn(page, "Open to the fifth fret").click();
await settle(page);
await page.keyboard.press(String(first[0].choices.indexOf(first[0].answer) + 1));
await page.locator(".dock.good").waitFor();
await page.waitForTimeout(400);

// ---------- everything done ----------
await put({ dailyDate: today, completedLessons: LESSONS.map((l) => l.id) });
await page.reload();
await page.getByRole("heading", { name: "Path complete" }).waitFor();
await shot(page, "desktop-done");
assert.equal(await page.locator(".node-row:visible").count(), 0);
const toggle = page.locator(".unit-head button").first();
await toggle.click();
assert.equal(await toggle.getAttribute("aria-expanded"), "true");
assert.ok(await page.locator(".node-row:visible").count() > 0);
await toggle.click();
assert.equal(await page.locator(".node-row:visible").count(), 0);

// ---------- API validation ----------
for (const body of ["nope", "[]", JSON.stringify({ dailyDate: "2027-02-31" })]) {
  assert.equal((await fetch(`${base}/api/progress`, { method: "PUT", body })).status, 400);
}
assert.equal((await fetch(`${base}/api/me`)).status, 200);

await browser.close();
assert.deepEqual(errors, []);
console.log("e2e checks passed");
