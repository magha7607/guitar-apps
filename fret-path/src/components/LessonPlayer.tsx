"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Fretboard, type Mark } from "@/components/Fretboard";
import { Bar, plural } from "@/components/basics";
import { Metronome, PlayButton, ShareButton } from "@/components/ui";
import { clickFeedback, playMidi, stopMetronome, stopPlayback } from "@/lib/audio";
import { lessonAfter } from "@/lib/curriculum";
import { expectedFindAll, expectedFindFret, sameSpots, sequence, type Exercise, type Highlight, type Lesson, type Sound } from "@/lib/exercises";
import { fretWindow } from "@/lib/harmony";
import { PLACEMENT_PASS } from "@/lib/placement";
import {
  BADGES, XP_PER_ANSWER, activeStreak, addXp, completionBonus, dailyXpFor, levelForXp, reviewNote, todayStamp, type Progress,
} from "@/lib/progress";
import { riffById, soundingName, stepMidis, tabLines, type Riff, type RiffNote } from "@/lib/riffs";
import { HEARTS, MAX_RETRIES, adaptForSound, placementLesson, canRetry, explain, needsSound, scoredCount, statsFor, retryOf, usesHearts } from "@/lib/session";
import { sharePayload } from "@/lib/share";
import { midiAt, noteKey, noteName, pitchClass, type Spot } from "@/lib/theory";

export type Update = (change: (p: Progress) => Progress) => Promise<boolean>;

type Props = {
  lesson: Lesson;
  progress: Progress;
  guest?: boolean;
  saveFailed: boolean;
  onRetrySave: () => void;
  update: Update;
  onClose: () => void;
  onOpen: (lesson: Lesson) => void;
};

const hintMarks = (hints: Highlight[] = []): Mark[] => hints.map((h) => ({ ...h, tone: h.root ? "root" : "hint" }));

