import { requireIdentity } from "../../../../cursor/identity.js";
import { LESSONS, UNITS, unlockedUnitIds } from "@/lib/curriculum";
import { sql } from "@/lib/db";
import { emptyProgress, levelForXp, type NoteStat, type Progress } from "@/lib/progress";

export const dynamic = "force-dynamic";

type Row = {
  xp: number;
  streak: number;
  last_goal_date: string | null;
  daily_xp: number;
  daily_date: string | null;
  daily_goal: number;
  completed_lessons: string[] | string;
  unlocked_units: string[] | string;
  badges: string[] | string;
  note_stats: Record<string, NoteStat> | string;
  sound_on: boolean;
};

const LESSON_IDS = new Set(LESSONS.map((lesson) => lesson.id));
const UNIT_IDS = new Set(UNITS.map((unit) => unit.id));

function asArray(value: string[] | string): string[] {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function asStats(value: Record<string, NoteStat> | string): Record<string, NoteStat> {
  if (value && typeof value === "object") return value;
  try {
    const parsed = JSON.parse(String(value)) as Record<string, NoteStat>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function stageOf(identity: { stage?: string }): string {
  return identity.stage === "preview" ? "preview" : "production";
}

function rowToProgress(row: Row | undefined, name: string, simulated: boolean): Progress {
  if (!row) return { ...emptyProgress(), name, simulated };
  const completed = asArray(row.completed_lessons).filter((id) => LESSON_IDS.has(id));
  return {
    xp: row.xp,
    streak: row.streak,
    lastGoalDate: row.last_goal_date,
    dailyXp: row.daily_xp,
    dailyDate: row.daily_date,
    dailyGoal: row.daily_goal,
    completedLessons: completed,
    unlockedUnits: unlockedUnitIds(completed),
    badges: asArray(row.badges),
    noteStats: asStats(row.note_stats),
    soundOn: row.sound_on,
    name,
    simulated,
  };
}

async function loadRow(sub: string, stage: string): Promise<Row | undefined> {
  const rows = await sql<Row>(
    `select xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
            completed_lessons, unlocked_units, badges, note_stats, sound_on
       from learner_progress where user_sub = $1 and stage = $2`,
    [sub, stage],
  );
  return rows[0];
}

function badgesFor(progress: Progress): string[] {
  const badges = new Set(progress.badges);
  if (progress.completedLessons.length > 0) badges.add("first-lesson");
  const unitDone = (id: string) => {
    const unit = UNITS.find((item) => item.id === id);
    return Boolean(unit && unit.lessons.every((lesson) => progress.completedLessons.includes(lesson.id)));
  };
  if (unitDone("low-e")) badges.add("low-e");
  if (unitDone("a-string")) badges.add("naturals");
  if (unitDone("mixed")) badges.add("whole-neck");
  if (progress.completedLessons.some((id) => id.endsWith("-learn"))) badges.add("first-riff");
  if (progress.streak >= 3) badges.add("streak-3");
  if (progress.streak >= 7) badges.add("streak-7");
  if (levelForXp(progress.xp) >= 5) badges.add("level-5");
  if (progress.completedLessons.includes("review-session")) badges.add("reviewer");
  return [...badges];
}

function dayGap(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  const row = await loadRow(identity.sub, stageOf(identity));
  const progress = rowToProgress(row, identity.name, identity.simulated === true);
  return Response.json(progress, { headers: { "cache-control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const body = (await request.json().catch(() => null)) as Partial<Progress> | null;
  if (!body || typeof body !== "object") {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const today = typeof body.dailyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dailyDate) ? body.dailyDate : null;
  if (!today) return Response.json({ error: "date" }, { status: 400 });

  const stage = stageOf(identity);
  const current = rowToProgress(await loadRow(identity.sub, stage), identity.name, identity.simulated === true);

  const completed = [...new Set([...current.completedLessons, ...(body.completedLessons ?? [])])].filter((id) =>
    LESSON_IDS.has(id) || id === "review-session",
  );
  const xp = Math.max(current.xp, Math.min(1_000_000, Math.floor(Number(body.xp) || 0)));
  const incomingDaily = Math.max(0, Math.min(5000, Math.floor(Number(body.dailyXp) || 0)));
  const dailyXp = current.dailyDate === today ? Math.max(current.dailyXp, incomingDaily) : incomingDaily;

  let streak = current.streak;
  let lastGoalDate = current.lastGoalDate;
  if (dailyXp >= current.dailyGoal && lastGoalDate !== today) {
    if (lastGoalDate && dayGap(lastGoalDate, today) === 1) streak += 1;
    else if (!lastGoalDate || dayGap(lastGoalDate, today) > 1) streak = 1;
    lastGoalDate = today;
  }

  const noteStats: Record<string, NoteStat> = { ...current.noteStats };
  if (body.noteStats && typeof body.noteStats === "object") {
    for (const [key, stat] of Object.entries(body.noteStats)) {
      if (!/^\d:\d{1,2}$/.test(key) || !stat) continue;
      noteStats[key] = {
        correct: Math.max(0, Math.min(10000, Math.floor(Number(stat.correct) || 0))),
        wrong: Math.max(0, Math.min(10000, Math.floor(Number(stat.wrong) || 0))),
        interval: Math.max(0, Math.min(30, Math.floor(Number(stat.interval) || 0))),
        due: typeof stat.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(stat.due) ? stat.due : today,
      };
    }
  }

  const next: Progress = {
    ...current,
    xp,
    streak,
    lastGoalDate,
    dailyXp,
    dailyDate: today,
    completedLessons: completed,
    unlockedUnits: unlockedUnitIds(completed).filter((id) => UNIT_IDS.has(id)),
    noteStats,
    soundOn: typeof body.soundOn === "boolean" ? body.soundOn : current.soundOn,
  };
  next.badges = badgesFor(next);

  await sql(
    `insert into learner_progress (
        user_sub, stage, xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
        completed_lessons, unlocked_units, badges, note_stats, sound_on, updated_at
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13, now())
      on conflict (user_sub, stage) do update set
        xp = excluded.xp,
        streak = excluded.streak,
        last_goal_date = excluded.last_goal_date,
        daily_xp = excluded.daily_xp,
        daily_date = excluded.daily_date,
        completed_lessons = excluded.completed_lessons,
        unlocked_units = excluded.unlocked_units,
        badges = excluded.badges,
        note_stats = excluded.note_stats,
        sound_on = excluded.sound_on,
        updated_at = now()`,
    [
      identity.sub,
      stage,
      next.xp,
      next.streak,
      next.lastGoalDate,
      next.dailyXp,
      next.dailyDate,
      next.dailyGoal,
      JSON.stringify(next.completedLessons),
      JSON.stringify(next.unlockedUnits),
      JSON.stringify(next.badges),
      JSON.stringify(next.noteStats),
      next.soundOn,
    ],
  );

  return Response.json(next, { headers: { "cache-control": "private, no-store" } });
}
