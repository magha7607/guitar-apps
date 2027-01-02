import { useEffect, useRef, useState } from "react";
import { playFeedback } from "../audio/engine";
import { micTuner, type MicStatus } from "../audio/mic";
import { midiFromFreq } from "../audio/pitch";
import { FilterSheet } from "../components/FilterSheet";
import { Fretboard, type Marks } from "../components/Fretboard";
import { Field, NeckOptionChips, PresetChips, StringRangeControls } from "../components/NeckControls";
import { Chip, ChipGroup, ShareButton } from "../components/ui";
import { usePrefs, useVibration } from "../hooks";
import { SHARPS, boundsOf, findFretCorrect, pickQuestion, spotsOnString, type Question } from "../music/theory";
import { PlayedNoteGate, focusWindow, fretText, intervalCorrect, pcFromKey, pickIntervalQuestion, soundingLabel, soundingPc, stringName, type IntervalQuestion } from "../music/training";
import { loadTunerPrefs } from "../music/tunings";
import { sessionShare } from "../share";
import { TRAIN_MODES, cellIndex, modeLabel, recordAnswer, recordSession, weakestCells, type TrainMode } from "../storage/progress";
import type { NeckViewProps } from "./ExploreView";

type Answer = { pc?: number; s?: number; f?: number; correct: boolean };
type Score = { asked: number; right: number; streak: number; best: number };
const ZERO: Score = { asked: 0, right: 0, streak: 0, best: 0 };

function haptic(enabled: boolean, ok: boolean) {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate(ok ? 12 : [8, 30, 8]);
}

