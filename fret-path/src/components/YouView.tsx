"use client";

import { useMemo } from "react";
import { Fretboard, type Mark, type Tone } from "@/components/Fretboard";
import type { Update } from "@/components/LessonPlayer";
import { WeekStrip, streakMessage } from "@/components/PathView";
import { Bar, plural } from "@/components/basics";
import { ShareButton } from "@/components/ui";
import { INTERMEDIATE_UNITS, UNITS } from "@/lib/curriculum";
import type { Unit } from "@/lib/exercises";
import {
  BADGES, DAILY_GOALS, XP_PER_LEVEL, activeStreak, addXp, levelForXp, masteryOf, stringMastery, xpIntoLevel, type Mastery, type Progress,
} from "@/lib/progress";
import { sharePayload } from "@/lib/share";
import { TEMPO_DRILLS } from "@/lib/tempo";
import { STRING_LABELS, parseNoteKey } from "@/lib/theory";

const MASTERY: Record<Exclude<Mastery, "new">, { tone: Tone; glyph: string; text: string }> = {
  strong: { tone: "good", glyph: "✓", text: "Strong" },
  learning: { tone: "hint", glyph: "•", text: "Learning" },
  weak: { tone: "bad", glyph: "!", text: "Needs work" },
};

export default function YouView({ progress, today, update }: { progress: Progress; today: string; update: Update }) {
  const streak = activeStreak(progress, today);
  const best = Math.max(progress.extras.bestStreak, progress.streak);
  const level = levelForXp(progress.xp);
  const marks: Mark[] = useMemo(() => Object.entries(progress.noteStats).flatMap(([key, stat]) => {
    const spot = parseNoteKey(key);
    const m = masteryOf(stat);
    return spot && spot.fret <= 12 && m !== "new" ? [{ ...spot, tone: MASTERY[m].tone, label: MASTERY[m].glyph }] : [];
  }), [progress.noteStats]);
  const perString = stringMastery(progress.noteStats);
  const tempos = TEMPO_DRILLS.filter((d) => progress.extras.tempos[d.id]);
  const earned = BADGES.filter((b) => progress.badges.includes(b.id)).length;
  const track = (units: Unit[]) => {
    const all = units.flatMap((u) => u.lessons);
    return { done: all.filter((l) => progress.completedLessons.includes(l.id)).length, total: all.length };
  };

  return (
    <div className="stack-lg">
      <h1 className="view-title">{progress.name || "Your progress"}</h1>

      <section className="card" aria-labelledby="streak-h">
        <h2 id="streak-h">{streak}-day streak</h2>
        <p className="muted small">Best: {plural(best, "day")}. {streakMessage(progress, today)}</p>
        <WeekStrip progress={progress} today={today} />
        <ShareButton label={streak > 0 ? "Share your streak" : "Share Fret Path"} payload={sharePayload({ streak, level })} />
      </section>

      <section className="card" aria-labelledby="prog-h">
        <h2 id="prog-h">Progress</h2>
        <dl className="tiles">
          <div><dt>Level</dt><dd>{level}</dd></div>
          <div><dt>Total XP</dt><dd>{progress.xp}</dd></div>
          <div><dt>Badges</dt><dd>{earned}/{BADGES.length}</dd></div>
        </dl>
        {[
          { label: "Next level", text: `${XP_PER_LEVEL - xpIntoLevel(progress.xp)} XP to go`, value: xpIntoLevel(progress.xp), max: XP_PER_LEVEL },
          ...([["Foundations", UNITS], ["Intermediate", INTERMEDIATE_UNITS]] as const).map(([label, units]) => {
            const t = track(units);
            return { label, text: `${t.done} of ${t.total} lessons`, value: t.done, max: t.total };
          }),
        ].map((r) => (
          <div key={r.label} className="meter">
            <div className="split small"><strong>{r.label}</strong><span className="muted">{r.text}</span></div>
            <Bar value={r.value} max={r.max} label={r.label} />
          </div>
        ))}
      </section>

      <section className="card" aria-labelledby="map-h">
        <h2 id="map-h">Fretboard map</h2>
        {marks.length === 0 ? (
          <p className="muted">Answer note questions in lessons and your strengths and weak spots will appear here.</p>
        ) : (
          <>
            <ul className="legend">
              {Object.values(MASTERY).map((m) => <li key={m.text}><span className={`swatch ${m.tone}`} aria-hidden="true">{m.glyph}</span>{m.text}</li>)}
            </ul>
            <Fretboard fretMin={0} fretMax={12} marks={marks} label="Fretboard mastery map" />
            <ul className="string-stats">
              {perString.map((s) => (
                <li key={s.string} className="split small">
                  <span>{STRING_LABELS[s.string]} string</span>
                  <span className="muted">{s.accuracy === null ? "Not practiced" : `${s.accuracy}% correct · ${plural(s.seen, "note")}`}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {tempos.length > 0 && (
        <section className="card" aria-labelledby="tempos-h">
          <h2 id="tempos-h">Best tempos</h2>
          <ul className="string-stats">
            {tempos.map((d) => <li key={d.id} className="split small"><span>{d.name}</span><strong>{progress.extras.tempos[d.id]} / {d.goal} BPM</strong></li>)}
          </ul>
        </section>
      )}

      <section className="card" aria-labelledby="set-h">
        <h2 id="set-h">Settings</h2>
        <div className="split setting">
          <span id="sound-l">Sound</span>
          <button role="switch" aria-checked={progress.soundOn} aria-labelledby="sound-l" className="switch"
            onClick={() => void update((p) => ({ ...p, soundOn: !p.soundOn }))}>
            <span className="knob" aria-hidden="true" />{progress.soundOn ? "On" : "Off"}
          </button>
        </div>
        <p id="goal-l" className="strong">Daily goal (XP)</p>
        <div className="toggles" role="group" aria-labelledby="goal-l">
          {DAILY_GOALS.map((g) => (
            <button key={g} aria-pressed={progress.dailyGoal === g} onClick={() => void update((p) => addXp({ ...p, dailyGoal: g }, 0, today))}>{g}</button>
          ))}
        </div>
      </section>

      <section aria-labelledby="badges-h">
        <h2 id="badges-h">Badges</h2>
        <ul className="badge-grid">
          {BADGES.map((b) => {
            const has = progress.badges.includes(b.id);
            return (
              <li className={`badge ${has ? "on" : ""}`} key={b.id}>
                <span className="badge-state">{has ? "✓ Earned" : "Locked"}</span>
                <strong>{b.title}</strong>
                <span className="muted small">{b.detail}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
