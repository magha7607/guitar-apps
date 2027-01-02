import { mergeProgress, rowToProgress, storedExtras, type Row } from "./merge";
import type { Progress } from "./progress";

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;
export type Viewer = { sub: string; stage: string; name: string; simulated: boolean };

async function loadRow(sql: Query, viewer: Viewer): Promise<Row | undefined> {
  const rows = await sql<Row>(
    `select xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
            completed_lessons, unlocked_units, badges, note_stats, sound_on, extras, revision
       from learner_progress where user_sub = $1 and stage = $2`,
    [viewer.sub, viewer.stage],
  );
  return rows[0];
}

export async function loadProgress(sql: Query, viewer: Viewer): Promise<Progress> {
  return rowToProgress(await loadRow(sql, viewer), viewer.name, viewer.simulated);
}

/** Read, merge and write. Retries when another save landed in between. */
export async function saveProgress(sql: Query, viewer: Viewer, body: Record<string, unknown>, today: string): Promise<Progress> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await loadRow(sql, viewer);
    const next = mergeProgress(rowToProgress(row, viewer.name, viewer.simulated), body, today);
    const written = await sql(
      `insert into learner_progress (
          user_sub, stage, xp, streak, last_goal_date, daily_xp, daily_date, daily_goal,
          completed_lessons, unlocked_units, badges, note_stats, sound_on, extras, revision, updated_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14::jsonb, 1, now())
        on conflict (user_sub, stage) do update set
          xp = excluded.xp,
          streak = excluded.streak,
          last_goal_date = excluded.last_goal_date,
          daily_xp = excluded.daily_xp,
          daily_date = excluded.daily_date,
          daily_goal = excluded.daily_goal,
          completed_lessons = excluded.completed_lessons,
          unlocked_units = excluded.unlocked_units,
          badges = excluded.badges,
          note_stats = excluded.note_stats,
          sound_on = excluded.sound_on,
          extras = excluded.extras,
          revision = learner_progress.revision + 1,
          updated_at = now()
        where learner_progress.revision = $15
        returning revision`,
      [
        viewer.sub,
        viewer.stage,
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
        JSON.stringify(storedExtras(next)),
        row ? (row.revision ?? 0) : -1,
      ],
    );
    if (written.length > 0) return next;
  }
  throw new Error("progress save conflict");
}
