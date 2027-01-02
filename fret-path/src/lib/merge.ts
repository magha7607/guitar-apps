import { ALL_LESSONS, SKILL_LESSONS, UNITS, isSkillLesson, unlockedUnitIds } from "./curriculum";
import { REVIEW_ID, dayGap, isDateStamp, levelForXp, nextStreak, type NoteStat, type Progress } from "./progress";

const LESSON_IDS = new Set([...ALL_LESSONS.map((lesson) => lesson.id), REVIEW_ID]);
const UNIT_IDS = new Set(UNITS.map((unit) => unit.id));

export function knownLessons(ids: unknown): string[] {
  return Array.isArray(ids) ? [...new Set(ids.filter((id): id is string => typeof id === "string" && LESSON_IDS.has(id)))] : [];
}

export function badgesFor(progress: Progress): string[] {
  const badges = new Set(progress.badges);
  const done = new Set(progress.completedLessons);
  if (progress.completedLessons.length > 0) badges.add("first-lesson");
  const unitDone = (id: string) => {
    const unit = UNITS.find((item) => item.id === id);
    return Boolean(unit && unit.lessons.every((lesson) => done.has(lesson.id)));
  };
  if (unitDone("low-e")) badges.add("low-e");
  if (unitDone("a-string")) badges.add("naturals");
  if (unitDone("mixed")) badges.add("whole-neck");
  if (progress.completedLessons.some((id) => id.endsWith("-learn"))) badges.add("first-riff");
  if (progress.streak >= 3) badges.add("streak-3");
  if (progress.streak >= 7) badges.add("streak-7");
  if (levelForXp(progress.xp) >= 5) badges.add("level-5");
  if (done.has(REVIEW_ID)) badges.add("reviewer");
  if (progress.completedLessons.some(isSkillLesson)) badges.add("skills-1");
  if (SKILL_LESSONS.every((lesson) => done.has(lesson.id))) badges.add("skills-all");
  return [...badges];
}

function count(value: unknown, max: number): number {
  return Math.max(0, Math.min(max, Math.floor(Number(value) || 0)));
}

/** Merges a client's snapshot into stored progress. XP, lessons and badges never go backwards. */
export function mergeProgress(current: Progress, body: Record<string, unknown>, today: string): Progress {
  const completed = knownLessons([...current.completedLessons, ...knownLessons(body.completedLessons)]);
  const xp = Math.max(current.xp, count(body.xp, 1_000_000));
  const incomingDaily = count(body.dailyXp, 5000);

  // A save dated a day or two before what is stored (another device, travel west) keeps the newer day.
  const behind = current.dailyDate && isDateStamp(current.dailyDate) ? dayGap(today, current.dailyDate) : 0;
  const stale = behind > 0 && behind <= 2;
  const dailyDate = stale ? (current.dailyDate as string) : today;
  const dailyXp = stale ? current.dailyXp : current.dailyDate === today ? Math.max(current.dailyXp, incomingDaily) : incomingDaily;

  const lastGap = current.lastGoalDate && isDateStamp(current.lastGoalDate) ? dayGap(current.lastGoalDate, today) : 1;
  let { streak, lastGoalDate } = current;
  if (!stale) {
    if (lastGap < -2) {
      // Stored date is implausibly far ahead: fall back to the original behavior.
      if (dailyXp >= current.dailyGoal) lastGoalDate = today;
    } else {
      ({ streak, lastGoalDate } = nextStreak(current, dailyXp, today));
    }
  }

  const noteStats: Record<string, NoteStat> = { ...current.noteStats };
  if (body.noteStats && typeof body.noteStats === "object" && !Array.isArray(body.noteStats)) {
    for (const [key, raw] of Object.entries(body.noteStats)) {
      if (!/^\d:\d{1,2}$/.test(key) || !raw || typeof raw !== "object") continue;
      const stat = raw as Partial<NoteStat>;
      const next = {
        correct: count(stat.correct, 10000),
        wrong: count(stat.wrong, 10000),
        interval: count(stat.interval, 30),
        due: isDateStamp(stat.due) ? stat.due : today,
      };
      const prev = noteStats[key];
      // Counters only grow, so fewer answers means an older snapshot.
      if (prev && next.correct + next.wrong < prev.correct + prev.wrong) continue;
      noteStats[key] = next;
    }
  }

  const next: Progress = {
    ...current,
    xp,
    streak,
    lastGoalDate,
    dailyXp,
    dailyDate,
    completedLessons: completed,
    unlockedUnits: unlockedUnitIds(completed).filter((id) => UNIT_IDS.has(id)),
    noteStats,
    soundOn: typeof body.soundOn === "boolean" ? body.soundOn : current.soundOn,
  };
  next.badges = badgesFor(next);
  return next;
}
