import { ALL_UNITS, INTERMEDIATE_UNITS, lessonById, unitDone, unlockedUnitIds } from "./curriculum";
import {
  DAILY_GOALS,
  advanceStreak,
  emptyExtras,
  emptyProgress,
  isStamp,
  levelForXp,
  slightlyBehind,
  type Extras,
  type NoteStat,
  type Progress,
} from "./progress";
import { MAX_BPM, MIN_BPM, TEMPO_DRILLS } from "./tempo";
import { parseNoteKey } from "./theory";

export const REVIEW_ID = "review-session";
const HISTORY_DAYS = 60;
const TEMPO_IDS = new Set(TEMPO_DRILLS.map((d) => d.id));

export type Row = {
  xp: number;
  streak: number;
  last_goal_date: string | null;
  daily_xp: number;
  daily_date: string | null;
  daily_goal: number;
  completed_lessons: unknown;
  unlocked_units: unknown;
  badges: unknown;
  note_stats: unknown;
  sound_on: boolean;
  extras?: unknown;
  revision?: number;
};

function parse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function asArray(value: unknown): string[] {
  const parsed = parse(value);
  return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
}

function asObject(value: unknown): Record<string, unknown> {
  const parsed = parse(value);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
}

function int(value: unknown, max: number): number {
  return Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
}

const ADVANCED_IDS = new Set(INTERMEDIATE_UNITS.flatMap((u) => u.lessons.map((l) => l.id)));

/**
 * Stored form of extras. Intermediate lessons are mirrored here because app versions
 * from before they existed drop unknown ids from completed_lessons.
 */
export function storedExtras(progress: Progress): Extras & { advancedDone: string[] } {
  return { ...progress.extras, advancedDone: progress.completedLessons.filter((id) => ADVANCED_IDS.has(id)) };
}

const knownLesson = (id: string) => id === REVIEW_ID || Boolean(lessonById(id));

function trimHistory(history: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(history).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, HISTORY_DAYS));
}

export function mergeExtras(current: Extras, incoming: unknown): Extras {
  const body = asObject(incoming);
  const history = { ...current.history };
  for (const [date, xp] of Object.entries(asObject(body.history)).slice(0, 400)) {
    if (isStamp(date)) history[date] = Math.max(history[date] ?? 0, int(xp, 5000));
  }
  const tempos = { ...current.tempos };
  for (const [id, bpm] of Object.entries(asObject(body.tempos))) {
    const value = int(bpm, MAX_BPM);
    if (TEMPO_IDS.has(id) && value >= MIN_BPM) tempos[id] = Math.max(tempos[id] ?? 0, value);
  }
  return {
    history: trimHistory(history),
    tempos,
    bestStreak: Math.max(current.bestStreak, int(body.bestStreak, 100000)),
    placed: current.placed || body.placed === true,
  };
}

export function rowToProgress(row: Row | undefined, name: string, simulated: boolean): Progress {
  if (!row) return { ...emptyProgress(), name, simulated };
  const mirrored = asArray(asObject(row.extras).advancedDone).filter((id) => ADVANCED_IDS.has(id));
  const completed = [...new Set([...asArray(row.completed_lessons).filter(knownLesson), ...mirrored])];
  const extras = mergeExtras(emptyExtras(), row.extras);
  extras.bestStreak = Math.max(extras.bestStreak, row.streak);
  return {
    xp: row.xp,
    streak: row.streak,
    lastGoalDate: row.last_goal_date,
    dailyXp: row.daily_xp,
    dailyDate: row.daily_date,
    dailyGoal: row.daily_goal,
    completedLessons: completed,
    unlockedUnits: unlockedUnitIds(completed, extras.placed),
    badges: asArray(row.badges),
    noteStats: asObject(row.note_stats) as Record<string, NoteStat>,
    soundOn: row.sound_on,
    extras,
    name,
    simulated,
  };
}

