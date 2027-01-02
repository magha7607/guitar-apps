import { unlockedUnitIds } from "./curriculum";
import { sql } from "./db";
import { knownLessons, mergeProgress } from "./merge";
import { emptyProgress, type NoteStat, type Progress } from "./progress";

type Row = {
  xp: number;
  streak: number;
  last_goal_date: string | null;
  daily_xp: number;
  daily_date: string | null;
  daily_goal: number;
  completed_lessons: string[] | string;
  badges: string[] | string;
  note_stats: Record<string, NoteStat> | string;
  sound_on: boolean;
  version: string;
};

export type Owner = { sub: string; stage: string; name: string; simulated: boolean };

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

function asStats(value: unknown): Record<string, NoteStat> {
  const parsed = parse(value);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, NoteStat>) : {};
}

function rowToProgress(row: Row | undefined, owner: Owner): Progress {
  const { name, simulated } = owner;
  if (!row) return { ...emptyProgress(), name, simulated };
  const completed = knownLessons(asArray(row.completed_lessons));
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

async function loadRow(owner: Owner): Promise<Row | undefined> {
  // updated_at is read as text so its microseconds survive the round trip.
  const rows = await sql<Row>(
    `select xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
            completed_lessons, badges, note_stats, sound_on, updated_at::text as version
       from learner_progress where user_sub = $1 and stage = $2`,
    [owner.sub, owner.stage],
  );
  return rows[0];
}

export async function loadProgress(owner: Owner): Promise<Progress> {
  return rowToProgress(await loadRow(owner), owner);
}

function values(owner: Owner, next: Progress): unknown[] {
  return [
    owner.sub,
    owner.stage,
    next.xp,
    next.streak,
    next.lastGoalDate,
    next.dailyXp,
    next.dailyDate,
    JSON.stringify(next.completedLessons),
    JSON.stringify(next.unlockedUnits),
    JSON.stringify(next.badges),
    JSON.stringify(next.noteStats),
    next.soundOn,
  ];
}

/** Writes only if the row is unchanged since it was read. Returns false on a conflict. */
async function write(owner: Owner, next: Progress, row: Row | undefined): Promise<boolean> {
  const written = row
    ? await sql(
        `update learner_progress set
            xp = $3, streak = $4, last_goal_date = $5, daily_xp = $6, daily_date = $7,
            completed_lessons = $8::jsonb, unlocked_units = $9::jsonb, badges = $10::jsonb,
            note_stats = $11::jsonb, sound_on = $12,
            updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
          where user_sub = $1 and stage = $2 and updated_at::text = $13::text
          returning 1`,
        [...values(owner, next), row.version],
      )
    : await sql(
        `insert into learner_progress (
            user_sub, stage, xp, streak, last_goal_date, daily_xp, daily_date,
            completed_lessons, unlocked_units, badges, note_stats, sound_on, daily_goal, updated_at
          ) values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12,$13, now())
          on conflict (user_sub, stage) do nothing
          returning 1`,
        [...values(owner, next), next.dailyGoal],
      );
  return written.length > 0;
}

export async function saveProgress(owner: Owner, body: Record<string, unknown>, today: string): Promise<Progress> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await loadRow(owner);
    const next = mergeProgress(rowToProgress(row, owner), body, today);
    if (await write(owner, next, row)) return next;
  }
  throw new Error("progress write conflict");
}
