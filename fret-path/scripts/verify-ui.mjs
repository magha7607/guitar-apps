import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";

const base = "http://127.0.0.1:43123";
const out = "/tmp/fret-path-shots";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

const answers = ["G", "F", "G", "G", "F", "E", "A", "E", "E", "E", "E", "A"];

await page.goto(base, { waitUntil: "networkidle" });
await page.getByText("Low E string").waitFor();
await page.screenshot({ path: `${out}/path.png`, fullPage: true });

await page.getByRole("button", { name: "Open to the fifth fret" }).click();
await page.getByText("Name the highlighted note").waitFor();
await page.screenshot({ path: `${out}/lesson.png` });

for (const answer of answers) {
  await page.getByRole("button", { name: answer, exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
}
await page.getByText("Lesson complete").waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/complete.png` });
await page.getByRole("button", { name: "Back to the path" }).click();

const before = await page.locator(".pill.blue").innerText();
await page.reload({ waitUntil: "networkidle" });
await page.getByText("Low E string").waitFor();
const after = await page.locator(".pill.blue").innerText();
if (!after.includes("XP") || after === "0 XP") throw new Error(`XP did not persist: ${before} -> ${after}`);
const saved = await page.evaluate(async () => (await fetch("/api/progress")).json());
if (!saved.completedLessons.includes("low-e-1")) throw new Error("completed lesson missing after reload");
if (saved.xp < 100) throw new Error(`expected saved xp, got ${saved.xp}`);

await page.screenshot({ path: `${out}/reloaded.png` });

const unlock = [
  "low-e-1", "low-e-2", "low-e-3",
  "a-1", "a-2",
  "acc-1", "acc-2", "acc-3",
  "oct-1", "oct-2",
  "d-1", "d-2",
  "g-1", "g-2",
  "b-1", "b-2",
  "he-1", "he-2",
  "mix-1", "mix-2",
  "chr-1", "pick-1", "pent-1", "pent-2", "pow-1",
  "sweet-child-learn", "jungle-learn", "paradise-city-learn", "knockin-learn", "patience-learn",
];
const put = await page.evaluate(async (completedLessons) => {
  const current = await (await fetch("/api/progress")).json();
  const response = await fetch("/api/progress", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...current, completedLessons, dailyDate: current.dailyDate || new Date().toISOString().slice(0, 10) }),
  });
  return response.json();
}, unlock);
if (!put.unlockedUnits.includes("sweet-child") || !put.unlockedUnits.includes("even-flow")) {
  throw new Error(`riff units stayed locked: ${put.unlockedUnits.join(",")}`);
}

await page.reload({ waitUntil: "networkidle" });
await page.getByRole("button", { name: "Sweet Child O' Mine" }).click();
await page.locator("h1.prompt", { hasText: "Sweet Child O' Mine" }).waitFor();
await page.screenshot({ path: `${out}/sweet-child.png` });
await page.getByRole("button", { name: "Play slowly" }).click();
await page.getByRole("button", { name: "Continue" }).click();
await page.getByText("which note comes next").waitFor();
await page.screenshot({ path: `${out}/sweet-child-quiz.png` });
await page.getByRole("button", { name: "C#", exact: true }).click();
await page.getByText("Nice.").waitFor();
await page.getByRole("button", { name: "Close lesson" }).click();

await page.getByRole("button", { name: "Even Flow" }).click();
await page.locator("h1.prompt", { hasText: "Even Flow" }).waitFor();
await page.screenshot({ path: `${out}/even-flow.png` });

console.log(JSON.stringify({ before, after, xp: saved.xp, unlocked: put.unlockedUnits.slice(-3) }));
await browser.close();