const UNIT_BADGES: [string, string][] = [
  ["low-e", "low-e"],
  ["a-string", "naturals"],
  ["mixed", "whole-neck"],
  ["adv-intervals", "intervals"],
  ["adv-ear", "ear"],
];

export function badgesFor(progress: Progress): string[] {
  const badges = new Set(progress.badges);
  if (progress.completedLessons.length > 0) badges.add("first-lesson");
  for (const [unitId, badge] of UNIT_BADGES) {
    const unit = ALL_UNITS.find((item) => item.id === unitId);
    if (unit && unitDone(unit, progress.completedLessons)) badges.add(badge);
  }
  if (progress.completedLessons.some((id) => id.endsWith("-learn"))) badges.add("first-riff");
  const best = Math.max(progress.streak, progress.extras.bestStreak);
  if (best >= 3) badges.add("streak-3");
  if (best >= 7) badges.add("streak-7");
  if (levelForXp(progress.xp) >= 5) badges.add("level-5");
  if (progress.completedLessons.includes(REVIEW_ID)) badges.add("reviewer");
  if (Object.keys(progress.extras.tempos).length > 0) badges.add("tempo");
  return [...badges];
}

/** Folds a client's snapshot into stored progress. Earned progress never goes down. */
export function mergeProgress(current: Progress, body: Record<string, unknown>, today: string): Progress {
  const completed = [...new Set([...current.completedLessons, ...asArray(body.completedLessons)])].filter(knownLesson);
  const xp = Math.max(current.xp, int(body.xp, 1_000_000));
  const incomingDaily = int(body.dailyXp, 5000);

  // A save dated a day or two earlier (another time zone, a stale tab) must not rewind the day.
  const stale = slightlyBehind(current.dailyDate, today);
  const dailyDate = stale ? (current.dailyDate as string) : today;
  const dailyXp = stale ? current.dailyXp : current.dailyDate === today ? Math.max(current.dailyXp, incomingDaily) : incomingDaily;

  const goal = Number(body.dailyGoal);
  const dailyGoal = DAILY_GOALS.includes(goal) ? goal : current.dailyGoal;

  let { streak, lastGoalDate } = current;
  if (!stale && dailyXp >= dailyGoal) ({ streak, lastGoalDate } = advanceStreak(streak, lastGoalDate, today));

  const noteStats: Record<string, NoteStat> = { ...current.noteStats };
  for (const [key, raw] of Object.entries(asObject(body.noteStats))) {
    if (!parseNoteKey(key) || !raw || typeof raw !== "object") continue;
    const stat = raw as Record<string, unknown>;
    const next: NoteStat = {
      correct: int(stat.correct, 10000),
      wrong: int(stat.wrong, 10000),
      interval: int(stat.interval, 30),
      due: isStamp(stat.due) ? stat.due : today,
    };
    const prev = noteStats[key];
    // Ignore an older snapshot of the same note.
    if (prev && next.correct + next.wrong < prev.correct + prev.wrong) continue;
    noteStats[key] = next;
  }

  const extras = mergeExtras(current.extras, body.extras);
  // History comes from accepted daily totals only.
  extras.history = { ...current.extras.history };
  if (current.dailyDate && isStamp(current.dailyDate) && current.dailyXp > 0) {
    extras.history[current.dailyDate] = Math.max(extras.history[current.dailyDate] ?? 0, current.dailyXp);
  }
  if (dailyXp > 0) extras.history[dailyDate] = Math.max(extras.history[dailyDate] ?? 0, dailyXp);
  extras.history = trimHistory(extras.history);
  extras.bestStreak = Math.max(current.extras.bestStreak, current.streak, streak);

  const next: Progress = {
    ...current,
    xp,
    streak,
    lastGoalDate,
    dailyXp,
    dailyDate,
    dailyGoal,
    completedLessons: completed,
    unlockedUnits: unlockedUnitIds(completed, extras.placed),
    noteStats,
    soundOn: typeof body.soundOn === "boolean" ? body.soundOn : current.soundOn,
    extras,
  };
  next.badges = badgesFor(next);
  return next;
}
