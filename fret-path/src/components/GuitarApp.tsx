"use client";

import { useEffect, useMemo, useState } from "react";
import { Fretboard, type Mark } from "@/components/Fretboard";
import {
  clickFeedback,
  playChord,
  playMidi,
  playMidis,
  setSoundOn,
  startMetronome,
  stopMetronome,
  unlockAudio,
} from "@/lib/audio";
import {
  UNITS,
  expectedFindAll,
  lessonUnlocked,
  type Exercise,
  type Lesson,
} from "@/lib/curriculum";
import {
  BADGES,
  emptyProgress,
  levelForXp,
  reviewNote,
  todayStamp,
  weakNotes,
  xpIntoLevel,
  type Progress,
} from "@/lib/progress";
import { riffById, soundingName, stepMidis, tabLines } from "@/lib/riffs";
import { STRING_LABELS, midiAt, noteKey, noteName, pitchClass } from "@/lib/theory";

type Tab = "path" | "practice" | "you";

export function GuitarApp() {
  const [progress, setProgress] = useState<Progress>(emptyProgress());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("path");
  const [lesson, setLesson] = useState<Lesson | null>(null);

  useEffect(() => {
    const unlock = () => {
      void unlockAudio();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js");
    }
    void fetch("/api/progress")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load progress");
        return (await response.json()) as Progress;
      })
      .then((data) => {
        setProgress(data);
        setSoundOn(data.soundOn);
        setReady(true);
      })
      .catch(() => {
        setError("Progress could not be loaded. Check the connection and reload.");
        setReady(true);
      });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  async function save(next: Progress) {
    setProgress(next);
    setSoundOn(next.soundOn);
    const response = await fetch("/api/progress", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...next, dailyDate: todayStamp() }),
    });
    if (!response.ok) {
      setError("Progress did not save. It will retry on the next answer.");
      return;
    }
    const saved = (await response.json()) as Progress;
    setProgress(saved);
    setError("");
  }

  if (!ready) {
    return (
      <main className="app">
        <p className="brand">Fret Path</p>
        <p className="muted">Loading your path…</p>
      </main>
    );
  }

  return (
    <>
      <main className="app">
        <header className="topbar">
          <div>
            <div className="brand">Fret Path</div>
            <div className="muted">{progress.name ? `Hi, ${progress.name}` : "Guitar practice"}</div>
          </div>
          <div className="statrow">
            <span className="pill gold">{progress.streak} day</span>
            <span className="pill blue">{progress.xp} XP</span>
          </div>
        </header>
        {progress.simulated && <p className="muted">Local preview uses a simulated sign-in.</p>}
        {error && <p className="feedback bad">{error}</p>}
        {tab === "path" && <PathView progress={progress} onOpen={setLesson} />}
        {tab === "practice" && (
          <PracticeView
            progress={progress}
            onStart={() =>
              setLesson({
                id: "review-session",
                title: "Weak notes",
                exercises: reviewExercises(progress),
              })
            }
          />
        )}
        {tab === "you" && <YouView progress={progress} onToggle={() => void save({ ...progress, soundOn: !progress.soundOn })} />}
      </main>
      <nav className="nav">
        <button className={tab === "path" ? "active" : ""} onClick={() => setTab("path")}>
          Path
        </button>
        <button className={tab === "practice" ? "active" : ""} onClick={() => setTab("practice")}>
          Practice
        </button>
        <button className={tab === "you" ? "active" : ""} onClick={() => setTab("you")}>
          You
        </button>
      </nav>
      {lesson && (
        <LessonPlayer
          lesson={lesson}
          progress={progress}
          onClose={() => setLesson(null)}
          onSave={save}
        />
      )}
    </>
  );
}

