import { useEffect, useRef, useState } from "react";
import { setPrefs, useVibration, type Orientation, type SetStore } from "../app/hooks";
import { playFeedback } from "../audio/engine";
import { ALL_STRINGS, Chip, ChipGroup, LOW_STRINGS, SpellingChip, StringRangeControls, sameStrings } from "../components/Controls";
import { FilterSheet } from "../components/FilterSheet";
import { Fretboard, type Marks } from "../components/Fretboard";
import { SHARPS, STRING_NAMES, boundsOf, findFretCorrect, noteLabel, pcOf, pickQuestion, spotsOnString, type Question, type RangeId } from "../music/theory";
import { EMPTY_SCORE, accuracyOf, focusWindow, pickFrom, pitchForKey, scoreAnswer, secondsLeft, type Answer, type TrainMode } from "../music/training";
import { recordAnswer, recordSession, weakestCells, type Store } from "../storage/progress";

const PRESETS: { label: string; strings: boolean[]; range: RangeId }[] = [
  { label: "Beginner", strings: LOW_STRINGS, range: "0-5" },
  { label: "Intermediate", strings: ALL_STRINGS, range: "0-12" },
  { label: "Full neck", strings: ALL_STRINGS, range: "0-15" },
];

function haptic(enabled: boolean, ok: boolean) {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate(ok ? 12 : [8, 30, 8]);
}

const randomOffset = () => Math.floor(Math.random() * 6);

