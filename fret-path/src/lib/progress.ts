import { parseNoteKey } from "./theory";

export type NoteStat = {
  correct: number;
  wrong: number;
  interval: number;
  due: string;
};

export type Extras = {
  /** XP earned per day, most recent 60 days. */
  history: Record<string, number>;
  /** Fastest clean tempo per tempo-trainer exercise. */
  tempos: Record<string, number>;
  bestStreak: number;
  /** True once the placement check has been passed. */
  placed: boolean;
};

export type Progress = {
  xp: number;
  streak: number;
  lastGoalDate: string | null;
  dailyXp: number;
  dailyDate: string | null;
  dailyGoal: number;
  completedLessons: string[];
  unlockedUnits: string[];
  badges: string[];
  noteStats: Record<string, NoteStat>;
  soundOn: boolean;
  extras: Extras;
  name: string;
  simulated: boolean;
};

export const BADGES: { id: string; title: string; detail: string }[] = [
  { id: "first-lesson", title: "First lesson", detail: "Finish any lesson." },
  { id: "low-e", title: "Low E mapped", detail: "Finish the low E string unit." },
  { id: "naturals", title: "Two strings down", detail: "Finish the A string unit." },
  { id: "whole-neck", title: "Whole neck", detail: "Finish the mixed fretboard review." },
  { id: "first-riff", title: "First riff", detail: "Finish a Guns N' Roses or Pearl Jam lesson." },
  { id: "streak-3", title: "Three-day streak", detail: "Hit the daily goal three days in a row." },
  { id: "streak-7", title: "Week of practice", detail: "Hit the daily goal seven days in a row." },
  { id: "level-5", title: "Level 5", detail: "Reach level 5." },
  { id: "reviewer", title: "Weak-note review", detail: "Finish a practice review." },
  { id: "intervals", title: "Shape reader", detail: "Finish the intervals unit." },
  { id: "ear", title: "Good ears", detail: "Finish the ear training unit." },
  { id: "tempo", title: "On the clock", detail: "Log a clean tempo in the tempo trainer." },
];

export const DAILY_GOALS = [20, 40, 80, 120];
export const XP_PER_ANSWER = 10;
export const XP_PER_LEVEL = 100;

export function levelForXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

export function xpIntoLevel(xp: number): number {
  return xp % XP_PER_LEVEL;
}

export function completionBonus(correct: number): number {
  return 15 + correct;
}

export function emptyExtras(): Extras {
  return { history: {}, tempos: {}, bestStreak: 0, placed: false };
}

export function emptyProgress(): Progress {
  return {
    xp: 0,
    streak: 0,
    lastGoalDate: null,
    dailyXp: 0,
    dailyDate: null,
    dailyGoal: 40,
    completedLessons: [],
    unlockedUnits: ["low-e"],
    badges: [],
    noteStats: {},
    soundOn: true,
    extras: emptyExtras(),
    name: "",
    simulated: false,
  };
}

