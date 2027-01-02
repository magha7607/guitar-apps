"use client";

import { useState } from "react";
import { Bar, plural } from "@/components/basics";
import { INTERMEDIATE_UNITS, UNITS, lessonUnlocked, nextLesson, unitDone, unitForLesson } from "@/lib/curriculum";
import type { Lesson, Unit } from "@/lib/exercises";
import { activeStreak, dailyXpFor, streakState, weekStrip, type Progress } from "@/lib/progress";
import { PLACEMENT_LESSON, PLACEMENT_PASS, PLACEMENT_SIZE } from "@/lib/placement";

export type Track = "main" | "advanced";

export function streakMessage(progress: Progress, today: string): string {
  const left = Math.max(0, progress.dailyGoal - dailyXpFor(progress, today));
  const streak = activeStreak(progress, today);
  switch (streakState(progress, today)) {
    case "safe": return "Today's goal is done. See you tomorrow.";
    case "at-risk": return `Earn ${left} more XP today to reach ${plural(streak + 1, "day")}.`;
    case "lapsed": return `Your last streak ended. Earn ${left} XP today to start a new one.`;
    default: return `Earn ${left} XP today to start a streak.`;
  }
}

export function WeekStrip({ progress, today }: { progress: Progress; today: string }) {
  return (
    <ol className="week" aria-label="Last seven days">
      {weekStrip(progress, today).map((d) => {
        const date = new Date(`${d.date}T12:00:00Z`);
        const day = date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
        const state = d.met ? "met" : d.xp > 0 ? "some" : "";
        return (
          <li key={d.date} className={`${state} ${d.date === today ? "today" : ""}`}>
            <span className="week-dot" aria-hidden="true">{d.met ? "✓" : d.xp > 0 ? "•" : ""}</span>
            <span aria-hidden="true">{d.date === today ? "Today" : day}</span>
            <span className="sr-only">{d.date === today ? "Today" : day}: {d.met ? "goal met" : d.xp > 0 ? `${d.xp} XP` : "no practice"}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function PathView({ progress, today, track, setTrack, onOpen }: {
  progress: Progress; today: string; track: Track; setTrack: (t: Track) => void; onOpen: (l: Lesson) => void;
}) {
  const units = track === "main" ? UNITS : INTERMEDIATE_UNITS;
  const done = progress.completedLessons;
  const placed = progress.extras.placed;
  const next = nextLesson(units, done, placed);
  const daily = dailyXpFor(progress, today);
  const count = (list: Unit[]) => {
    const all = list.flatMap((u) => u.lessons);
    return { done: all.filter((l) => done.includes(l.id)).length, total: all.length };
  };
  const main = count(UNITS);
  const adv = count(INTERMEDIATE_UNITS);
  const current = track === "main" ? main : adv;

  return (
    <div className="path">
      <section className="card" aria-labelledby="today-h">
        <div className="split">
          <h2 id="today-h">Daily goal</h2>
          <span className="strong">{daily} / {progress.dailyGoal} XP</span>
        </div>
        <Bar value={daily} max={progress.dailyGoal} label="Daily goal" tone="gold" />
        <p className="small">{streakMessage(progress, today)}</p>
        <WeekStrip progress={progress} today={today} />
      </section>

      <div className="segmented" role="group" aria-label="Choose a path">
        <button aria-pressed={track === "main"} onClick={() => setTrack("main")}>Foundations <span>{main.done}/{main.total}</span></button>
        <button aria-pressed={track === "advanced"} onClick={() => setTrack("advanced")}>Intermediate <span>{adv.done}/{adv.total}</span></button>
      </div>

      {next ? (
        <section className="card upnext" aria-labelledby="next-h">
          <p className="eyebrow">{done.length ? "Up next" : "Start here"} · {unitForLesson(next.id)?.title}</p>
          <h2 id="next-h">{next.title}</h2>
          <button className="primary" onClick={() => onOpen(next)}>{done.length ? "Continue learning" : "Start lesson"}</button>
        </section>
      ) : (
        <section className="card upnext">
          <h2>Path complete</h2>
          <p>You've finished all {current.total} lessons here. Replay any of them or keep sharp in Practice.</p>
        </section>
      )}

      {track === "main" && !placed && main.done < 20 && (
        <section className="card split-card">
          <div>
            <h2>Already know the neck?</h2>
            <p className="muted small">Get {PLACEMENT_PASS} of {PLACEMENT_SIZE} right to open every lesson, or switch to Intermediate above.</p>
          </div>
          <button className="ghost" onClick={() => onOpen(PLACEMENT_LESSON)}>Take placement check</button>
        </section>
      )}
      {track === "advanced" && <p className="muted small">Every intermediate lesson is open. Take them in any order.</p>}

      <UnitList units={units} done={done} placed={placed} nextId={next?.id} onOpen={onOpen} />
    </div>
  );
}

function UnitList({ units, done, placed, nextId, onOpen }: {
  units: Unit[]; done: string[]; placed: boolean; nextId?: string; onOpen: (l: Lesson) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  return (
    <>
      {units.map((unit, u) => {
        const finished = unit.lessons.filter((l) => done.includes(l.id)).length;
        const complete = unitDone(unit, done);
        const shown = !complete || expanded.includes(unit.id);
        const open = lessonUnlocked(unit.lessons[0].id, done, placed) || finished > 0;
        return (
          <section key={unit.id} className={`unit ${open ? "" : "is-locked"}`} aria-labelledby={`u-${unit.id}`}>
            <div className="unit-head" style={{ borderLeftColor: unit.accent }}>
              <div>
                <h2 id={`u-${unit.id}`}>{unit.title}</h2>
                <p className="muted small">{unit.subtitle}</p>
              </div>
              {complete ? (
                <button className="ghost small nowrap" aria-expanded={shown} aria-controls={`n-${unit.id}`}
                  aria-label={`Done, ${shown ? "hide" : "show"} lessons in ${unit.title}`}
                  onClick={() => setExpanded((cur) => (shown ? cur.filter((id) => id !== unit.id) : [...cur, unit.id]))}>
                  <span aria-hidden="true">✓</span> Done <span aria-hidden="true">{shown ? "▴" : "▾"}</span>
                </button>
              ) : (
                <span className="small strong nowrap">{open ? `${finished}/${unit.lessons.length}` : "Locked"}</span>
              )}
            </div>
            {!open && u > 0 && <p className="sr-only">Finish {units[u - 1].title} to unlock.</p>}
            <ol className="nodes" id={`n-${unit.id}`} hidden={!shown}>
              {unit.lessons.map((lesson, i) => {
                const complete = done.includes(lesson.id);
                const available = lessonUnlocked(lesson.id, done, placed);
                const action = complete ? "Replay" : available ? "Start" : "";
                const state = complete ? "completed" : available ? (lesson.id === nextId ? "up next" : "") : "locked";
                const name = [lesson.title, action, state].filter(Boolean).join(", ");
                return (
                  <li key={lesson.id}>
                    <button className={`node-row ${complete ? "done" : ""} ${lesson.id === nextId ? "current" : ""}`} disabled={!available}
                      aria-label={name} onClick={() => onOpen(lesson)}>
                      <span className="node" aria-hidden="true" data-n={available ? (complete ? "✓" : i + 1) : undefined} style={available ? { background: unit.accent } : undefined}>
                        {!available && <Lock />}
                      </span>{" "}
                      <span className="node-label">{lesson.title}</span>{" "}
                      <span className="node-state" aria-hidden="true">{action}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </>
  );
}

function Lock() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
