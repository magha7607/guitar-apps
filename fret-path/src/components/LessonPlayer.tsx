"use client";

import { useEffect, useRef, useState } from "react";
import { Fretboard, namedMark, type Mark } from "@/components/Fretboard";
import { Metronome } from "@/components/Metronome";
import { Bar, Modal, SaveError } from "@/components/ui";
import { clickFeedback, playMidi, playSteps, stopMetronome, stopPlayback } from "@/lib/audio";
import { expectedFindAll, nextLesson } from "@/lib/curriculum";
import type { Exercise, Highlight, Lesson, PracticeCard } from "@/lib/exercises";
import {
  BADGES,
  REVIEW_ID,
  XP_PER_ANSWER,
  activeStreak,
  dailyXpFor,
  levelForXp,
  plural,
  reviewNote,
  todayStamp,
  type Progress,
} from "@/lib/progress";
import { riffById, soundingName, stepMidis, tabLines, type Riff, type RiffNote } from "@/lib/riffs";
import { advanceStep, answerStep, findFretAnswers, referenceFor, startSession, type Answer, type Session } from "@/lib/session";
import type { SyncStatus } from "@/lib/sync";
import { midiAt, noteKey, type Position } from "@/lib/theory";

export type Commit = (change: (progress: Progress, today: string) => Partial<Progress>, gained: number) => void;

const riffOf = (lesson: Lesson): Riff | null => (lesson.id.endsWith("-learn") ? riffById(lesson.id.replace(/-learn$/, "")) : null);

function playQuestion(exercise: Exercise) {
  if (exercise.kind === "hear-note") {
    void playSteps([[referenceFor(exercise).midi], [midiAt(exercise.string, exercise.fret)]], 0.9);
  } else if (exercise.kind === "quiz" && exercise.audio) {
    const steps = exercise.audio.map((midi) => [midi]);
    void playSteps(exercise.together ? [...steps, exercise.audio] : steps, exercise.audio.length > 2 ? 0.4 : 0.75);
  }
}

const isListening = (exercise: Exercise) => exercise.kind === "hear-note" || (exercise.kind === "quiz" && Boolean(exercise.audio));

