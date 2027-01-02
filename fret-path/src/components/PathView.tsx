"use client";

import { Bar } from "@/components/ui";
import { LESSONS, SKILL_LESSONS, SKILL_UNITS, UNITS, lessonUnlocked, nextLesson, unitForLesson, type Lesson, type Unit } from "@/lib/curriculum";
import { activeStreak, dailyXpFor, levelForXp, plural, streakWeek, xpIntoLevel, type Progress } from "@/lib/progress";

export type Track = "main" | "skills";

export function streakMessage(progress: Progress, today: string): string {
  const daily = dailyXpFor(progress, today);
  const left = progress.dailyGoal - daily;
  const streak = activeStreak(progress, today);
  if (left <= 0) return "Daily goal reached. Your streak is safe for today.";
  if (streak > 0) return `${left} XP more to keep your ${streak}-day streak.`;
  if (progress.streak > 0) return `Your ${progress.streak}-day streak ended. ${left} XP starts a new one.`;
  return `${left} XP more to start a streak.`;
}

export function Week({ progress, today }: { progress: Progress; today: string }) {
  return (
    <ol className="week" aria-label="Last seven days">
      {streakWeek(progress, today).map((day) => (
        <li key={day.date} className={`${day.hit ? "hit" : ""} ${day.isToday ? "today" : ""}`}>
          <span aria-hidden="true">{day.hit ? "✓" : ""}</span>
          <small aria-hidden="true">{day.letter}</small>
          <span className="sr-only">
            {day.isToday ? "Today" : day.name}: {day.hit ? "goal reached" : "not in current streak"}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function PathView({
  progress,
  today,
  track,
  onTrack,
  onOpen,
}: {
  progress: Progress;
  today: string;
  track: Track;
  onTrack: (track: Track) => void;
  onOpen: (lesson: Lesson) => void;
}) {
  const daily = dailyXpFor(progress, today);
  const done = new Set(progress.completedLessons);
  const units = track === "main" ? UNITS : SKILL_UNITS;
  const count = (list: Lesson[]) => list.filter((l) => done.has(l.id)).length;
  const upNext = track === "main" ? nextLesson(progress.completedLessons) : SKILL_LESSONS.find((l) => !done.has(l.id));
  const into = xpIntoLevel(progress.xp);
  const upNextUnit = upNext && unitForLesson(upNext.id);
  const upNextContext = upNextUnit?.title === upNext?.title ? upNextUnit?.subtitle : upNextUnit?.title;

  return (
    <section className="path" aria-labelledby="path-title">
      <h1 id="path-title" className="sr-only">
        Your path
      </h1>
      <div className="card today-card">
        <div className="spread">
          <h2>Today</h2>
          <span className={daily >= progress.dailyGoal ? "c-green strong" : "strong"}>
            {daily} / {progress.dailyGoal} XP
          </span>
        </div>
        <Bar value={daily} max={progress.dailyGoal} label="Daily goal" tone="gold" />
        <p className="muted small">{streakMessage(progress, today)}</p>
        <Week progress={progress} today={today} />
        <div className="level-row">
          <strong>Level {levelForXp(progress.xp)}</strong>
          <Bar value={into} max={100} label={`Level ${levelForXp(progress.xp)} progress`} tone="blue thin" />
          <span className="muted small">{100 - into} XP to go</span>
        </div>
      </div>

      <div className="segmented tracks" role="group" aria-label="Choose a track">
        <button aria-pressed={track === "main"} onClick={() => onTrack("main")}>
          Main path <small>{count(LESSONS)}/{LESSONS.length}</small>
        </button>
        <button aria-pressed={track === "skills"} onClick={() => onTrack("skills")}>
          Skills <small>{count(SKILL_LESSONS)}/{SKILL_LESSONS.length}</small>
        </button>
      </div>
      {track === "skills" && <p className="muted small">Intermediate lessons on harmony, lead, rhythm and ear training. All are open, in any order.</p>}

      {upNext ? (
        <div className="card up-next">
          <div>
            <p className="eyebrow">Up next · {upNextContext}</p>
            <p className="strong">{upNext.title}</p>
          </div>
          <button className="primary" onClick={() => onOpen(upNext)} aria-label={`Start ${upNext.title}`}>
            Start
          </button>
        </div>
      ) : (
        <div className="card">
          <p className="strong">Track complete.</p>
          <p className="muted small">Replay any lesson to keep your streak going.</p>
        </div>
      )}

      {units.map((unit) =>
        track === "main" ? (
          <PathUnit key={unit.id} unit={unit} completed={progress.completedLessons} current={upNext?.id} onOpen={onOpen} />
        ) : (
          <section className="card skill-unit" key={unit.id} style={{ borderLeftColor: unit.accent }}>
            <h2>{unit.title}</h2>
            <p className="muted small">{unit.subtitle}</p>
            <ul>
              {unit.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <button data-lesson={lesson.id} onClick={() => onOpen(lesson)}>
                    <span className={`tick ${done.has(lesson.id) ? "done" : ""}`} aria-hidden="true">
                      {done.has(lesson.id) ? "✓" : "▶"}
                    </span>
                    <span className="grow">
                      {lesson.title}
                      {done.has(lesson.id) && <span className="sr-only">, completed</span>}
                    </span>
                    <small className="muted">{plural(lesson.exercises.length, "step")}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </section>
  );
}

function PathUnit({ unit, completed, current, onOpen }: { unit: Unit; completed: string[]; current?: string; onOpen: (lesson: Lesson) => void }) {
  const finished = unit.lessons.filter((l) => completed.includes(l.id)).length;
  const complete = finished === unit.lessons.length;
  const locked = !lessonUnlocked(unit.lessons[0].id, completed);
  const nodes = (
    <ol className="nodes">
      {unit.lessons.map((lesson, index) => {
        const done = completed.includes(lesson.id);
        const open = lessonUnlocked(lesson.id, completed);
        return (
          <li className="node-wrap" key={lesson.id}>
            <button className="node-btn" data-lesson={lesson.id} disabled={!open} onClick={() => onOpen(lesson)}>
              <span
                className={`node ${open ? "" : "locked"} ${done ? "done" : ""} ${lesson.id === current ? "current" : ""}`}
                style={{ background: open ? unit.accent : undefined }}
                data-glyph={done ? "✓" : index + 1}
                aria-hidden="true"
              />
              <span className="node-label">{lesson.title}</span>
              {(done || !open) && <span className="sr-only">{done ? ", completed" : ", locked"}</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
  const heading = (
    <>
      <span className="spread">
        <span className="unit-title">{unit.title}</span>
        <span className="muted small">{locked ? "Locked" : `${finished}/${unit.lessons.length}`}</span>
      </span>
      <span className="muted small">{unit.subtitle}</span>
    </>
  );
  // Finished units fold away so the current lesson stays near the top.
  if (complete) {
    return (
      <details className="unit folded">
        <summary>
          <span className="tick done" aria-hidden="true">
            ✓
          </span>
          <span className="grow">{heading}</span>
        </summary>
        {nodes}
      </details>
    );
  }
  return (
    <section className={`unit ${locked ? "is-locked" : ""}`}>
      <div className="spread">
        <h2>{unit.title}</h2>
        <span className="muted small">{locked ? "Locked" : `${finished}/${unit.lessons.length}`}</span>
      </div>
      <p className="muted small">{unit.subtitle}</p>
      {nodes}
    </section>
  );
}