export function TrainView({ store, setStore, orientation, play, mobile, drillWeak }: {
  store: Store;
  setStore: SetStore;
  orientation: Orientation;
  play: (s: number, f: number) => void;
  mobile: boolean;
  drillWeak?: boolean;
}) {
  const { prefs } = store;
  const [mode, setMode] = useState<TrainMode>(store.lastPractice?.trainMode || "quiz");
  const [pool, setPool] = useState<Question[] | null>(() => {
    const weak = drillWeak ? weakestCells(store, 8).map(({ s, f }) => ({ s, f })) : [];
    return weak.length ? weak : null;
  });
  const draw = (prev: Question | null, from = pool) => (from ? pickFrom(from, prev) : pickQuestion(prefs.strings, prefs.range, prev, store.misses));
  const [q, setQ] = useState<Question>(() => draw(null));
  const [offset, setOffset] = useState(randomOffset);
  const [ans, setAns] = useState<Answer | null>(null);
  const [score, setScore] = useState(EMPTY_SCORE);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [timed, setTimed] = useState(false);
  const [left, setLeft] = useState(60);
  const [ended, setEnded] = useState(false);
  const [fullNeck, setFullNeck] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [autoNext, setAutoNext] = useState(false);
  const [vibe, vibrate] = useVibration();
  const sessionClock = useRef(Date.now());
  const answered = useRef(false);
  const shellRef = useRef<HTMLDivElement | null>(null);

  const ask = (question: Question) => {
    answered.current = false;
    setQ(question);
    setOffset(randomOffset());
    setAns(null);
  };
  const next = () => ask(draw(q));

  const filterKey = `${prefs.strings.join()}|${prefs.range}`;
  const lastFilter = useRef(filterKey);
  useEffect(() => {
    if (lastFilter.current === filterKey) return;
    lastFilter.current = filterKey;
    setPool(null);
    ask(draw(null, null));
  });

  const range: RangeId = pool ? "0-15" : prefs.range;
  const canFocus = mobile && orientation === "vertical";
  const scrolling = canFocus && fullNeck;

  useEffect(() => {
    if (!scrolling) return;
    const shell = shellRef.current;
    const mark = shell?.querySelector(`[data-cell="${q.s}-${q.f}"]`);
    if (!shell || !mark) return;
    const id = window.setTimeout(() => {
      const shellBox = shell.getBoundingClientRect();
      const markBox = mark.getBoundingClientRect();
      shell.scrollTop += markBox.top - shellBox.top - shellBox.height / 2 + markBox.height / 2;
    }, 40);
    return () => window.clearTimeout(id);
  }, [q, scrolling]);

  const endSession = () => {
    setEnded(true);
    setSheet(false);
    setDeadline(null);
    const now = Date.now();
    const session = { id: String(now), at: now, mode, asked: score.asked, right: score.right, bestStreak: score.best, seconds: Math.max(1, Math.round((now - sessionClock.current) / 1000)) };
    setStore((prev) => recordSession(prev, session));
  };
  const endRef = useRef(endSession);
  endRef.current = endSession;

  useEffect(() => {
    if (deadline == null) return;
    const tick = () => {
      const remaining = secondsLeft(deadline, Date.now());
      setLeft(remaining);
      if (remaining <= 0) endRef.current();
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadline]);

  const restart = (withTimer: boolean) => {
    sessionClock.current = Date.now();
    setScore(EMPTY_SCORE);
    setEnded(false);
    setLeft(60);
    setTimed(withTimer);
    setDeadline(withTimer ? Date.now() + 60000 : null);
    next();
  };

  const finish = (answer: Answer) => {
    if (answered.current) return;
    answered.current = true;
    const { correct } = answer;
    setAns(answer);
    setScore(scoreAnswer(score, correct));
    setStore((prev) => recordAnswer(prev, q.s, q.f, correct, score.streak + 1, mode));
    const heard = answer.fret ?? q.f;
    play(q.s, heard);
    if (prefs.sound) playFeedback(correct);
    haptic(prefs.haptics, correct);
    vibrate(q.s, heard);
  };

  const answerNote = (pc: number) => {
    if (ans || ended) return;
    finish({ pc, correct: pcOf(q.s, q.f) === pc });
  };

  const answerFret = (s: number, f: number) => {
    if (ans || ended || s !== q.s) return;
    finish({ fret: f, correct: findFretCorrect(q, s, f) });
  };

  const advance = useRef(next);
  advance.current = next;
  useEffect(() => {
    if (!autoNext || !ans?.correct || ended) return;
    const id = window.setTimeout(() => advance.current(), 700);
    return () => window.clearTimeout(id);
  }, [autoNext, ans, ended]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ended || e.repeat) return;
      if (sheet && document.querySelector<HTMLElement>("#filter-sheet")?.offsetParent) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select")) return;
      if (ans && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "Enter" || e.key === "n" || e.key === "N")) {
        // Let Enter activate any other focused control.
        if (e.key === "Enter" && target?.closest("button, a, summary") && !target.closest(".answer")) return;
        e.preventDefault();
        next();
        return;
      }
      if (ans || mode !== "quiz") return;
      const pc = pitchForKey(e);
      if (pc != null) {
        e.preventDefault();
        answerNote(pc);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const accuracy = accuracyOf(score);

  if (ended) {
    return (
      <div className="panel results">
        <p className="kicker">Session results</p>
        <h1>{score.asked ? `${score.right} of ${score.asked} correct` : "No answers this round"}</h1>
        <p className="stats">{score.asked ? `Accuracy ${accuracy}% · Best streak ${score.best} · Saved to Progress` : "Answer at least one question to save a session."}</p>
        <div className="chips">
          <button type="button" className="primary" autoFocus onClick={() => restart(timed)}>Practice again</button>
          <a className="quiet link-btn" href="#/progress">See progress</a>
        </div>
      </div>
    );
  }

  const name = noteLabel(pcOf(q.s, q.f), prefs.spelling);
  const marks: Marks = {};
  if (ans && mode === "quiz") {
    marks[`${q.s}-${q.f}`] = { kind: ans.correct ? "correct" : "wrong", label: name };
  }
  if (ans && mode === "reverse") {
    spotsOnString(q).forEach((f) => {
      marks[`${q.s}-${f}`] = { kind: "correct", label: name };
    });
    if (!ans.correct && ans.fret != null) {
      marks[`${q.s}-${ans.fret}`] = { kind: "wrong", label: noteLabel(pcOf(q.s, ans.fret), prefs.spelling) };
    }
  }

  const focused = canFocus && !fullNeck ? focusWindow(q.f, range, mode === "reverse" ? offset : 2) : undefined;
  const prompt = mode === "quiz"
    ? q.f === 0 ? `Which note is the open ${STRING_NAMES[q.s]} string?` : `Which note is on the ${STRING_NAMES[q.s]} string, fret ${q.f}?`
    : `Tap ${name} on the ${STRING_NAMES[q.s]} string.`;

  let feedback = mode === "quiz"
    ? mobile ? "Choose the note. The marked fret stays in view." : "Choose the note, or type A to G. Hold Shift for a sharp."
    : "Only frets on the named string count.";
  if (ans) {
    if (mode === "quiz") {
      feedback = ans.correct
        ? `Correct. ${q.f === 0 ? `The open ${STRING_NAMES[q.s]} string` : `${STRING_NAMES[q.s]} string, fret ${q.f}`} is ${name}.`
        : `Not quite. You picked ${noteLabel(ans.pc ?? 0, prefs.spelling)}. The answer is ${name}.`;
    } else {
      const spots = spotsOnString(q).map((f) => (f === 0 ? "the open string" : `fret ${f}`)).join(" and ");
      feedback = ans.correct
        ? `Correct. ${name} is at ${spots} on the ${STRING_NAMES[q.s]} string.`
        : `Not quite. ${ans.fret === 0 ? "The open string" : `Fret ${ans.fret} there`} is ${noteLabel(pcOf(q.s, ans.fret ?? 0), prefs.spelling)}. ${name} is at ${spots}.`;
    }
  }

  const presets = (className: string) => PRESETS.map((p) => (
    <Chip key={p.label} className={className} on={!pool && prefs.range === p.range && sameStrings(prefs.strings, p.strings)} onClick={() => {
      setPrefs(setStore, { strings: [...p.strings], range: p.range });
      if (pool) {
        setPool(null);
        ask(draw(null, null));
      }
    }}>{p.label}</Chip>
  ));

  const weak = weakestCells(store, 8);
  const sessionControls = (
    <>
      <SpellingChip store={store} setStore={setStore} />
      <Chip on={timed} onClick={() => {
        if (timed) {
          setTimed(false);
          setDeadline(null);
        } else {
          setSheet(false);
          restart(true);
        }
      }}>Timed 60s</Chip>
      <Chip on={autoNext} onClick={() => setAutoNext((v) => !v)}>Auto next</Chip>
      {weak.length ? (
        <Chip on={pool != null} onClick={() => {
          const from = pool ? null : weak.map(({ s, f }) => ({ s, f }));
          setPool(from);
          ask(draw(null, from));
        }}>Weak spots</Chip>
      ) : null}
      <Chip onClick={() => restart(timed)}>Reset score</Chip>
      <Chip onClick={endSession}>End session</Chip>
    </>
  );

  const chooseMode = (m: TrainMode) => {
    if (m === mode) return;
    setMode(m);
    next();
  };

  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">{pool ? "Weak spots" : mode === "quiz" ? "Name the note" : "Find the fret"} · {timed ? `${left}s` : "untimed"}</p>
          <h1>{prompt}</h1>
        </div>
        <p className="stats train-stats">Score {score.right}/{score.asked} · Accuracy {accuracy}% · Streak {score.streak} · Best {Math.max(score.best, store.bestStreak)}</p>
      </div>
      <div className="train-bar">
        <div className="modes" role="group" aria-label="Training mode">
          <Chip className="mode" on={mode === "quiz"} onClick={() => chooseMode("quiz")}>Name the note</Chip>
          <Chip className="mode" on={mode === "reverse"} onClick={() => chooseMode("reverse")}>Find the fret</Chip>
          {presets("chip preset")}
        </div>
        <button type="button" className="chip sheet-toggle" aria-haspopup="dialog" aria-expanded={sheet} aria-controls="filter-sheet" onClick={() => setSheet(!sheet)}>Filters</button>
      </div>
      <div className="desktop-controls chips">
        {sessionControls}
        <button type="button" className="chip" aria-expanded={sheet} onClick={() => setSheet(!sheet)}>Strings and frets</button>
      </div>
      <FilterSheet open={sheet} onApply={() => setSheet(false)}>
        <ChipGroup label="Session" caption>{sessionControls}</ChipGroup>
        <ChipGroup label="Level" caption>{presets("chip")}</ChipGroup>
        <StringRangeControls store={store} setStore={setStore} />
      </FilterSheet>
      {sheet ? <div className="desktop-controls control-stack"><StringRangeControls store={store} setStore={setStore} /></div> : null}
      <div ref={shellRef} className={`neck-shell ${scrolling ? "neck-scroll" : ""}`}>
        <Fretboard
          orientation={orientation}
          frets={focused}
          spelling={prefs.spelling}
          showNotes="none"
          hideAnswers
          target={mode === "quiz" ? q : null}
          questionMark={mode === "quiz" && !ans}
          marks={marks}
          dimStrings={mode === "reverse" ? [0, 1, 2, 3, 4, 5].map((s) => s === q.s) : null}
          range={boundsOf(range)}
          vibrating={vibe}
          onTap={(s, f) => {
            if (mode === "reverse") answerFret(s, f);
            else play(s, f);
          }}
        />
      </div>
      {mode === "quiz" ? (
        <div className="answers" role="group" aria-label="Answers">
          {SHARPS.map((nm, pc) => {
            const right = ans != null && pc === pcOf(q.s, q.f);
            const wrong = ans != null && pc === ans.pc && !ans.correct;
            return (
              <button
                key={nm}
                type="button"
                className={`answer ${right ? "is-correct" : ""} ${wrong ? "is-wrong" : ""}`}
                aria-disabled={ans != null}
                onClick={() => answerNote(pc)}
              >
                {noteLabel(pc, prefs.spelling)}
                {right ? <span className="sr-only">, correct</span> : wrong ? <span className="sr-only">, incorrect</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="row feedback-row">
        <p className="feedback" role="status" data-tone={ans ? (ans.correct ? "good" : "bad") : ""}>{feedback}</p>
        <div className="feedback-actions">
          {canFocus ? (
            <button type="button" className="quiet" onClick={() => setFullNeck((v) => !v)}>{fullNeck ? "Focus nearby" : "Show full neck"}</button>
          ) : null}
          <button type="button" className={ans ? "primary" : "quiet"} onClick={next}>{ans ? "Next" : "Skip"}</button>
        </div>
      </div>
    </>
  );
}