export function LessonPlayer({
  lesson,
  progress,
  sync,
  onCommit,
  onRetrySave,
  onSound,
  onClose,
  onOpen,
}: {
  lesson: Lesson;
  progress: Progress;
  sync: SyncStatus;
  onCommit: Commit;
  onRetrySave: () => void;
  onSound: (on: boolean) => void;
  onClose: () => void;
  onOpen: (lesson: Lesson) => void;
}) {
  const [session, setSession] = useState<Session>(() => startSession(lesson));
  const current = useRef(session);
  const start = useRef({ progress, goalMet: dailyXpFor(progress, todayStamp()) >= progress.dailyGoal });
  const [leaving, setLeaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const shell = useRef<HTMLDivElement>(null);
  const riff = riffOf(lesson);

  const step = session.steps[session.index];
  const finished = session.phase === "done" || session.phase === "failed";

  function set(next: Session) {
    current.current = next;
    setSession(next);
  }

  useEffect(
    () => () => {
      stopMetronome();
      stopPlayback();
    },
    [],
  );

  useEffect(() => {
    shell.current?.scrollTo({ top: 0 });
    shell.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    const now = current.current.steps[current.current.index];
    if (now) playQuestion(now.exercise);
    return stopPlayback;
  }, [session.index, attempt]);

  function answer(given: Answer) {
    const before = current.current;
    const after = answerStep(before, given);
    if (after === before || !after.result) return;
    set(after);
    const { correct, notes } = after.result;
    void clickFeedback(correct);
    if (before.steps[before.index].retry) return;
    if (!notes.length && !correct) return;
    onCommit((progress, today) => {
      const noteStats = { ...progress.noteStats };
      for (const note of notes) {
        const key = noteKey(note.position.string, note.position.fret);
        noteStats[key] = reviewNote(noteStats[key], note.correct, today);
      }
      return { noteStats };
    }, after.xp - before.xp);
  }

  function advance(from: number) {
    const before = current.current;
    if (before.index !== from) return;
    const after = advanceStep(before);
    if (after === before) return;
    stopMetronome();
    stopPlayback();
    set(after);
    if (after.phase === "done") {
      const keep = !lesson.free || lesson.id === REVIEW_ID;
      onCommit(
        (progress) => (keep ? { completedLessons: [...progress.completedLessons, lesson.id] } : {}),
        after.xp - before.xp,
      );
    }
  }

  function restart() {
    start.current = { progress, goalMet: dailyXpFor(progress, todayStamp()) >= progress.dailyGoal };
    set(startSession(lesson));
    setAttempt((n) => n + 1);
  }

  function close() {
    if (!finished && (session.answered > 0 || session.index > 0)) setLeaving(true);
    else onClose();
  }

  if (!step) return null;
  const today = todayStamp();
  const daily = dailyXpFor(progress, today);
  const earned = BADGES.filter((b) => progress.badges.includes(b.id) && !start.current.progress.badges.includes(b.id));
  const leveled = levelForXp(progress.xp) > levelForXp(start.current.progress.xp);
  const upcoming = lesson.free ? undefined : nextLesson(progress.completedLessons, lesson.id);
  const back = lesson.free ? "Back to practice" : "Back to the path";
  const done = session.index + (session.phase === "ask" ? 0 : 1);

  return (
    <div
      className="lesson"
      ref={shell}
      role="dialog"
      aria-modal="true"
      aria-label={lesson.title}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !finished && !leaving) close();
      }}
    >
      <div className="lesson-shell" inert={finished || leaving}>
        <div className="lesson-top">
          <button className="icon-btn" onClick={close} aria-label="Close lesson">
            <span aria-hidden="true">×</span>
          </button>
          <div className="grow">
            <div className="lesson-meta">
              <span>{lesson.title}</span>
              <span>
                {session.index + 1}/{session.steps.length}
              </span>
            </div>
            <Bar value={done} max={session.steps.length} label="Lesson progress" />
          </div>
          {session.hearts !== null && (
            <span className="pill red" role="img" aria-label={`${plural(session.hearts, "heart")} left`}>
              <span aria-hidden="true">♥ {session.hearts}</span>
            </span>
          )}
        </div>
        {sync === "error" && <SaveError onRetry={onRetrySave} />}
        <ExerciseView
          key={`${attempt}:${session.index}`}
          exercise={step.exercise}
          retry={step.retry}
          riff={riff}
          session={session}
          soundOn={progress.soundOn}
          onSound={onSound}
          onAnswer={answer}
          onAdvance={() => advance(session.index)}
        />
      </div>

      {leaving && (
        <Modal title="Leave this lesson?" onDismiss={() => setLeaving(false)}>
          <p>XP you earned so far is kept, but the lesson will start over next time.</p>
          <div className="stack">
            <button className="primary" onClick={() => setLeaving(false)}>
              Keep going
            </button>
            <button className="ghost" onClick={onClose}>
              Leave lesson
            </button>
          </div>
        </Modal>
      )}

      {session.phase === "done" && (
        <Modal title={lesson.free ? "Practice complete" : "Lesson complete"}>
          <dl className="summary">
            <div>
              <dt>XP earned</dt>
              <dd className="c-blue">+{session.xp}</dd>
            </div>
            {session.answered > 0 && (
              <div>
                <dt>First try</dt>
                <dd className="c-green">
                  {session.correct}/{session.answered}
                </dd>
              </div>
            )}
            <div>
              <dt>Streak</dt>
              <dd className="c-gold">{plural(activeStreak(progress, today), "day")}</dd>
            </div>
          </dl>
          <p>
            {daily >= progress.dailyGoal
              ? start.current.goalMet
                ? `Daily goal done. ${daily} XP today.`
                : "Daily goal reached. Your streak is safe for today."
              : `${progress.dailyGoal - daily} XP to go for today's goal.`}
          </p>
          {(leveled || earned.length > 0) && (
            <ul className="awards">
              {leveled && <li>You reached level {levelForXp(progress.xp)}</li>}
              {earned.map((badge) => (
                <li key={badge.id}>Badge earned: {badge.title}</li>
              ))}
            </ul>
          )}
          {sync === "error" ? <SaveError onRetry={onRetrySave} /> : <p className="muted small">{sync === "saving" ? "Saving…" : "Progress saved."}</p>}
          <div className="stack">
            {upcoming && (
              <button className="primary" onClick={() => onOpen(upcoming)}>
                Next: {upcoming.title}
              </button>
            )}
            <button className={upcoming ? "ghost" : "primary"} onClick={onClose}>
              {back}
            </button>
          </div>
        </Modal>
      )}
      {session.phase === "failed" && (
        <Modal title="Out of hearts">
          <p>
            You got {session.correct} of {session.answered} right. The {session.xp} XP you earned is yours to keep.
          </p>
          {sync === "error" && <SaveError onRetry={onRetrySave} />}
          <div className="stack">
            <button className="primary" onClick={restart}>
              Try again
            </button>
            <button className="ghost" onClick={onClose}>
              {back}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ExerciseView({
  exercise,
  retry,
  riff,
  session,
  soundOn,
  onSound,
  onAnswer,
  onAdvance,
}: {
  exercise: Exercise;
  retry: boolean;
  riff: Riff | null;
  session: Session;
  soundOn: boolean;
  onSound: (on: boolean) => void;
  onAnswer: (answer: Answer) => void;
  onAdvance: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [taps, setTaps] = useState<Position[]>([]);
  const next = useRef<HTMLButtonElement>(null);
  const asking = session.phase === "ask";
  const result = session.result;
  const choices = "choices" in exercise ? exercise.choices : null;

  useEffect(() => {
    if (result) next.current?.focus();
  }, [result]);

  function choose(choice: string) {
    if (!asking) return;
    setPicked(choice);
    onAnswer({ choice });
  }

  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    if (!choices || !asking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector(".celebrate")) return;
      const choice = choices[Number(event.key) - 1];
      if (/^[1-9]$/.test(event.key) && choice) chooseRef.current(choice);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choices, asking]);

  const outOfHearts = session.hearts !== null && session.hearts <= 0;

  return (
    <>
      <div className="exercise">
        {retry && <p className="tag">Second try · no hearts or XP</p>}
        <h1 className="prompt" tabIndex={-1}>
          {exercise.prompt}
        </h1>

        {exercise.kind === "practice" && <PracticeView card={exercise} riff={riff} soundOn={soundOn} />}

        {isListening(exercise) &&
          (soundOn ? (
            <div className="listen">
              <button className="ghost" onClick={() => playQuestion(exercise)}>
                <span aria-hidden="true">▶ </span>Play again
              </button>
              {exercise.kind === "hear-note" && <p className="muted">You hear two notes. The first is {referenceFor(exercise).label}. Name the second.</p>}
            </div>
          ) : (
            <div className="notice">
              <span>
                Sound is off.
                {exercise.kind === "hear-note" ? " Read the note from the fretboard, or turn sound on." : " Turn it on to hear this question."}
              </span>
              <button
                className="ghost compact"
                onClick={() => {
                  onSound(true);
                  playQuestion(exercise);
                }}
              >
                Turn sound on
              </button>
            </div>
          ))}

        {(exercise.kind === "name-note" || (exercise.kind === "hear-note" && (result || !soundOn))) && (
          <Fretboard
            fretMin={Math.max(0, Math.min(exercise.fret - 2, 11))}
            fretMax={Math.max(4, exercise.fret + 2)}
            marks={[
              result
                ? { string: exercise.string, fret: exercise.fret, tone: "good", label: exercise.answer.split("/")[0] }
                : { string: exercise.string, fret: exercise.fret, tone: "target" },
            ]}
          />
        )}

        {exercise.kind === "find-fret" && (
          <>
            <Fretboard
              fretMin={exercise.fretMin}
              fretMax={exercise.fretMax}
              activeStrings={[exercise.string]}
              marks={[
                ...(exercise.anchor ? [namedMark(exercise.anchor.string, exercise.anchor.fret, "hint", exercise.style)] : []),
                ...(result
                  ? result.correct
                    ? taps.map((t) => namedMark(t.string, t.fret, "good", exercise.style))
                    : [
                        ...taps.map((t) => ({ ...t, tone: "bad" as const })),
                        ...findFretAnswers(exercise).map((t) => namedMark(t.string, t.fret, "good", exercise.style)),
                      ]
                  : []),
              ]}
              onTap={
                asking
                  ? (string, fret) => {
                      setTaps([{ string, fret }]);
                      void playMidi(midiAt(string, fret), 0, 0.8);
                      onAnswer({ taps: [{ string, fret }] });
                    }
                  : undefined
              }
            />
          </>
        )}

        {exercise.kind === "find-all" && (
          <FindAll exercise={exercise} taps={taps} setTaps={setTaps} asking={asking} />
        )}

        {exercise.kind === "next-step" && <NextStep exercise={exercise} revealed={!asking} soundOn={soundOn} />}

        {exercise.kind === "quiz" && exercise.marks && exercise.frets && (
          <Fretboard fretMin={exercise.frets[0]} fretMax={exercise.frets[1]} marks={exercise.marks.map(toMark)} />
        )}

        {"choices" in exercise && (
          <div className={`choice-grid ${exercise.choices.some((c) => c.length > 12) ? "wide" : ""}`} role="group" aria-label="Answers">
            {exercise.choices.map((choice, i) => {
              const state = asking ? "" : choice === exercise.answer ? "good" : choice === picked ? "bad" : "idle";
              return (
                <button
                  key={choice}
                  className={`choice ${state}`}
                  data-choice={choice}
                  aria-disabled={!asking}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => choose(choice)}
                >
                  <span className="key" aria-hidden="true">
                    {state === "good" ? "✓" : state === "bad" ? "✕" : i + 1}
                  </span>
                  <span>{choice}</span>
                  {state === "good" && <span className="sr-only">, correct answer</span>}
                  {state === "bad" && <span className="sr-only">, your answer, incorrect</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className={`footer ${result ? (result.correct ? "good" : "bad") : exercise.kind === "practice" ? "inline" : ""}`}>
        <div role="status" aria-live="polite">
          {result && (
            <div className="feedback">
              <strong>
                {result.correct ? (retry ? "Got it this time." : `Nice. +${XP_PER_ANSWER} XP`) : "Not quite."}
                {!result.correct && !retry && session.hearts !== null && ` ${plural(session.hearts, "heart")} left.`}
              </strong>
              <p>{result.explain}</p>
              {!result.correct && !retry && !outOfHearts && <p className="small">You'll see this one again at the end.</p>}
            </div>
          )}
        </div>
        {result && (
          <button ref={next} className="primary" onClick={onAdvance}>
            Continue
          </button>
        )}
        {asking && exercise.kind === "practice" && (
          <button className="primary" onClick={onAdvance}>
            Continue
          </button>
        )}
        {asking && exercise.kind === "find-all" && (
          <button className="primary" disabled={!taps.length} onClick={() => onAnswer({ taps })}>
            {taps.length ? `Check ${plural(taps.length, "note")}` : "Check"}
          </button>
        )}
        {asking && exercise.kind === "find-fret" && <p className="muted center">Tap a fret on the highlighted string.</p>}
      </div>
    </>
  );
}

function toMark(mark: Highlight): Mark {
  return { string: mark.string, fret: mark.fret, label: mark.label, tone: mark.root ? "target" : "hint" };
}

function FindAll({
  exercise,
  taps,
  setTaps,
  asking,
}: {
  exercise: Extract<Exercise, { kind: "find-all" }>;
  taps: Position[];
  setTaps: (update: (taps: Position[]) => Position[]) => void;
  asking: boolean;
}) {
  const expected = expectedFindAll(exercise);
  const has = (list: Position[], p: Position) => list.some((q) => q.string === p.string && q.fret === p.fret);
  const marks: Mark[] = asking
    ? taps.map((t) => ({ ...t, tone: "target" }))
    : [
        ...expected.map((p) => namedMark(p.string, p.fret, has(taps, p) ? "good" : "missed", exercise.style)),
        ...taps.filter((t) => !has(expected, t)).map((t) => ({ ...t, tone: "bad" as const })),
      ];
  return (
    <>
      <p className="muted small">
        {asking
          ? "Select every match, then check. Tap a spot again to undo."
          : marks.some((m) => m.tone === "missed")
            ? "Dashed outlines show the spots you missed."
            : "Every spot found."}
      </p>
      <Fretboard
        fretMin={exercise.fretMin}
        fretMax={exercise.fretMax}
        marks={marks}
        activeStrings={exercise.strings}
        multi
        onTap={
          asking
            ? (string, fret) => setTaps((list) => (has(list, { string, fret }) ? list.filter((t) => !(t.string === string && t.fret === fret)) : [...list, { string, fret }]))
            : undefined
        }
      />
    </>
  );
}

function riffRange(riff: Riff): [number, number] {
  const frets = riff.notes.flatMap((n) => [n.fret, ...(n.chord ?? []).map((c) => c.fret)]);
  return [Math.max(0, Math.min(...frets) - 1), Math.min(15, Math.max(...frets) + 1)];
}

function riffMarks(note: RiffNote, riff: Riff, tone: Mark["tone"]): Mark[] {
  return [note, ...(note.chord ?? [])].map((p) => namedMark(p.string, p.fret, tone ?? "hint", "sharp", riff.tuningOffset));
}

function Tab({ riff, notes }: { riff: Riff; notes: RiffNote[] }) {
  return (
    <div className="tab" tabIndex={0} role="region" aria-label={`Tablature for ${riff.title}`}>
      <pre>{tabLines({ ...riff, notes }).join("\n")}</pre>
    </div>
  );
}

function usePlayer(steps: number[][], gap: number) {
  const [playing, setPlaying] = useState<number | null>(null);
  const active = playing !== null;
  return {
    playing,
    active,
    toggle: () => {
      if (active) {
        stopPlayback();
        setPlaying(null);
      } else {
        setPlaying(0);
        void playSteps(steps, gap, setPlaying);
      }
    },
  };
}

function NextStep({ exercise, revealed, soundOn }: { exercise: Extract<Exercise, { kind: "next-step" }>; revealed: boolean; soundOn: boolean }) {
  const riff = riffById(exercise.riffId);
  const shown = riff.notes.slice(0, exercise.index);
  const answer = riff.notes[exercise.index];
  const player = usePlayer(shown.map((n) => stepMidis(n, riff.tuningOffset)), 0.42);
  const [fretMin, fretMax] = riffRange(riff);
  const focus = revealed ? answer : shown[player.playing ?? shown.length - 1];
  return (
    <>
      {riff.tuningOffset !== 0 && (
        <p className="muted small">
          {riff.notes[0].label ? "Tuned a half step down. Chords are named by their shape." : "Tuned a half step down. Note names are the pitches you hear."}
        </p>
      )}
      <Tab riff={riff} notes={revealed ? [...shown, answer] : shown} />
      {soundOn && (
        <button className="ghost" onClick={player.toggle}>
          {player.active ? "Stop" : "Hear the notes so far"}
        </button>
      )}
      <Fretboard fretMin={fretMin} fretMax={fretMax} tuningOffset={riff.tuningOffset} marks={riffMarks(focus, riff, revealed ? "good" : "hint")} />
    </>
  );
}

function PracticeView({ card, riff, soundOn }: { card: PracticeCard; riff: Riff | null; soundOn: boolean }) {
  const [bpm, setBpm] = useState(card.bpm);
  const steps = riff ? riff.notes.map((n) => stepMidis(n, riff.tuningOffset)) : (card.demo ?? []);
  const chordsOnly = steps.length > 0 && steps.every((s) => s.length > 1);
  // Chords get two beats each; single notes move in eighths.
  const gap = chordsOnly ? 120 / bpm : 30 / bpm;
  const player = usePlayer(steps, Math.min(gap, 1.6));
  const base = card.marks.map(toMark);
  const now = player.playing;
  let marks = base;
  if (now !== null) {
    const lit: Mark[] = riff
      ? riffMarks(riff.notes[now], riff, "now")
      : base.filter((m) => steps[now]?.includes(midiAt(m.string, m.fret))).map((m) => ({ ...m, tone: "now" as const }));
    marks = [...base, ...lit];
  }
  const hasRoots = card.marks.some((m) => m.root);
  return (
    <>
      <p className="detail">{card.detail}</p>
      {riff && (
        <>
          <p className="muted small">{riff.tuningNote}</p>
          <Tab riff={riff} notes={riff.notes} />
          <ol className="steps" aria-label="Steps">
            {riff.notes.map((note, i) => (
              <li key={i} className={now === i ? "on" : ""}>
                {soundingName(note, riff.tuningOffset)}
              </li>
            ))}
          </ol>
        </>
      )}
      {steps.length > 0 && soundOn && (
        <button className="ghost" onClick={player.toggle}>
          {player.active ? "Stop" : riff ? "Play slowly" : "Hear an example"}
        </button>
      )}
      <Fretboard fretMin={card.frets[0]} fretMax={card.frets[1]} marks={marks} tuningOffset={riff?.tuningOffset ?? 0} />
      {hasRoots && card.marks.some((m) => m.label === "R" || m.label === "I") && <p className="muted small center legend">Blue marks the root.</p>}
      <Metronome bpm={bpm} onBpm={setBpm} initialSubdivision={card.subdivision} targetBpm={card.targetBpm} soundOn={soundOn} />
    </>
  );
}
