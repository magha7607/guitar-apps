export type NoteStat = {
  correct: number;
  wrong: number;
  interval: number;
  due: string;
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
  { id: "skills-1", title: "Leveling up", detail: "Finish any intermediate skills lesson." },
  { id: "skills-all", title: "All-rounder", detail: "Finish every intermediate skills lesson." },
];

export const REVIEW_ID = "review-session";
export const XP_PER_ANSWER = 10;
export const MAX_HEARTS = 5;

export function levelForXp(xp: number): number {
  return Math.floor(xp / 100) + 1;
}

export function xpIntoLevel(xp: number): number {
  return xp % 100;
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

export function addDays(stamp: string, days: number): string {
  const [year, month, day] = stamp.split("-").map(Number);
  const date = new Date(year, month - 1, day + days);
  return todayStamp(date);
}

export function isDateStamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function dayGap(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export function dailyXpFor(progress: Pick<Progress, "dailyXp" | "dailyDate">, today: string): number {
  return progress.dailyDate === today ? progress.dailyXp : 0;
}

/** The streak still alive today. A streak lapses once a full day passes without the goal. */
export function activeStreak(progress: Pick<Progress, "streak" | "lastGoalDate">, today: string): number {
  if (!progress.lastGoalDate) return 0;
  return dayGap(progress.lastGoalDate, today) <= 1 ? progress.streak : 0;
}

export function nextStreak(
  current: Pick<Progress, "streak" | "lastGoalDate" | "dailyGoal">,
  dailyXp: number,
  today: string,
): { streak: number; lastGoalDate: string | null } {
  let { streak, lastGoalDate } = current;
  if (dailyXp >= current.dailyGoal && lastGoalDate !== today) {
    const gap = lastGoalDate ? dayGap(lastGoalDate, today) : Infinity;
    if (gap < 0) return { streak, lastGoalDate };
    streak = gap === 1 ? streak + 1 : 1;
    lastGoalDate = today;
  }
  return { streak, lastGoalDate };
}

/** The last seven days, oldest first, marking the days covered by the live streak. */
export function streakWeek(progress: Pick<Progress, "streak" | "lastGoalDate">, today: string) {
  const streak = activeStreak(progress, today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    const back = progress.lastGoalDate ? dayGap(date, progress.lastGoalDate) : -1;
    const [y, m, d] = date.split("-").map(Number);
    const weekday = new Date(y, m - 1, d);
    return {
      date,
      letter: weekday.toLocaleDateString("en-US", { weekday: "narrow" }),
      name: weekday.toLocaleDateString("en-US", { weekday: "long" }),
      hit: back >= 0 && back < streak,
      isToday: date === today,
    };
  });
}

/** Returns progress rolled over to `today` with `gained` XP added. */
export function addXp(progress: Progress, gained: number, today: string): Progress {
  const dailyXp = dailyXpFor(progress, today) + gained;
  return { ...progress, xp: progress.xp + gained, dailyXp, dailyDate: today, ...nextStreak(progress, dailyXp, today) };
}

export function completionBonus(correct: number): number {
  return 15 + correct;
}

export function reviewNote(stat: NoteStat | undefined, correct: boolean, today: string): NoteStat {
  const prev = stat ?? { correct: 0, wrong: 0, interval: 0, due: today };
  if (!correct) {
    return { correct: prev.correct, wrong: prev.wrong + 1, interval: 0, due: today };
  }
  // Repeating a note before it is due counts, but does not push the review further out.
  if (prev.interval > 0 && prev.due > today) return { ...prev, correct: prev.correct + 1 };
  const interval = prev.interval <= 0 ? 1 : Math.min(14, prev.interval * 2);
  return { correct: prev.correct + 1, wrong: prev.wrong, interval, due: addDays(today, interval) };
}

export function weakNotes(stats: Record<string, NoteStat>, today: string): string[] {
  return Object.entries(stats)
    .filter(([, stat]) => stat.wrong > 0 && (stat.due <= today || stat.correct < stat.wrong))
    .sort((a, b) => b[1].wrong - a[1].wrong || a[1].correct - b[1].correct)
    .map(([key]) => key);
}

export type Mastery = "unseen" | "weak" | "learning" | "solid";

export function masteryOf(stat: NoteStat | undefined): Mastery {
  if (!stat || stat.correct + stat.wrong === 0) return "unseen";
  if (stat.wrong > 0 && (stat.interval === 0 || stat.correct < stat.wrong)) return "weak";
  return stat.interval >= 4 || (stat.wrong === 0 && stat.correct >= 3) ? "solid" : "learning";
}

export function accuracyOf(stats: Record<string, NoteStat>): { answered: number; percent: number | null } {
  let correct = 0;
  let answered = 0;
  for (const stat of Object.values(stats)) {
    correct += stat.correct;
    answered += stat.correct + stat.wrong;
  }
  return { answered, percent: answered ? Math.round((correct / answered) * 100) : null };
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