export function TrainView({ store, setStore, orientation, play, sheet, setSheet, mobile, drill }: NeckViewProps & { mobile: boolean; drill?: boolean }) {
  const setPrefs = usePrefs(setStore);
  const { strings, range, spelling } = store.prefs;
  const shift = store.prefs.halfStepDown ? -1 : 0;
  const [weakOnly, setWeakOnly] = useState(Boolean(drill));
  const weak = weakestCells(store, 8);
  const drilling = weakOnly && weak.length > 0;

  const pick = (prev: Question | null): Question => {
    if (!drilling) return pickQuestion(strings, range, prev, store.misses);
    const pool = weak.filter((w) => !prev || w.s !== prev.s || w.f !== prev.f);
    const from = pool.length ? pool : weak;
    const w = from[Math.floor(Math.random() * from.length)];
    return { s: w.s, f: w.f };
  };

  const [mode, setMode] = useState<TrainMode>(() => {
    const last = store.lastPractice?.trainMode || "quiz";
    return drill && last === "interval" ? "quiz" : last;
  });
  const [q, setQ] = useState<Question>(() => pick(null));
  const [iq, setIq] = useState<IntervalQuestion>(() => pickIntervalQuestion(strings, range, null));
  const [ans, setAns] = useState<Answer | null>(null);
  const [score, setScore] = useState<Score>(ZERO);
  const [timed, setTimed] = useState(false);
  const [left, setLeft] = useState(60);
  const [ended, setEnded] = useState(false);
  const [fullNeck, setFullNeck] = useState(false);
  const [mic, setMic] = useState<MicStatus>("idle");
  const [vibe, vibrate] = useVibration();
  const sessionClock = useRef(Date.now());
  const gate = useRef(new PlayedNoteGate());
  const latest = useRef({ score, mode });
  latest.current = { score, mode };

  const label = (pc: number) => soundingLabel(pc, spelling, shift);
  const pcAt = (s: number, f: number) => soundingPc(s, f, shift);
  const name = (s: number) => stringName(s, shift);

  const save = (sc: Score, m: TrainMode) => {
    if (!sc.asked) return;
    const now = Date.now();
    const seconds = Math.max(1, Math.round((now - sessionClock.current) / 1000));
    sessionClock.current = now;
    setStore((prev) => recordSession(prev, { id: String(now), at: now, mode: m, asked: sc.asked, right: sc.right, bestStreak: sc.best, seconds }));
  };

  // Leaving the screen keeps the session in history.
  useEffect(() => () => save(latest.current.score, latest.current.mode), []);

  const next = (fresh = false) => {
    setQ(pick(fresh ? null : q));
    setIq(pickIntervalQuestion(strings, range, fresh ? null : iq));
    setAns(null);
    gate.current.arm();
  };

  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    next(true);
  }, [strings, range, mode, weakOnly]);

  const focusCell = mode === "interval" ? iq.root : q;
  const compact = mobile && orientation === "vertical";

  useEffect(() => {
    if (!(compact && fullNeck)) return;
    const shell = document.querySelector(".neck-shell.neck-scroll");
    const mark = document.querySelector(`[data-cell="${focusCell.s}-${focusCell.f}"]`);
    if (!(shell instanceof HTMLElement) || !mark) return;
    const id = window.setTimeout(() => {
      const a = shell.getBoundingClientRect();
      const b = mark.getBoundingClientRect();
      shell.scrollTop += b.top - a.top - a.height / 2 + b.height / 2;
    }, 40);
    return () => window.clearTimeout(id);
  }, [focusCell, fullNeck, compact]);

  const endSession = () => {
    save(score, mode);
    latest.current = { score: ZERO, mode };
    micTuner.stop();
    setMic("idle");
    setSheet(false);
    setEnded(true);
  };

  useEffect(() => {
    if (!timed || ended) return;
    const deadline = Date.now() + 60000;
    setLeft(60);
    const id = window.setInterval(() => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 250);
    return () => window.clearInterval(id);
  }, [timed, ended]);

  useEffect(() => {
    if (timed && !ended && left <= 0) endSession();
  }, [timed, left, ended]);

  const finish = (answer: Answer, cell: Question, heard: Question) => {
    setAns(answer);
    const streak = answer.correct ? score.streak + 1 : 0;
    setScore({ asked: score.asked + 1, right: score.right + (answer.correct ? 1 : 0), streak, best: Math.max(score.best, streak) });
    setStore((prev) => recordAnswer(prev, cellIndex(cell.s, cell.f), answer.correct, streak, mode));
    if (mode !== "play") play(heard.s, heard.f);
    if (store.prefs.sound) playFeedback(answer.correct);
    haptic(store.prefs.haptics, answer.correct);
    vibrate(heard.s, heard.f);
  };

  const answerNote = (pc: number) => {
    if (ans || ended) return;
    finish({ pc, correct: pcAt(q.s, q.f) === pc }, q, q);
  };

  const answerFret = (s: number, f: number) => {
    if (ans || ended) return;
    if (mode === "interval") {
      if (s === iq.root.s && f === iq.root.f) return play(s, f);
      const correct = intervalCorrect(iq, s, f);
      finish({ s, f, correct }, correct ? { s, f } : iq.answers[0], { s, f });
      return;
    }
    if (s !== q.s) return;
    const correct = findFretCorrect(q, s, f);
    finish({ s, f, correct }, correct ? { s, f } : q, { s, f });
  };

  const onPlayed = useRef(answerNote);
  onPlayed.current = answerNote;

  useEffect(() => {
    if (mode !== "play") return;
    const { a4 } = loadTunerPrefs();
    micTuner.onReading(
      (reading) => {
        const midi = gate.current.push(reading && !reading.held ? midiFromFreq(reading.frequency, a4) : null, performance.now());
        if (midi != null) onPlayed.current(((midi % 12) + 12) % 12);
      },
      () => setMic("idle"),
    );
    return () => {
      micTuner.stop();
      micTuner.onReading(null);
      setMic("idle");
    };
  }, [mode]);

  const startMic = async () => {
    gate.current.arm();
    setMic("starting");
    setMic(await micTuner.start());
  };

  useEffect(() => {
    if (!ans?.correct || !store.prefs.autoAdvance || ended) return;
    const id = window.setTimeout(() => next(), 900);
    return () => window.clearTimeout(id);
  }, [ans, store.prefs.autoAdvance, ended]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ended || sheet || document.querySelector(".sheet.open") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (ans) {
        const onControl = target?.closest?.("button, a, [role='button']") && !target.closest(".answer, .fret-cell");
        if ((e.key === "Enter" && !onControl) || e.key === "n" || e.key === "N") {
          e.preventDefault();
          next();
        }
        return;
      }
      if (mode !== "quiz") return;
      const pc = pcFromKey(e.key, e.shiftKey);
      if (pc != null) {
        e.preventDefault();
        answerNote(pc);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const changeMode = (m: TrainMode) => {
    if (m === mode) return;
    save(score, mode);
    setScore(ZERO);
    setAns(null);
    setMode(m);
  };

  const accuracy = score.asked ? Math.round((score.right / score.asked) * 100) : 0;

  if (ended) {
    return (
      <div className="panel results">
        <p className="kicker">Session results · {modeLabel(mode)}</p>
        <h1>{score.right} of {score.asked} correct</h1>
        <p className="stats">Accuracy {accuracy}% · Best streak this session {score.best} · All-time best {store.bestStreak}</p>
        <div className="chips">
          <button type="button" className="primary" onClick={() => { sessionClock.current = Date.now(); setEnded(false); setScore(ZERO); setLeft(60); next(true); }}>Practice again</button>
          {score.asked ? <ShareButton label="Share result" payload={() => sessionShare(score.right, score.asked, modeLabel(mode))} /> : null}
        </div>
      </div>
    );
  }

  const targetPc = pcAt(q.s, q.f);
  const marks: Marks = {};
  let prompt: string;
  let feedback: string;

  if (mode === "interval") {
    const { root, interval, answers } = iq;
    marks[`${root.s}-${root.f}`] = { kind: "root", label: "R" };
    prompt = `Find the ${interval.name} above ${label(pcAt(root.s, root.f))}.`;
    feedback = `Root on the ${name(root.s)} string, ${fretText(root.f)}. Tap the note ${interval.semis} half steps higher on another string.`;
    if (ans) {
      answers.forEach((a) => (marks[`${a.s}-${a.f}`] = { kind: "correct", label: interval.short }));
      const s = ans.s ?? 0;
      const f = ans.f ?? 0;
      if (ans.correct) marks[`${s}-${f}`] = { kind: "correct", label: interval.short };
      else marks[`${s}-${f}`] = { kind: "wrong", label: label(pcAt(s, f)) };
      const where = answers.map((a) => `${name(a.s)} string, ${fretText(a.f)}`).join(" or ");
      const goal = label(pcAt(answers[0].s, answers[0].f));
      feedback = ans.correct ? `Correct. That's ${goal}, the ${interval.name}.` : `Not quite. That's ${label(pcAt(s, f))}. ${goal} is on the ${where}.`;
    }
  } else if (mode === "reverse") {
    prompt = `Tap ${label(targetPc)} on the ${name(q.s)} string.`;
    feedback = "Only frets on the named string count.";
    if (ans) {
      const spots = spotsOnString(q);
      spots.forEach((f) => (marks[`${q.s}-${f}`] = { kind: "correct", label: label(targetPc) }));
      if (!ans.correct) marks[`${q.s}-${ans.f}`] = { kind: "wrong", label: label(pcAt(q.s, ans.f ?? 0)) };
      const where = spots.map((f) => (f === 0 ? "the open string" : `fret ${f}`)).join(" and ");
      feedback = ans.correct
        ? `Correct. ${label(targetPc)} is at ${where} on the ${name(q.s)} string.`
        : `Not quite. Fret ${ans.f} there is ${label(pcAt(q.s, ans.f ?? 0))}. ${label(targetPc)} is at ${where}.`;
    }
  } else {
    const place = `${name(q.s)} string, ${fretText(q.f)}`;
    prompt = mode === "play" ? `Play ${label(targetPc)} on the ${name(q.s)} string.` : `Which note is on the ${place}?`;
    feedback = mode === "play" ? "Play it on your guitar. Any octave counts." : mobile ? "Choose the note." : "Choose the note, or type A to G (Shift for sharp).";
    if (ans) {
      marks[`${q.s}-${q.f}`] = { kind: ans.correct ? "correct" : "wrong", label: label(targetPc) };
      feedback = ans.correct
        ? `Correct. ${place} is ${label(targetPc)}.`
        : `Not quite. You ${mode === "play" ? "played" : "picked"} ${label(ans.pc ?? 0)}. The answer is ${label(targetPc)}${mode === "play" ? `, at ${fretText(q.f)}` : ""}.`;
    }
  }

  const [lo, hi] = drilling && mode !== "interval" ? [0, 15] : boundsOf(range);
  // Find the fret hides the answer's position inside the window.
  const offset = mode === "reverse" ? (q.s * 7 + q.f * 3) % 6 : 2;
  const reach = [iq.root.f, ...iq.answers.map((a) => a.f)];
  const reachLo = Math.min(...reach);
  const reachSpan = Math.max(...reach) - reachLo + 1;
  const focused = !compact || fullNeck ? undefined : mode === "interval" ? focusWindow(reachLo, 0, 15, Math.max(6, reachSpan), Math.floor(Math.max(0, 6 - reachSpan) / 2)) : focusWindow(q.f, lo, hi, 6, offset);

  const sessionChips = (
    <>
      <NeckOptionChips store={store} setStore={setStore} />
      <Chip on={timed} onClick={() => { setLeft(60); setTimed((v) => !v); }}>Timed 60s</Chip>
      <Chip on={store.prefs.autoAdvance} onClick={() => setPrefs({ autoAdvance: !store.prefs.autoAdvance })}>Auto next</Chip>
      {weak.length ? <Chip on={drilling} onClick={() => setWeakOnly((v) => !v)}>Weak spots</Chip> : null}
      <Chip onClick={() => { setScore(ZERO); sessionClock.current = Date.now(); }}>Reset score</Chip>
      <Chip onClick={endSession}>End session</Chip>
    </>
  );
  const filters = (
    <>
      <Field label="Level"><ChipGroup label="Level"><PresetChips store={store} setStore={setStore} /></ChipGroup></Field>
      <StringRangeControls store={store} setStore={setStore} />
    </>
  );

  return (
    <>
      <div className="row neck-head">
        <div>
          <p className="kicker"><span className="mode-name">{modeLabel(mode)} · </span>{timed ? `${left}s left` : "Untimed"}{drilling && mode !== "interval" ? " · weak spots" : ""}</p>
          <h1>{prompt}</h1>
          <p className="stats">Score {score.right}/{score.asked} · {accuracy}% · Streak {score.streak} · Best {Math.max(store.bestStreak, score.best)}</p>
        </div>
        <div className="head-actions head-filter">
          <button type="button" className="chip sheet-toggle landscape-only" aria-expanded={sheet} aria-controls="filter-sheet" onClick={() => setSheet(!sheet)}>Filters</button>
        </div>
      </div>
      <div className="train-bar">
        <div className="modes" role="group" aria-label="Training mode">
          {TRAIN_MODES.map((m) => (
            <button key={m.id} type="button" className="mode" aria-pressed={mode === m.id} onClick={() => changeMode(m.id)}>{m.label}</button>
          ))}
          <PresetChips store={store} setStore={setStore} className="chip preset" />
        </div>
      </div>
      <div className="desktop-controls chips">
        {sessionChips}
        <button type="button" className="chip" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>Strings and frets</button>
      </div>
      <FilterSheet open={sheet} onApply={() => setSheet(false)}>
        <Field label="Session"><ChipGroup label="Session">{sessionChips}</ChipGroup></Field>
        {filters}
      </FilterSheet>
      {sheet ? <div className="desktop-controls">{filters}</div> : null}
      <div className={`neck-shell ${compact && fullNeck ? "neck-scroll" : ""}`}>
        <Fretboard
          orientation={orientation}
          frets={focused}
          spelling={spelling}
          shift={shift}
          showNotes="none"
          hideNames
          target={mode === "quiz" ? q : null}
          questionMark={mode === "quiz" && !ans}
          marks={marks}
          dimStrings={mode === "reverse" || mode === "play" ? [0, 1, 2, 3, 4, 5].map((s) => s === q.s) : null}
          range={mode === "interval" ? null : [lo, hi]}
          vibrating={vibe}
          onTap={(s, f) => {
            if (mode === "reverse" || mode === "interval") answerFret(s, f);
            else if (mode === "quiz") play(s, f);
          }}
        />
      </div>
      {mode === "quiz" ? (
        <div className="answers" role="group" aria-label="Answers">
          {SHARPS.map((nm, pc) => (
            <button
              key={nm}
              type="button"
              className={`answer ${ans && pc === targetPc ? "is-correct" : ""} ${ans && pc === ans.pc && !ans.correct ? "is-wrong" : ""}`}
              aria-disabled={ans ? true : undefined}
              onClick={() => answerNote(pc)}
            >
              {label(pc)}
            </button>
          ))}
        </div>
      ) : null}
      {mode === "play" ? (
        <div className="play-bar">
          {mic === "listening" ? (
            <>
              <span className="listening"><i aria-hidden="true" />Listening</span>
              <button type="button" className="quiet" onClick={() => { micTuner.stop(); setMic("idle"); }}>Stop listening</button>
            </>
          ) : (
            <button type="button" className="primary" disabled={mic === "starting"} onClick={() => void startMic()}>{mic === "starting" ? "Starting…" : "Start listening"}</button>
          )}
          {mic === "denied" || mic === "unavailable" ? (
            <p className="feedback" data-tone="bad" role="alert">{mic === "denied" ? "Microphone access is blocked. Allow it in your browser settings and try again." : "No microphone is available here."}</p>
          ) : null}
        </div>
      ) : null}
      <div className="feedback-row">
        <p className="feedback" role="status" data-tone={ans ? (ans.correct ? "good" : "bad") : ""}>{feedback}</p>
        <div className="head-actions">
          <button type="button" className="quiet sheet-toggle portrait-only" aria-expanded={sheet} aria-controls="filter-sheet" onClick={() => setSheet(!sheet)}>Filters</button>
          {compact ? <button type="button" className="quiet" aria-pressed={fullNeck} onClick={() => setFullNeck((v) => !v)}>{fullNeck ? "Zoom in" : "Full neck"}</button> : null}
          {ans ? <button type="button" className="primary" onClick={() => next()}>Next</button> : <button type="button" className="quiet" onClick={() => next()}>Skip</button>}
        </div>
      </div>
    </>
  );
}