export default function LessonPlayer(props: Props) {
  const { progress, update, onClose, onOpen } = props;
  const [lesson] = useState(() => (props.lesson.mode === "placement" ? placementLesson(Date.now()) : props.lesson));
  const mode = lesson.mode ?? "lesson";
  const hearts = usesHearts(lesson);
  const [queue, setQueue] = useState<Exercise[]>(() => lesson.exercises.map((e) => adaptForSound(e, progress.soundOn)));
  const [index, setIndex] = useState(0);
  const [lives, setLives] = useState(HEARTS);
  const [correct, setCorrect] = useState(0);
  const [earned, setEarned] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [phase, setPhase] = useState<"play" | "done" | "failed" | "gate">(() => (!progress.soundOn && needsSound(lesson) ? "gate" : "play"));
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [start] = useState(() => ({ badges: progress.badges, level: levelForXp(progress.xp), goalMet: dailyXpFor(progress, todayStamp()) >= progress.dailyGoal }));
  const finished = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);

  const original = lesson.exercises.length;
  const scored = scoredCount(lesson);
  const isRetry = index >= original;
  const exercise = queue[index];

  useEffect(() => {
    root.current?.scrollTo(0, 0);
    resultTitle.current?.focus({ preventScroll: true });
  }, [index, phase]);
  useEffect(() => () => { stopMetronome(); stopPlayback(); }, []);

  function record(ok: boolean, taps: Spot[]) {
    void clickFeedback(ok);
    if (isRetry) return;
    const today = todayStamp();
    const stats = statsFor(exercise, ok, taps);
    if (ok) {
      setCorrect((c) => c + 1);
      setEarned((x) => x + XP_PER_ANSWER);
    } else {
      if (hearts) setLives((l) => l - 1);
      setMissed((m) => [...m, explain(exercise, taps)]);
      if (canRetry(lesson) && queue.length - original < MAX_RETRIES) setQueue((q) => [...q, retryOf(exercise, index + 7)]);
    }
    if (!ok && stats.length === 0) return;
    void update((p) => {
      const noteStats = { ...p.noteStats };
      for (const { spot, correct: hit } of stats) {
        const key = noteKey(spot.string, spot.fret);
        noteStats[key] = reviewNote(noteStats[key], hit, today);
      }
      const next = { ...p, noteStats };
      return ok ? addXp(next, XP_PER_ANSWER, today) : next;
    });
  }

  async function finish() {
    if (finished.current) return;
    finished.current = true;
    stopMetronome();
    stopPlayback();
    const passed = mode !== "placement" || correct >= PLACEMENT_PASS;
    const bonus = passed ? completionBonus(correct) : 0;
    setEarned((x) => x + bonus);
    setPhase("done");
    if (!passed) return;
    setSaving(true);
    await update((p) => {
      const next = addXp(p, bonus, todayStamp());
      if (mode === "placement") return { ...next, extras: { ...next.extras, placed: true } };
      if (mode === "drill" || next.completedLessons.includes(lesson.id)) return next;
      return { ...next, completedLessons: [...next.completedLessons, lesson.id] };
    });
    setSaving(false);
  }

  function advance() {
    if (hearts && lives <= 0) return setPhase("failed");
    if (index + 1 >= queue.length) return void finish();
    setIndex(index + 1);
  }

  function requestClose() {
    if (phase === "play" && (index > 0 || correct > 0 || missed.length > 0)) setConfirming(true);
    else onClose();
  }

  const backLabel = mode === "review" || mode === "drill" ? "Back to practice" : "Back to the path";
  const today = todayStamp();
  const accuracy = scored ? Math.round((correct / scored) * 100) : null;

  if (phase !== "play") {
    const passed = mode !== "placement" || correct >= PLACEMENT_PASS;
    const streak = activeStreak(progress, today);
    const daily = dailyXpFor(progress, today);
    const newBadges = BADGES.filter((b) => progress.badges.includes(b.id) && !start.badges.includes(b.id));
    const following = mode === "lesson" ? lessonAfter(lesson.id, progress.completedLessons, progress.extras.placed) : undefined;
    const title = phase === "gate" ? "This lesson needs sound" : phase === "failed" ? "Out of hearts" : mode === "placement" ? (passed ? "Placement passed" : "Not quite yet") : mode === "lesson" ? "Lesson complete" : "Practice complete";
    return (
      <div className="lesson" ref={root} role="dialog" aria-modal="true" aria-labelledby="result-title">
        <div className="lesson-shell result">
          <div className="result-body">
            <div className={`result-icon ${phase === "done" && passed ? "good" : ""}`} aria-hidden="true">{phase === "gate" ? "♪" : phase === "done" && passed ? "★" : "↻"}</div>
            <h1 id="result-title" tabIndex={-1} ref={resultTitle}>{title}</h1>
            <p className="muted">{lesson.title}</p>
            {phase === "gate" && <p>You'll answer by ear, so sound has to be on.</p>}
            {phase === "failed" && <p>Take a breath and try again.{earned > 0 ? ` You keep the ${earned} XP you earned.` : ""}</p>}
            {mode === "placement" && phase === "done" && (
              <p>{passed ? "Every lesson on the main path is now open." : `You need ${PLACEMENT_PASS} of ${scored} to skip ahead. Keep going on the path or try again later.`}</p>
            )}
            {phase === "done" && (
              <>
                <dl className="tiles">
                  <div><dt>XP earned</dt><dd>+{earned}</dd></div>
                  {accuracy !== null && <div><dt>Accuracy</dt><dd>{accuracy}%</dd></div>}
                  <div><dt>Streak</dt><dd>{plural(streak, "day")}</dd></div>
                </dl>
                <div className="card left">
                  <div className="split"><strong>Daily goal</strong><span>{daily} / {progress.dailyGoal} XP</span></div>
                  <Bar value={daily} max={progress.dailyGoal} label="Daily goal" tone="gold" />
                  <p className="small">
                    {daily >= progress.dailyGoal ? (start.goalMet ? "Today's goal is already done." : "Daily goal reached. Your streak is safe for today.") : `${progress.dailyGoal - daily} XP to go today.`}
                  </p>
                  {levelForXp(progress.xp) > start.level && <p className="small good-text"><strong>Level up! You're now level {levelForXp(progress.xp)}.</strong></p>}
                  {newBadges.map((b) => <p key={b.id} className="small good-text"><strong>New badge: {b.title}</strong></p>)}
                </div>
                <p className="muted small" role="status">{!passed || props.saveFailed ? "" : props.guest ? "Guest mode: this progress won't be saved." : saving ? "Saving…" : "Progress saved."}</p>
              </>
            )}
            {missed.length > 0 && (
              <details className="card left" open={phase === "failed"}>
                <summary>Review {missed.length} missed {missed.length === 1 ? "question" : "questions"}</summary>
                <ul className="misses">{missed.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </details>
            )}
          </div>
          <div className="dock stack">
            {props.saveFailed && <SaveError onRetry={props.onRetrySave} />}
            {phase === "gate" && <button className="primary" onClick={() => { void update((p) => ({ ...p, soundOn: true })); setPhase("play"); }}>Turn sound on</button>}
            {(phase === "failed" || (phase === "done" && !passed)) && <button className="primary" onClick={() => onOpen(lesson)}>Try again</button>}
            {phase === "done" && following && <button className="primary" onClick={() => onOpen(following)}>Next: {following.title}</button>}
            {phase === "done" && passed && <ShareButton label={mode === "lesson" ? "Share this win" : "Share"} payload={sharePayload({ lesson: lesson.title, accuracy, streak })} />}
            <button className={phase === "done" && passed && !following ? "primary" : "ghost wide"} onClick={onClose}>{backLabel}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="lesson" ref={root} role="dialog" aria-modal="true" aria-label={lesson.title}
      onKeyDown={(e) => { if (e.key === "Escape") { if (confirming) setConfirming(false); else requestClose(); } }}>
      <div className="lesson-shell" inert={confirming}>
        <div className="lesson-top">
          <button className="icon-btn" onClick={requestClose} aria-label="Close lesson">×</button>
          <div className="grow">
            <Bar value={index} max={queue.length} label="Lesson progress" />
            <div className="muted small step-count">{isRetry ? "Second try" : `${index + 1} of ${original}`}</div>
          </div>
          {hearts ? (
            <span className="pill red" role="img" aria-label={`${plural(lives, "heart")} left`}><span aria-hidden="true">♥</span> {lives}</span>
          ) : (
            <span className="pill blue">{correct} / {mode === "placement" ? PLACEMENT_PASS : scored}</span>
          )}
        </div>
        {props.saveFailed && <SaveError onRetry={props.onRetrySave} />}
        {mode === "placement" && index === 0 && <p className="note">Get {PLACEMENT_PASS} of {scored} right to open every lesson on the main path.</p>}
        <Step key={index} exercise={exercise} lesson={lesson} soundOn={progress.soundOn} isRetry={isRetry}
          livesLeft={hearts && !isRetry ? lives : null} last={index + 1 >= queue.length} onAnswer={record} onNext={advance} />
      </div>
      {confirming && (
        <div className="celebrate" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-text">
          <div className="card stack">
            <h2 id="leave-title">Leave this lesson?</h2>
            <p id="leave-text">You keep the XP you've earned, but you'll start over next time.</p>
            <button className="primary" autoFocus onClick={() => setConfirming(false)}>Keep going</button>
            <button className="ghost wide" onClick={onClose}>Leave lesson</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="feedback bad split" role="alert">
      <span>Your latest progress hasn't saved yet.</span>
      <button className="ghost" onClick={onRetry}>Retry</button>
    </div>
  );
}

function riffSound(riff: Riff, notes: RiffNote[], bpm: number): Sound[] {
  const gap = notes[0]?.chord ? (60 / bpm) * 2 : 60 / bpm / 2;
  return notes.map((n, i) => ({ midis: stepMidis(n, riff.tuningOffset), at: i * gap }));
}
const riffSpots = (n: RiffNote): Spot[] => [{ string: n.string, fret: n.fret }, ...(n.chord ?? [])];

function Step({ exercise, lesson, soundOn, isRetry, livesLeft, last, onAnswer, onNext }: {
  exercise: Exercise;
  lesson: Lesson;
  soundOn: boolean;
  isRetry: boolean;
  livesLeft: number | null;
  last: boolean;
  onAnswer: (ok: boolean, taps: Spot[]) => void;
  onNext: () => void;
}) {
  const [result, setResult] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [taps, setTaps] = useState<Spot[]>([]);
  const [bpm, setBpm] = useState(exercise.kind === "practice" ? exercise.bpm : 72);
  const [step, setStep] = useState<number | null>(null);
  const answered = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const done = result !== null;

  useEffect(() => {
    shownAt.current = performance.now();
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { if (done) nextBtn.current?.focus({ preventScroll: true }); }, [done]);

  const shownAt = useRef(0);
  // Ignore the tail of a double tap on the previous Continue button.
  const locked = () => answered.current || performance.now() - shownAt.current < 200;

  function grade(ok: boolean, chosen: Spot[] = []) {
    if (locked()) return;
    answered.current = true;
    setResult(ok);
    onAnswer(ok, chosen);
  }
  function choose(choice: string) {
    if (locked() || !("answer" in exercise)) return;
    setPicked(choice);
    grade(choice === exercise.answer);
  }

  useEffect(() => {
    if (!("choices" in exercise) || done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=alertdialog]")) return;
      const choice = exercise.choices[Number(e.key) - 1];
      if (/^[1-9]$/.test(e.key) && choice) choose(choice);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tone = result === null ? "target" : result ? "good" : "bad";
  let body: ReactNode = null;
  let action: ReactNode = null;

  if (exercise.kind === "practice") {
    const riff = lesson.id.endsWith("-learn") ? riffById(lesson.id.replace(/-learn$/, "")) : null;
    const active = riff && step !== null ? riff.notes[step] : null;
    const marks: Mark[] = active ? riffSpots(active).map((s) => ({ ...s, tone: "target" })) : hintMarks(exercise.marks);
    body = (
      <>
        <p className="detail">{exercise.detail}</p>
        {riff && (
          <>
            <p className="muted small">{riff.tuningNote}</p>
            <Tab riff={riff} />
            <PlayButton sound={riffSound(riff, riff.notes, bpm)} label="Play slowly" soundOn={soundOn} onStep={setStep} />
            <ol className="chips" aria-label="Notes in order">
              {riff.notes.map((n, i) => <li key={i} className={step === i ? "on" : ""}>{soundingName(n, riff.tuningOffset)}</li>)}
            </ol>
          </>
        )}
        <Fretboard fretMin={exercise.frets[0]} fretMax={exercise.frets[1]} marks={marks} showNames tuningOffset={riff?.tuningOffset ?? 0} />
        {exercise.sound && <PlayButton sound={exercise.sound} label="Hear it" soundOn={soundOn} />}
        <Metronome bpm={bpm} setBpm={setBpm} />
      </>
    );
    action = <button className="primary" onClick={onNext}>{last ? "Finish" : "Continue"}</button>;
  } else if (exercise.kind === "name-note" || exercise.kind === "hear-note") {
    const [a, b] = fretWindow([exercise], 2);
    body = (
      <>
        {exercise.kind === "hear-note" && (
          <PlayButton autoPlay soundOn={soundOn} label="Play again" sound={sequence([midiAt(exercise.string, 0), midiAt(exercise.string, exercise.fret)], 0.8)} />
        )}
        {(exercise.kind === "name-note" || done) && (
          <Fretboard fretMin={a} fretMax={b} marks={[{ string: exercise.string, fret: exercise.fret, tone, label: done ? noteName(midiAt(exercise.string, exercise.fret)) : undefined }]} />
        )}
      </>
    );
  } else if (exercise.kind === "find-fret") {
    const expected = expectedFindFret(exercise);
    const marks: Mark[] = [
      ...hintMarks(exercise.hints),
      ...(done && !result ? expected.map((s) => ({ ...s, tone: "missed" as const, label: noteName(midiAt(s.string, s.fret)) })) : []),
      ...taps.map((s) => ({ ...s, tone: tone as Mark["tone"], label: noteName(midiAt(s.string, s.fret)) })),
    ];
    body = (
      <Fretboard fretMin={exercise.fretMin} fretMax={exercise.fretMax} marks={marks} activeStrings={[exercise.string]}
        onTap={done ? undefined : (string, fret) => {
          const spot = { string, fret };
          const ok = exercise.pitchClasses.includes(pitchClass(midiAt(string, fret)));
          setTaps([spot]);
          if (ok) void playMidi(midiAt(string, fret));
          grade(ok, [spot]);
        }} />
    );
  } else if (exercise.kind === "find-all") {
    const expected = expectedFindAll(exercise);
    const has = (list: Spot[], s: Spot) => list.some((t) => t.string === s.string && t.fret === s.fret);
    const marks: Mark[] = [
      ...hintMarks(exercise.hints),
      ...taps.map((s) => ({ ...s, tone: (!done ? "target" : has(expected, s) ? "good" : "bad") as Mark["tone"], label: done ? noteName(midiAt(s.string, s.fret)) : undefined })),
      ...(done ? expected.filter((s) => !has(taps, s)).map((s) => ({ ...s, tone: "missed" as const, label: noteName(midiAt(s.string, s.fret)) })) : []),
    ];
    body = (
      <Fretboard fretMin={exercise.fretMin} fretMax={exercise.fretMax} marks={marks} activeStrings={exercise.strings} selectable
        onTap={done ? undefined : (string, fret) => {
          void playMidi(midiAt(string, fret), 0, 0.6);
          setTaps((cur) => (has(cur, { string, fret }) ? cur.filter((t) => !(t.string === string && t.fret === fret)) : [...cur, { string, fret }]));
        }} />
    );
    action = <button className="primary" disabled={taps.length === 0} onClick={() => grade(sameSpots(expected, taps), taps)}>
      {taps.length ? `Check (${taps.length} selected)` : "Select notes to check"}
    </button>;
  } else if (exercise.kind === "quiz") {
    body = (
      <>
        {exercise.sound && <PlayButton autoPlay soundOn={soundOn} label="Play again" sound={exercise.sound} />}
        {exercise.marks && exercise.frets && (
          <Fretboard fretMin={exercise.frets[0]} fretMax={exercise.frets[1]}
            marks={exercise.marks.map((m) => (m.root ? { ...m, tone: "root" } : { ...m, tone, label: done ? noteName(midiAt(m.string, m.fret)) : undefined }))} />
        )}
      </>
    );
  } else if (exercise.kind === "next-step") {
    const riff = riffById(exercise.riffId);
    const shown = riff.notes.slice(0, exercise.index);
    const note = riff.notes[exercise.index];
    const [a, b] = fretWindow(riff.notes.flatMap(riffSpots));
    body = (
      <>
        {riff.tuningOffset !== 0 && <p className="muted small">{note.chord ? "Tuned a half step down. Chords are named by their shape." : "Tuned a half step down. Notes are named as they sound."}</p>}
        <Tab riff={{ ...riff, notes: done ? [...shown, note] : shown }} />
        <PlayButton sound={riffSound(riff, shown, riff.bpm)} label="Hear the notes so far" soundOn={soundOn} />
        <Fretboard fretMin={a} fretMax={b} tuningOffset={riff.tuningOffset} showNames
          marks={[...hintMarks(riffSpots(shown[shown.length - 1])), ...(done ? riffSpots(note).map((s) => ({ ...s, tone: tone as Mark["tone"] })) : [])]} />
      </>
    );
  }

  const choices = "choices" in exercise ? exercise : null;
  return (
    <>
      <div className="step-body">
        {isRetry && <p className="tag">One more try. This one doesn't affect your score.</p>}
        <h1 className="prompt" tabIndex={-1} ref={heading}>{exercise.prompt}</h1>
        {body}
      </div>
      <div className={`dock ${done ? (result ? "good" : "bad") : ""}`}>
        {choices && (
          <div className={`choice-grid ${choices.choices.some((c) => c.length > 9) ? "long" : ""}`} role="group" aria-label="Answers">
            {choices.choices.map((c, i) => {
              const state = !done ? "" : c === choices.answer ? "good" : c === picked ? "bad" : "faded";
              return (
                <button key={c} className={`choice ${state}`} aria-disabled={done} aria-keyshortcuts={String(i + 1)} onClick={() => choose(c)}>
                  {state === "good" && <span aria-hidden="true">✓ </span>}
                  {state === "bad" && <span aria-hidden="true">✕ </span>}
                  {c}
                  {state === "good" && <span className="sr-only">, correct answer</span>}
                  {state === "bad" && <span className="sr-only">, your answer</span>}
                </button>
              );
            })}
          </div>
        )}
        <div role="status" aria-live="polite">
          {done && (
            <div className="verdict">
              <strong>{result ? (isRetry ? "✓ Got it this time." : `✓ Nice. +${XP_PER_ANSWER} XP`) : "✕ Not quite."}</strong>
              {!result && livesLeft !== null && <span className="small"> {livesLeft > 0 ? `${plural(livesLeft, "heart")} left.` : "No hearts left."}</span>}
              <p>{explain(exercise, taps)}</p>
            </div>
          )}
        </div>
        {done ? <button ref={nextBtn} className="primary" onClick={onNext}>{last || livesLeft === 0 ? "See results" : "Continue"}</button> : action}
      </div>
    </>
  );
}

function Tab({ riff }: { riff: Riff }) {
  return <pre className="tab" tabIndex={0} aria-label={`Tablature for ${riff.title}`}>{tabLines(riff).join("\n")}</pre>;
}
