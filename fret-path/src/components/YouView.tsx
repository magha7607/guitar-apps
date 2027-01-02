"use client";

import { Week, streakMessage } from "@/components/PathView";
import { Bar } from "@/components/ui";
import { LESSONS, SKILL_LESSONS } from "@/lib/curriculum";
import { BADGES, accuracyOf, activeStreak, levelForXp, xpIntoLevel, type Progress } from "@/lib/progress";

export function YouView({ progress, today, onSound }: { progress: Progress; today: string; onSound: (on: boolean) => void }) {
  const done = new Set(progress.completedLessons);
  const main = LESSONS.filter((l) => done.has(l.id)).length;
  const skills = SKILL_LESSONS.filter((l) => done.has(l.id)).length;
  const accuracy = accuracyOf(progress.noteStats);
  const earned = BADGES.filter((b) => progress.badges.includes(b.id)).length;
  const level = levelForXp(progress.xp);

  return (
    <section className="stack-lg" aria-labelledby="you-title">
      <div>
        <h1 id="you-title">{progress.name || "Learner"}</h1>
        <div className="level-row">
          <strong>Level {level}</strong>
          <Bar value={xpIntoLevel(progress.xp)} max={100} label={`Level ${level} progress`} tone="blue thin" />
          <span className="muted small">{xpIntoLevel(progress.xp)}/100</span>
        </div>
      </div>

      <dl className="stats">
        <div>
          <dt>Day streak</dt>
          <dd className="c-gold">{activeStreak(progress, today)}</dd>
        </div>
        <div>
          <dt>Total XP</dt>
          <dd className="c-blue">{progress.xp}</dd>
        </div>
        <div>
          <dt>Lessons done</dt>
          <dd>{main + skills}</dd>
        </div>
        <div>
          <dt>Note accuracy</dt>
          <dd className="c-green">{accuracy.percent === null ? "–" : `${accuracy.percent}%`}</dd>
        </div>
      </dl>

      <div className="card">
        <h2>Last 7 days</h2>
        <Week progress={progress} today={today} />
        <p className="muted small">{streakMessage(progress, today)}</p>
      </div>

      <div className="card">
        <h2>Progress</h2>
        {[
          { label: "Main path", value: main, max: LESSONS.length },
          { label: "Skills", value: skills, max: SKILL_LESSONS.length },
        ].map((row) => (
          <div className="progress-row" key={row.label}>
            <div className="spread">
              <span>{row.label}</span>
              <span className="muted">
                {row.value} of {row.max}
              </span>
            </div>
            <Bar value={row.value} max={row.max} label={`${row.label} lessons completed`} />
          </div>
        ))}
      </div>

      <div className="card spread">
        <span id="sound-label" className="strong">
          Sound
        </span>
        <button className="switch" role="switch" aria-checked={progress.soundOn} aria-labelledby="sound-label" onClick={() => onSound(!progress.soundOn)}>
          <span className="knob" aria-hidden="true" />
          {progress.soundOn ? "On" : "Off"}
        </button>
      </div>

      <div>
        <div className="spread">
          <h2 className="section-title">Badges</h2>
          <span className="muted">
            {earned} of {BADGES.length}
          </span>
        </div>
        <ul className="badge-grid">
          {BADGES.map((badge) => {
            const has = progress.badges.includes(badge.id);
            return (
              <li className={`badge ${has ? "on" : "off"}`} key={badge.id}>
                <span className="badge-state">{has ? "✓ Earned" : "Locked"}</span>
                <strong>{badge.title}</strong>
                <span className="muted small">{badge.detail}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