export function todayStamp(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isStamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function dayGap(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export function addDays(stamp: string, days: number): string {
  return new Date(Date.parse(`${stamp}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

/** True when `day` is one or two days before `stored`, as with travel across time zones. */
export function slightlyBehind(stored: string | null, day: string): boolean {
  if (!stored || !isStamp(stored)) return false;
  const gap = dayGap(stored, day);
  return gap < 0 && gap >= -2;
}

export function dailyXpFor(progress: Progress, today: string): number {
  return progress.dailyDate === today || slightlyBehind(progress.dailyDate, today) ? progress.dailyXp : 0;
}

/** The streak as it stands today. A streak whose last goal day is before yesterday has lapsed. */
export function activeStreak(progress: Progress, today: string): number {
  if (!progress.lastGoalDate || !isStamp(progress.lastGoalDate)) return 0;
  return dayGap(progress.lastGoalDate, today) <= 1 ? progress.streak : 0;
}

export type StreakState = "none" | "lapsed" | "at-risk" | "safe";

export function streakState(progress: Progress, today: string): StreakState {
  if (activeStreak(progress, today) === 0) return progress.streak > 0 ? "lapsed" : "none";
  return dayGap(progress.lastGoalDate as string, today) <= 0 ? "safe" : "at-risk";
}

export function advanceStreak(
  streak: number,
  lastGoalDate: string | null,
  today: string,
): { streak: number; lastGoalDate: string } {
  if (!lastGoalDate || !isStamp(lastGoalDate)) return { streak: 1, lastGoalDate: today };
  const gap = dayGap(lastGoalDate, today);
  if (gap <= 0 && gap >= -2) return { streak, lastGoalDate };
  // A stored date far in the future came from a wrong clock. Keep the count and move on.
  if (gap < -2) return { streak: Math.max(1, streak), lastGoalDate: today };
  return { streak: gap === 1 ? streak + 1 : 1, lastGoalDate: today };
}

/** Moves progress onto `today`, clearing yesterday's daily XP. */
export function rollDay(progress: Progress, today: string): Progress {
  if (progress.dailyDate === today || slightlyBehind(progress.dailyDate, today)) return progress;
  return { ...progress, dailyDate: today, dailyXp: 0 };
}

export function addXp(progress: Progress, gained: number, day: string): Progress {
  const base = rollDay(progress, day);
  const today = base.dailyDate as string;
  const dailyXp = base.dailyXp + gained;
  const next: Progress = {
    ...base,
    xp: base.xp + gained,
    dailyXp,
    extras: dailyXp > 0 ? { ...base.extras, history: { ...base.extras.history, [today]: dailyXp } } : { ...base.extras },
  };
  if (dailyXp >= base.dailyGoal) {
    Object.assign(next, advanceStreak(base.streak, base.lastGoalDate, today));
    next.extras.bestStreak = Math.max(base.extras.bestStreak, next.streak);
  }
  return next;
}

export function reviewNote(stat: NoteStat | undefined, correct: boolean, today: string): NoteStat {
  const prev = stat ?? { correct: 0, wrong: 0, interval: 0, due: today };
  if (!correct) {
    return { correct: prev.correct, wrong: prev.wrong + 1, interval: 0, due: today };
  }
  // Repeating a note before it is due again doesn't stretch the interval further.
  if (prev.interval > 0 && prev.due > today) return { ...prev, correct: prev.correct + 1 };
  const interval = prev.interval <= 0 ? 1 : Math.min(14, prev.interval * 2);
  return { correct: prev.correct + 1, wrong: prev.wrong, interval, due: addDays(today, interval) };
}

export function weakNotes(stats: Record<string, NoteStat>, today: string): string[] {
  return Object.entries(stats)
    .filter(([key, stat]) => parseNoteKey(key) && stat.wrong > 0 && (stat.due <= today || stat.correct < stat.wrong))
    .sort((a, b) => b[1].wrong - a[1].wrong || a[1].correct - b[1].correct)
    .map(([key]) => key);
}

export type Mastery = "new" | "weak" | "learning" | "strong";

export function masteryOf(stat: NoteStat | undefined): Mastery {
  if (!stat || stat.correct + stat.wrong === 0) return "new";
  if (stat.interval === 0 || stat.correct < stat.wrong) return "weak";
  return stat.interval >= 4 || (stat.correct >= 3 && stat.wrong === 0) ? "strong" : "learning";
}

export function stringMastery(stats: Record<string, NoteStat>): { string: number; seen: number; strong: number; accuracy: number | null }[] {
  return [0, 1, 2, 3, 4, 5].map((string) => {
    let seen = 0, strong = 0, right = 0, total = 0;
    for (const [key, stat] of Object.entries(stats)) {
      const spot = parseNoteKey(key);
      if (!spot || spot.string !== string) continue;
      seen++;
      if (masteryOf(stat) === "strong") strong++;
      right += stat.correct;
      total += stat.correct + stat.wrong;
    }
    return { string, seen, strong, accuracy: total ? Math.round((right / total) * 100) : null };
  });
}

/** The last seven days, oldest first. Days inside the current streak count as met even without history. */
export function weekStrip(progress: Progress, today: string): { date: string; xp: number; met: boolean }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const xp = Math.max(progress.extras.history[date] ?? 0, date === progress.dailyDate ? progress.dailyXp : 0);
    const back = progress.lastGoalDate && isStamp(progress.lastGoalDate) ? dayGap(date, progress.lastGoalDate) : -1;
    return { date, xp, met: xp >= progress.dailyGoal || (back >= 0 && back < progress.streak) };
  });
}