function PathView({ progress, onOpen }: { progress: Progress; onOpen: (lesson: Lesson) => void }) {
  return (
    <section className="path">
      <div className="card">
        <strong>Level {levelForXp(progress.xp)}</strong>
        <div className="bar" style={{ marginTop: 8 }}>
          <span style={{ width: `${xpIntoLevel(progress.xp)}%` }} />
        </div>
        <p className="muted">
          Today {progress.dailyDate === todayStamp() ? progress.dailyXp : 0} / {progress.dailyGoal} XP
        </p>
      </div>
      {UNITS.map((unit) => {
        const unlocked = progress.unlockedUnits.includes(unit.id) || unit.id === "low-e";
        return (
          <section className="unit" key={unit.id}>
            <h2>{unit.title}</h2>
            <p>{unit.subtitle}</p>
            <div className="nodes">
              {unit.lessons.map((lesson, index) => {
                const done = progress.completedLessons.includes(lesson.id);
                const open = unlocked && lessonUnlocked(lesson.id, progress.completedLessons);
                return (
                  <div className="node-wrap" key={lesson.id}>
                    <button
                      className={`node ${open ? "" : "locked"} ${done ? "done" : ""}`}
                      style={{ background: open ? unit.accent : undefined }}
                      disabled={!open}
                      onClick={() => onOpen(lesson)}
                      aria-label={`${lesson.title}${open ? "" : ", locked"}`}
                    >
                      {done ? "✓" : index + 1}
                    </button>
                    <div className="node-label">{lesson.title}</div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </section>
  );
}

function PracticeView({ progress, onStart }: { progress: Progress; onStart: () => void }) {
  const weak = weakNotes(progress.noteStats, todayStamp());
  return (
    <section>
      <div className="card">
        <h2>Review weak notes</h2>
        <p className="muted">
          Notes you miss come back here. A correct answer pushes the next review further out.
        </p>
        <p>{weak.length ? `${weak.length} notes are due.` : "No weak notes yet. Miss a few on the path and they will show up here."}</p>
        <button className="primary" onClick={onStart} disabled={weak.length === 0}>
          Start review
        </button>
      </div>
    </section>
  );
}

function YouView({ progress, onToggle }: { progress: Progress; onToggle: () => void }) {
  return (
    <section>
      <div className="card">
        <h2>{progress.name || "Learner"}</h2>
        <p className="muted">
          Level {levelForXp(progress.xp)} · {progress.xp} XP · {progress.streak}-day streak
        </p>
        <button className="ghost" onClick={onToggle}>
          Sound {progress.soundOn ? "on" : "off"}
        </button>
      </div>
      <div className="badge-grid">
        {BADGES.map((badge) => (
          <div className={`badge ${progress.badges.includes(badge.id) ? "" : "off"}`} key={badge.id}>
            <strong>{badge.title}</strong>
            <div className="muted">{badge.detail}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function reviewExercises(progress: Progress): Exercise[] {
  const keys = weakNotes(progress.noteStats, todayStamp()).slice(0, 12);
  const exercises: Exercise[] = keys.map((key) => {
    const [string, fret] = key.split(":").map(Number);
    const midi = midiAt(string, fret);
    const answer = noteName(midi, "sharp");
    return {
      kind: "name-note",
      prompt: `Review: name this note on the ${STRING_LABELS[string]} string.`,
      string,
      fret,
      choices: [answer, "C", "E", "G", "A"].filter((item, index, all) => all.indexOf(item) === index).slice(0, 4),
      answer,
      style: "sharp",
    };
  });
  while (exercises.length < 8 && exercises.length > 0) exercises.push(exercises[exercises.length % keys.length]);
  return exercises;
}

function LessonPlayer({
  lesson,
  progress,
  onClose,
  onSave,
}: {
  lesson: Lesson;
  progress: Progress;
  onClose: () => void;
  onSave: (progress: Progress) => Promise<void>;
}) {
  const [index, setIndex] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [correctCount, setCorrectCount] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [taps, setTaps] = useState<Mark[]>([]);
  const [status, setStatus] = useState<"ask" | "good" | "bad" | "done" | "failed">("ask");
  const [bpm, setBpm] = useState(lesson.exercises[0]?.kind === "practice" ? lesson.exercises[0].bpm : 72);
  const [beat, setBeat] = useState(0);
  const [running, setRunning] = useState(false);
  const exercise = lesson.exercises[index];
  const total = lesson.exercises.length;

  useEffect(() => () => stopMetronome(), []);

  useEffect(() => {
    if (!exercise) return;
    setPicked(null);
    setTaps([]);
    setStatus("ask");
    if (exercise.kind === "hear-note") void playMidi(midiAt(exercise.string, exercise.fret));
    if (exercise.kind === "practice") setBpm(exercise.bpm);
  }, [exercise]);

  const marks: Mark[] = useMemo(() => {
    if (!exercise) return [];
    if (exercise.kind === "name-note" || exercise.kind === "hear-note") {
      return [{ string: exercise.string, fret: exercise.fret, tone: status === "good" ? "good" : status === "bad" ? "bad" : "target" }];
    }
    if (exercise.kind === "practice") return exercise.marks.map((mark) => ({ ...mark, tone: "hint" as const }));
    if (exercise.kind === "next-step") {
      const riff = riffById(exercise.riffId);
      const note = riff.notes[exercise.index];
      return [{ string: note.string, fret: note.fret, tone: "target" }, ...(note.chord ?? []).map((part) => ({ ...part, tone: "hint" as const }))];
    }
    return taps;
  }, [exercise, status, taps]);

  async function finish(won: boolean, gained: number) {
    stopMetronome();
    setRunning(false);
    if (!won) {
      setStatus("failed");
      return;
    }
    const today = todayStamp();
    const dailyXp = (progress.dailyDate === today ? progress.dailyXp : 0) + gained;
    const completed = progress.completedLessons.includes(lesson.id)
      ? progress.completedLessons
      : [...progress.completedLessons, lesson.id];
    await onSave({
      ...progress,
      xp: progress.xp + gained,
      dailyXp,
      dailyDate: today,
      completedLessons: completed,
    });
    setStatus("done");
  }

  async function grade(correct: boolean, note?: { string: number; fret: number }) {
    void clickFeedback(correct);
    const today = todayStamp();
    let noteStats = progress.noteStats;
    if (note) {
      const key = noteKey(note.string, note.fret);
      noteStats = { ...noteStats, [key]: reviewNote(noteStats[key], correct, today) };
    }
    if (correct) {
      const gained = 10;
      const dailyXp = (progress.dailyDate === today ? progress.dailyXp : 0) + gained;
      setCorrectCount((count) => count + 1);
      setStatus("good");
      await onSave({ ...progress, xp: progress.xp + gained, dailyXp, dailyDate: today, noteStats });
    } else {
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      setStatus("bad");
      await onSave({ ...progress, noteStats });
      if (nextHearts <= 0) {
        window.setTimeout(() => setStatus("failed"), 700);
      }
    }
  }

  function advance() {
    if (index + 1 >= total) {
      void finish(true, 15 + correctCount);
      return;
    }
    setIndex((value) => value + 1);
  }

  if (!exercise) return null;

  return (
    <div className="lesson">
      <div className="lesson-shell">
        <div className="lesson-top">
          <button className="icon-btn" onClick={() => { stopMetronome(); onClose(); }} aria-label="Close lesson">
            ×
          </button>
          <div className="bar">
            <span style={{ width: `${(index / total) * 100}%` }} />
          </div>
          <span className="pill red" aria-label={`${hearts} hearts`}>{hearts} hearts</span>
        </div>
        <h1 className="prompt">{exercise.prompt}</h1>

        {exercise.kind === "practice" && (
          <>
            <p className="muted">{exercise.detail}</p>
            {lesson.id.includes("-learn") && <RiffPanel lessonId={lesson.id} bpm={bpm} />}
            <Fretboard fretMin={exercise.frets[0]} fretMax={exercise.frets[1]} marks={marks} />
            <Metronome bpm={bpm} setBpm={setBpm} beat={beat} running={running} setRunning={setRunning} setBeat={setBeat} />
            <button className="primary" onClick={() => { stopMetronome(); setRunning(false); advance(); }}>
              Continue
            </button>
          </>
        )}

        {(exercise.kind === "name-note" || exercise.kind === "hear-note") && (
          <>
            {exercise.kind === "name-note" && (
              <Fretboard fretMin={Math.max(0, exercise.fret - 3)} fretMax={Math.min(15, exercise.fret + 3)} marks={marks} />
            )}
            {exercise.kind === "hear-note" && (
              <button className="ghost" onClick={() => void playMidi(midiAt(exercise.string, exercise.fret))}>
                Play again
              </button>
            )}
            <ChoiceRow
              choices={exercise.choices}
              picked={picked}
              answer={exercise.answer}
              status={status}
              onPick={(choice) => {
                if (status !== "ask") return;
                setPicked(choice);
                void grade(choice === exercise.answer, { string: exercise.string, fret: exercise.fret });
              }}
            />
          </>
        )}

        {exercise.kind === "find-fret" && (
          <>
            <Fretboard
              fretMin={exercise.fretMin}
              fretMax={exercise.fretMax}
              marks={marks}
              activeStrings={[exercise.string]}
              onTap={(string, fret) => {
                if (status !== "ask" || string !== exercise.string) return;
                const correct = exercise.pitchClasses.includes(pitchClass(midiAt(string, fret)));
                setTaps([{ string, fret, tone: correct ? "good" : "bad" }]);
                void grade(correct, { string, fret });
              }}
            />
          </>
        )}

        {exercise.kind === "find-all" && (
          <>
            <Fretboard
              fretMin={exercise.fretMin}
              fretMax={exercise.fretMax}
              marks={marks}
              activeStrings={exercise.strings}
              onTap={(string, fret) => {
                if (status !== "ask") return;
                setTaps((current) => {
                  const exists = current.some((mark) => mark.string === string && mark.fret === fret);
                  if (exists) return current.filter((mark) => !(mark.string === string && mark.fret === fret));
                  return [...current, { string, fret, tone: "target" }];
                });
              }}
            />
            {status === "ask" && (
              <button
                className="primary"
                onClick={() => {
                  const expected = expectedFindAll(exercise);
                  const same =
                    expected.length === taps.length &&
                    expected.every((spot) => taps.some((tap) => tap.string === spot.string && tap.fret === spot.fret));
                  setTaps(
                    taps.map((tap) => ({
                      ...tap,
                      tone: expected.some((spot) => spot.string === tap.string && spot.fret === tap.fret) ? "good" : "bad",
                    })),
                  );
                  void grade(same, taps[0] ? { string: taps[0].string, fret: taps[0].fret } : undefined);
                }}
              >
                Check
              </button>
            )}
          </>
        )}

        {exercise.kind === "next-step" && (
          <NextStep exercise={exercise} picked={picked} status={status} onPick={(choice) => {
            if (status !== "ask") return;
            setPicked(choice);
            const riff = riffById(exercise.riffId);
            const note = riff.notes[exercise.index];
            void grade(choice === exercise.answer, { string: note.string, fret: note.fret });
          }} />
        )}

        {status === "good" && (
          <div className="feedback good">
            Nice. +10 XP
            <button className="primary" style={{ marginTop: 10 }} onClick={advance}>
              Continue
            </button>
          </div>
        )}
        {status === "bad" && hearts > 0 && (
          <div className="feedback bad">
            Not that one. {hearts} {hearts === 1 ? "heart" : "hearts"} left.
            <button className="primary" style={{ marginTop: 10 }} onClick={advance}>
              Continue
            </button>
          </div>
        )}
      </div>

      {status === "done" && (
        <div className="celebrate">
          <div className="card">
            <h2>Lesson complete</h2>
            <p>{correctCount} correct. Streak and XP are saved.</p>
            <button className="primary" onClick={onClose}>
              Back to the path
            </button>
          </div>
        </div>
      )}
      {status === "failed" && (
        <div className="celebrate">
          <div className="card">
            <h2>Out of hearts</h2>
            <p>Take a breath and try this lesson again. Your earlier XP is saved.</p>
            <button className="primary" onClick={onClose}>
              Back to the path
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ChoiceRow({
  choices,
  picked,
  answer,
  status,
  onPick,
}: {
  choices: string[];
  picked: string | null;
  answer: string;
  status: string;
  onPick: (choice: string) => void;
}) {
  return (
    <div className="choice-grid" style={{ marginTop: 12 }}>
      {choices.map((choice) => (
        <button
          key={choice}
          className={`choice ${status !== "ask" && choice === answer ? "good" : ""} ${status !== "ask" && choice === picked && choice !== answer ? "bad" : ""}`}
          onClick={() => onPick(choice)}
        >
          {choice}
        </button>
      ))}
    </div>
  );
}

function NextStep({
  exercise,
  picked,
  status,
  onPick,
}: {
  exercise: Extract<Exercise, { kind: "next-step" }>;
  picked: string | null;
  status: string;
  onPick: (choice: string) => void;
}) {
  const riff = riffById(exercise.riffId);
  const shown = riff.notes.slice(0, exercise.index);
  return (
    <>
      <p className="muted">{riff.tuningNote}</p>
      <pre className="tab">{tabLines({ ...riff, notes: shown }).join("\n")}</pre>
      <button
        className="ghost"
        onClick={() => {
          const midis = shown.flatMap((note) => stepMidis(note, riff.tuningOffset));
          void playMidis(midis, 0.42);
        }}
      >
        Hear the notes so far
      </button>
      <Fretboard
        fretMin={0}
        fretMax={15}
        tuningOffset={riff.tuningOffset}
        marks={shown.slice(-1).flatMap((note) => [
          { string: note.string, fret: note.fret, tone: "hint" as const },
          ...(note.chord ?? []).map((part) => ({ ...part, tone: "hint" as const })),
        ])}
      />
      <ChoiceRow choices={exercise.choices} picked={picked} answer={exercise.answer} status={status} onPick={onPick} />
    </>
  );
}

function RiffPanel({ lessonId, bpm }: { lessonId: string; bpm: number }) {
  const riff = riffById(lessonId.replace(/-learn$/, ""));
  return (
    <>
      <p className="muted">{riff.tuningNote}</p>
      <pre className="tab">{tabLines(riff).join("\n")}</pre>
      <button
        className="ghost"
        onClick={() => {
          const gap = 60 / bpm / 2;
          let whenNotes = riff.notes;
          void (async () => {
            for (const note of whenNotes) {
              const midis = stepMidis(note, riff.tuningOffset);
              if (midis.length > 1) await playChord(midis);
              else await playMidi(midis[0]);
              await new Promise((resolve) => setTimeout(resolve, gap * 1000));
            }
          })();
        }}
      >
        Play slowly
      </button>
      <p className="muted">
        {riff.notes.map((note) => soundingName(note, riff.tuningOffset)).join(" · ")}
      </p>
    </>
  );
}

function Metronome({
  bpm,
  setBpm,
  beat,
  running,
  setRunning,
  setBeat,
}: {
  bpm: number;
  setBpm: (bpm: number) => void;
  beat: number;
  running: boolean;
  setRunning: (running: boolean) => void;
  setBeat: (beat: number) => void;
}) {
  return (
    <div className="card">
      <div className="bpm-row">
        <button className="icon-btn" onClick={() => setBpm(Math.max(40, bpm - 4))} aria-label="Slower">
          −
        </button>
        <strong>{bpm} BPM</strong>
        <button className="icon-btn" onClick={() => setBpm(Math.min(160, bpm + 4))} aria-label="Faster">
          +
        </button>
      </div>
      <input
        type="range"
        min={40}
        max={160}
        value={bpm}
        onChange={(event) => setBpm(Number(event.target.value))}
        aria-label="Tempo"
      />
      <p className="muted">Beat {(beat % 4) + 1}</p>
      <button
        className="primary"
        onClick={() => {
          if (running) {
            stopMetronome();
            setRunning(false);
          } else {
            setRunning(true);
            void startMetronome(bpm, setBeat);
          }
        }}
      >
        {running ? "Stop click" : "Start click"}
      </button>
    </div>
  );
}

