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
];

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

export function reviewNote(stat: NoteStat | undefined, correct: boolean, today: string): NoteStat {
  const prev = stat ?? { correct: 0, wrong: 0, interval: 0, due: today };
  if (!correct) {
    return { correct: prev.correct, wrong: prev.wrong + 1, interval: 0, due: today };
  }
  const interval = prev.interval <= 0 ? 1 : Math.min(14, prev.interval * 2);
  return { correct: prev.correct + 1, wrong: prev.wrong, interval, due: addDays(today, interval) };
}

export function weakNotes(stats: Record<string, NoteStat>, today: string): string[] {
  return Object.entries(stats)
    .filter(([, stat]) => stat.wrong > 0 && (stat.due <= today || stat.correct < stat.wrong))
    .sort((a, b) => b[1].wrong - a[1].wrong || a[1].correct - b[1].correct)
    .map(([key]) => key);
}
