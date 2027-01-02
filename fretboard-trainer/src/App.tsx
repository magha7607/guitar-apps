import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { FilterSheet } from "./components/FilterSheet";
import { Fretboard, type CellMark } from "./components/Fretboard";
import { Logo } from "./components/Logo";
import { MetronomeMark } from "./components/MetronomeMark";
import { playFeedback, pluck, setClickVolume, setNoteVolume } from "./audio/engine";
import { METERS, metronome } from "./audio/metronome";
import {
  FRETS,
  RANGE_IDS,
  SHARPS,
  STRING_NAMES,
  boundsOf,
  findFretCorrect,
  noteLabel,
  occurrencesOf,
  pcOf,
  pickQuestion,
  rangeLabel,
  spotsOnString,
  type Question,
} from "./music/theory";
import { LESSONS, ROUTINE, type LessonId } from "./practice/content";
import { ChordsView } from "./views/ChordsView";
import { CircleView } from "./views/CircleView";
import { TabsView } from "./views/TabsView";
import { PentatonicView } from "./views/PentatonicView";
import { TunerView } from "./views/TunerView";
import {
  cellIndex,
  currentStreakDays,
  loadStore,
  masteryPercent,
  saveStore,
  todayKey,
  weakestCells,
  TEXT_SIZES,
  type Store,
  type TextSizePref,
  type ThemePref,
} from "./storage/progress";

type Dest = "explore" | "train" | "practice" | "tuner" | "scales" | "chords" | "circle" | "tabs" | "progress" | "metronome";
type TrainMode = "quiz" | "reverse";
const NAV: Dest[] = ["explore", "train", "practice", "tuner", "scales", "chords", "circle", "tabs", "progress"];
const NAV_LABEL: Record<string, string> = { circle: "Circle", scales: "Scales" };

function destFromHash(): Dest {
  const raw = location.hash.replace(/^#\/?/, "").split("/")[0];
  if (raw === "train" || raw === "practice" || raw === "tuner" || raw === "scales" || raw === "chords" || raw === "circle" || raw === "tabs" || raw === "progress" || raw === "metronome") return raw;
  return "explore";
}

function chordFromHash(): string | null {
  const raw = location.hash.replace(/^#\/?/, "");
  return raw.startsWith("chords/") ? decodeURIComponent(raw.slice("chords/".length)) : null;
}

function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setOn(mq.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [query]);
  return on;
}

function haptic(enabled: boolean, ok: boolean) {
  if (!enabled || !navigator.vibrate) return;
  navigator.vibrate(ok ? 12 : [8, 30, 8]);
}

export default function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [dest, setDest] = useState<Dest>(() => destFromHash());
  const [chordFocus, setChordFocus] = useState<string | null>(() => chordFromHash());
  const [sheet, setSheet] = useState(false);
  const [metroOpen, setMetroOpen] = useState(false);
  const [beat, setBeat] = useState(0);
  const [running, setRunning] = useState(false);
  const mobile = useMedia("(max-width: 760px)");
  const portraitTablet = useMedia("(max-width: 1024px) and (orientation: portrait)");
  const landscape = useMedia("(max-height: 500px) and (orientation: landscape)");
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const sessionStart = useRef(Date.now());

  const themeParam = new URLSearchParams(location.search).get("theme");
  const theme: "dark" | "light" =
    themeParam === "light" || themeParam === "dark"
      ? themeParam
      : store.prefs.theme === "system"
        ? (systemDark ? "dark" : "light")
        : store.prefs.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0D1014" : "#F3EFE6");
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.textSize = store.prefs.textSize;
  }, [store.prefs.textSize]);

  useEffect(() => {
    const onHash = () => {
      setDest(destFromHash());
      setChordFocus(chordFromHash());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    metronome.setBpm(store.prefs.metroBpm);
    metronome.meter = store.prefs.metroMeter;
    metronome.accent = store.prefs.metroAccent;
    setClickVolume(store.prefs.metroVolume);
    setNoteVolume(store.prefs.noteVolume);
  }, [store.prefs]);

  useEffect(() => {
    const off = metronome.onBeat((b) => setBeat(b));
    return () => {
      off();
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const seconds = Math.round((Date.now() - sessionStart.current) / 1000);
      if (seconds < 15) return;
      setStore((prev) => {
        const key = todayKey();
        return { ...prev, totalSeconds: prev.totalSeconds + 15, days: { ...prev.days, [key]: (prev.days[key] || 0) + 15 } };
      });
      sessionStart.current = Date.now();
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const go = (next: Dest) => {
    location.hash = `#/${next}`;
    setDest(next);
    setSheet(false);
  };

  useEffect(() => {
    document.querySelectorAll<HTMLElement>(".dest button[aria-current='page'], .tabbar button[aria-current='page']").forEach((button) => {
      button.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
  }, [dest]);

  const orientation: "horizontal" | "vertical" = (() => {
    if (store.prefs.orientation === "horizontal") return "horizontal";
    if (store.prefs.orientation === "vertical") return "vertical";
    if (landscape) return "horizontal";
    if (mobile || portraitTablet) return "vertical";
    return "horizontal";
  })();

  const play = (s: number, f: number) => {
    if (store.prefs.sound) pluck(s, f);
  };

  const toggleMetro = () => {
    if (running) {
      metronome.pause();
      setRunning(false);
      setBeat(0);
    } else {
      metronome.start();
      setRunning(true);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div className="brand-lockup">
            <strong>Fretboard</strong>
            <span>Studio</span>
          </div>
        </div>
        <nav className="dest" aria-label="Primary">
          {NAV.map((d) => (
            <button key={d} type="button" aria-current={dest === d ? "page" : undefined} onClick={() => go(d)}>
              {NAV_LABEL[d] ?? d[0].toUpperCase() + d.slice(1)}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <button type="button" className="icon-btn" aria-pressed={store.prefs.sound} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, sound: !s.prefs.sound } }))}>
            <span className="sound-label">{store.prefs.sound ? "Sound on" : "Sound off"}</span>
          </button>
          <div className="metro-chip">
            <button type="button" className="quiet metro-bpm" onClick={() => setMetroOpen(true)} aria-label={`Metronome, ${store.prefs.metroBpm} BPM`}>
              <MetronomeMark />
              <b>{store.prefs.metroBpm}</b>
            </button>
            <span className="beats" aria-hidden="true">
              {Array.from({ length: store.prefs.metroMeter }, (_, i) => (
                <i key={i} className={beat === i + 1 ? "on" : ""} />
              ))}
            </span>
            <button type="button" className="quiet" onClick={toggleMetro} aria-label={running ? "Pause metronome" : "Play metronome"}>{running ? "Pause" : "Play"}</button>
            <button type="button" className="quiet metro-open" onClick={() => setMetroOpen(true)} aria-label="Open metronome">Open</button>
          </div>
          <TextSizeSwitch value={store.prefs.textSize} onChange={(textSize) => setStore((s) => ({ ...s, prefs: { ...s.prefs, textSize } }))} />
          <ThemeSwitch value={store.prefs.theme} onChange={(themePref) => setStore((s) => ({ ...s, prefs: { ...s.prefs, theme: themePref } }))} />
        </div>
      </header>

      <main className={`stage ${dest === "practice" || dest === "progress" || dest === "chords" || dest === "circle" || dest === "tabs" || dest === "tuner" || dest === "scales" || metroOpen ? "scroll" : ""}`}>
        {!metroOpen && dest === "explore" ? <ExploreView store={store} setStore={setStore} orientation={orientation} play={play} sheet={sheet} setSheet={setSheet} /> : null}
        {!metroOpen && dest === "train" ? <TrainView store={store} setStore={setStore} orientation={orientation} play={play} sheet={sheet} setSheet={setSheet} mobile={mobile} /> : null}
        {!metroOpen && dest === "practice" ? <PracticeView store={store} orientation={orientation} play={play} /> : null}
        {!metroOpen && dest === "tuner" ? <TunerView store={store} metroRunning={running} onPauseMetro={() => { if (running) toggleMetro(); }} /> : null}
        {!metroOpen && dest === "scales" ? <PentatonicView store={store} setStore={setStore} orientation={orientation} beat={beat} running={running} onToggleMetro={toggleMetro} /> : null}
        {!metroOpen && dest === "chords" ? <ChordsView store={store} orientation={orientation} focusId={chordFocus} /> : null}
        {!metroOpen && dest === "circle" ? <CircleView store={store} setStore={setStore} orientation={orientation} beat={beat} running={running} onToggleMetro={toggleMetro} onOpenChord={(id) => { location.hash = `#/chords/${encodeURIComponent(id)}`; setChordFocus(id); setDest("chords"); }} /> : null}
        {!metroOpen && dest === "tabs" ? <TabsView store={store} setStore={setStore} beat={beat} running={running} onToggleMetro={toggleMetro} /> : null}
        {!metroOpen && dest === "progress" ? <ProgressView store={store} onContinue={() => go(store.lastPractice?.dest === "practice" ? "practice" : "train")} onGoal={(mins) => setStore((s) => ({ ...s, prefs: { ...s.prefs, dailyGoalMin: mins } }))} /> : null}
        {metroOpen ? (
          <MetronomeView
            store={store}
            setStore={setStore}
            beat={beat}
            running={running}
            onToggle={toggleMetro}
            onClose={() => setMetroOpen(false)}
          />
        ) : null}
      </main>

      <nav className="tabbar" aria-label="Primary">
        {NAV.map((d) => (
          <button key={d} type="button" aria-current={dest === d ? "page" : undefined} onClick={() => go(d)}>
            {NAV_LABEL[d] ?? d[0].toUpperCase() + d.slice(1)}
          </button>
        ))}
      </nav>
    </div>
  );
}

function TextSizeSwitch({ value, onChange }: { value: TextSizePref; onChange: (v: TextSizePref) => void }) {
  return (
    <label className="text-size">
      <span>Text size</span>
      <select value={value} aria-label="Text size" onChange={(event) => onChange(event.target.value as TextSizePref)}>
        {TEXT_SIZES.map((item) => (
          <option key={item.id} value={item.id}>{item.label}</option>
        ))}
      </select>
    </label>
  );
}

function ThemeSwitch({ value, onChange }: { value: ThemePref; onChange: (v: ThemePref) => void }) {
  const next = value === "dark" ? "light" : value === "light" ? "system" : "dark";
  return (
    <button type="button" className="icon-btn" onClick={() => onChange(next)} aria-label={`Theme ${value}. Switch to ${next}.`}>
      {value === "system" ? "Auto" : value === "dark" ? "Dark" : "Light"}
    </button>
  );
}

function ExploreView(props: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  orientation: "horizontal" | "vertical";
  play: (s: number, f: number) => void;
  sheet: boolean;
  setSheet: (v: boolean) => void;
}) {
  const { store, setStore, orientation, play } = props;
  const [sel, setSel] = useState<{ s: number; f: number } | null>(null);
  const [vibe, setVibe] = useState<{ s: number; f: number } | null>(null);
  const highlightPc = sel ? pcOf(sel.s, sel.f) : null;
  const [lo, hi] = boundsOf(store.prefs.range);

  const controls = (
    <>
      <div className="chips" role="group" aria-label="Notes shown">
        {(["all", "natural", "none"] as const).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={store.prefs.showNotes === v} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, showNotes: v } }))}>
            {v === "all" ? "All notes" : v === "natural" ? "Natural notes" : "Hide notes"}
          </button>
        ))}
        <button type="button" className="chip" aria-pressed={store.prefs.spelling === "both"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, spelling: s.prefs.spelling === "both" ? "sharps" : "both" } }))}>
          Sharps and flats
        </button>
      </div>
      <StringRangeControls store={store} setStore={setStore} />
      <div className="chips">
        <button type="button" className="chip" aria-pressed={store.prefs.orientation === "horizontal"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, orientation: "horizontal" } }))}>Horizontal</button>
        <button type="button" className="chip" aria-pressed={store.prefs.orientation === "vertical"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, orientation: "vertical" } }))}>Vertical</button>
        <button type="button" className="chip" aria-pressed={store.prefs.orientation === "auto"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, orientation: "auto" } }))}>Auto</button>
      </div>
    </>
  );

  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">Explore</p>
          <h1>{sel ? `${STRING_NAMES[sel.s]} string, ${sel.f === 0 ? "open" : `fret ${sel.f}`}: ${noteLabel(pcOf(sel.s, sel.f), store.prefs.spelling)}` : "Tap any fret to see and hear its note."}</h1>
        </div>
        <p className="stats">Standard tuning · frets 0 to 15</p>
      </div>
      <div className="desktop-controls">{controls}</div>
      <button type="button" className="chip sheet-toggle" aria-expanded={props.sheet} aria-controls="filter-sheet" onClick={() => props.setSheet(!props.sheet)}>Filters</button>
      <FilterSheet open={props.sheet} onApply={() => props.setSheet(false)}>{controls}</FilterSheet>
      <div className="neck-shell">
        <Fretboard
          orientation={orientation}
          spelling={store.prefs.spelling}
          showNotes={store.prefs.showNotes}
          selected={sel}
          highlightPc={highlightPc}
          activeStrings={store.prefs.strings}
          range={[lo, hi]}
          vibrating={vibe}
          onTap={(s, f) => {
            setSel({ s, f });
            setVibe({ s, f });
            play(s, f);
            window.setTimeout(() => setVibe(null), 280);
          }}
        />
      </div>
    </>
  );
}

function StringRangeControls({ store, setStore }: { store: Store; setStore: Dispatch<SetStateAction<Store>> }) {
  const toggleString = (i: number) => {
    const next = store.prefs.strings.slice();
    next[i] = !next[i];
    if (!next.some(Boolean)) return;
    setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: next } }));
  };
  return (
    <>
      <div className="chips" role="group" aria-label="Strings">
        {STRING_NAMES.map((nm, i) => (
          <button key={nm} type="button" className="chip" aria-pressed={store.prefs.strings[i]} onClick={() => toggleString(i)}>{nm}</button>
        ))}
      </div>
      <div className="chips">
        <button type="button" className="chip" aria-pressed={store.prefs.strings[0] && store.prefs.strings[1] && store.prefs.strings.slice(2).every((v) => !v)} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, false, false, false, false] } }))}>Low E and A only</button>
        <button type="button" className="chip" aria-pressed={store.prefs.strings.every(Boolean)} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, true, true, true, true] } }))}>All strings</button>
      </div>
      <div className="chips" role="group" aria-label="Frets">
        {RANGE_IDS.map((r) => (
          <button key={r} type="button" className="chip" aria-pressed={store.prefs.range === r} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, range: r } }))}>{rangeLabel(r)}</button>
        ))}
      </div>
    </>
  );
}

function TrainView(props: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  orientation: "horizontal" | "vertical";
  play: (s: number, f: number) => void;
  sheet: boolean;
  setSheet: (v: boolean) => void;
  mobile: boolean;
}) {
  const { store, setStore, orientation, play } = props;
  const [mode, setMode] = useState<TrainMode>(store.lastPractice?.trainMode || "quiz");
  const [q, setQ] = useState<Question>(() => pickQuestion(store.prefs.strings, store.prefs.range, null, store.misses));
  const [ans, setAns] = useState<{ pc?: number; fret?: number; correct: boolean } | null>(null);
  const [score, setScore] = useState({ asked: 0, right: 0, streak: 0, best: store.bestStreak });
  const [timed, setTimed] = useState(false);
  const [left, setLeft] = useState(60);
  const [ended, setEnded] = useState(false);
  const [fullNeck, setFullNeck] = useState(false);
  const [vibe, setVibe] = useState<{ s: number; f: number } | null>(null);
  const sessionClock = useRef(Date.now());

  useEffect(() => {
    setQ(pickQuestion(store.prefs.strings, store.prefs.range, null, store.misses));
    setAns(null);
  }, [store.prefs.strings, store.prefs.range, mode]);

  useEffect(() => {
    if (!(props.mobile && orientation === "vertical" && fullNeck)) return;
    const shell = document.querySelector(".neck-shell.neck-scroll");
    const mark = document.querySelector(`[data-note="${q.s}-${q.f}"]`);
    if (!(shell instanceof HTMLElement) || !mark) return;
    const id = window.setTimeout(() => {
      const shellBox = shell.getBoundingClientRect();
      const markBox = mark.getBoundingClientRect();
      shell.scrollTop += markBox.top - shellBox.top - shellBox.height / 2 + markBox.height / 2;
    }, 40);
    return () => window.clearTimeout(id);
  }, [q, fullNeck, props.mobile, orientation]);

  useEffect(() => {
    if (!timed || ended) return;
    const id = window.setInterval(() => setLeft((n) => n - 1), 1000);
    return () => window.clearInterval(id);
  }, [timed, ended]);

  useEffect(() => {
    if (timed && left <= 0) setEnded(true);
  }, [timed, left]);

  const next = () => {
    setQ(pickQuestion(store.prefs.strings, store.prefs.range, q, store.misses));
    setAns(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== "quiz" || ended) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (ans && (e.key === "Enter" || e.key === "n" || e.key === "N")) {
        e.preventDefault();
        next();
        return;
      }
      if (ans) return;
      const key = e.key.length === 1 ? e.key.toUpperCase() : "";
      const sharp = e.shiftKey;
      const letterPc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
      if (key in letterPc) {
        e.preventDefault();
        answerNote((letterPc[key] + (sharp ? 1 : 0)) % 12);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const finish = (correct: boolean, s: number, f: number) => {
    const idx = cellIndex(s, f);
    setScore((sc) => {
      const streak = correct ? sc.streak + 1 : 0;
      return { asked: sc.asked + 1, right: sc.right + (correct ? 1 : 0), streak, best: Math.max(sc.best, streak) };
    });
    setStore((prev) => {
      const asked = prev.asked.slice();
      const right = prev.right.slice();
      const misses = prev.misses.slice();
      asked[idx] += 1;
      if (correct) right[idx] += 1;
      else misses[idx] += 1;
      const bestStreak = Math.max(prev.bestStreak, correct ? score.streak + 1 : prev.bestStreak);
      return { ...prev, asked, right, misses, bestStreak, lastPractice: { dest: "train", trainMode: mode } };
    });
    play(s, f);
    if (store.prefs.sound) playFeedback(correct);
    haptic(store.prefs.haptics, correct);
    setVibe({ s, f });
    window.setTimeout(() => setVibe(null), 280);
  };

  const answerNote = (pc: number) => {
    if (ans || ended) return;
    const correct = pcOf(q.s, q.f) === pc;
    setAns({ pc, correct });
    finish(correct, q.s, q.f);
  };

  const answerFret = (s: number, f: number) => {
    if (ans || ended) return;
    if (s !== q.s) return;
    const correct = findFretCorrect(q, s, f);
    setAns({ fret: f, correct });
    finish(correct, q.s, q.f);
  };

  const endSession = () => {
    setEnded(true);
    const asked = score.asked;
    const acc = asked ? score.right / asked : 0;
    setStore((prev) => ({
      ...prev,
      bestAccuracy: Math.max(prev.bestAccuracy, acc),
      sessions: [{ id: String(Date.now()), at: Date.now(), mode, asked, right: score.right, bestStreak: score.best, seconds: Math.max(1, Math.round((Date.now() - sessionClock.current) / 1000)) }, ...prev.sessions].slice(0, 40),
    }));
  };

  const marks: Record<string, { kind: CellMark; label?: string }> = {};
  if (ans && mode === "quiz") {
    marks[`${q.s}-${q.f}`] = { kind: ans.correct ? "correct" : "wrong", label: noteLabel(pcOf(q.s, q.f), store.prefs.spelling) };
  }
  if (ans && mode === "reverse") {
    spotsOnString(q).forEach((f) => {
      marks[`${q.s}-${f}`] = { kind: "correct", label: noteLabel(pcOf(q.s, f), store.prefs.spelling) };
    });
    if (!ans.correct && ans.fret != null) {
      marks[`${q.s}-${ans.fret}`] = { kind: "wrong", label: noteLabel(pcOf(q.s, ans.fret), store.prefs.spelling) };
    }
  }

  const [lo, hi] = boundsOf(store.prefs.range);
  const focused = props.mobile && orientation === "vertical" && !fullNeck
    ? FRETS.filter((f) => f >= Math.max(lo, q.f - 2) && f <= Math.min(hi, q.f + 3))
    : undefined;

  const prompt = mode === "quiz"
    ? `Which note is on the ${STRING_NAMES[q.s]} string, fret ${q.f}?`
    : `Tap ${noteLabel(pcOf(q.s, q.f), store.prefs.spelling)} on the ${STRING_NAMES[q.s]} string.`;

  let feedback = mode === "quiz" ? "Choose the note. The marked fret stays in view." : "Only frets on the named string count.";
  if (ans) {
    const name = noteLabel(pcOf(q.s, q.f), store.prefs.spelling);
    if (mode === "quiz") {
      feedback = ans.correct
        ? `Correct. ${STRING_NAMES[q.s]} string, fret ${q.f} is ${name}.`
        : `Not quite. You picked ${noteLabel(ans.pc ?? 0, store.prefs.spelling)}. The answer is ${name}.`;
    } else {
      const where = spotsOnString(q).map((f) => (f === 0 ? "the open string" : `fret ${f}`)).join(" and ");
      feedback = ans.correct
        ? `Correct. ${name} is at ${where} on the ${STRING_NAMES[q.s]} string.`
        : `Not quite. Fret ${ans.fret} there is ${noteLabel(pcOf(q.s, ans.fret ?? 0), store.prefs.spelling)}. ${name} is at ${where}.`;
    }
  }

  const accuracy = score.asked ? Math.round((score.right / score.asked) * 100) : 0;

  if (ended) {
    return (
      <div className="panel">
        <p className="kicker">Session results</p>
        <h1>{score.right} of {score.asked} correct</h1>
        <p className="stats">Accuracy {accuracy}% · Best streak {score.best}</p>
        <div className="chips" style={{ marginTop: 16 }}>
          <button type="button" className="primary" onClick={() => { sessionClock.current = Date.now(); setEnded(false); setScore({ asked: 0, right: 0, streak: 0, best: store.bestStreak }); setLeft(60); next(); }}>Practice again</button>
        </div>
      </div>
    );
  }

  const controls = (
    <>
      <div className="chips">
        <button type="button" className="chip" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, false, false, false, false], range: "0-5" } })); }}>Beginner</button>
        <button type="button" className="chip" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, true, true, true, true], range: "0-12" } })); }}>Intermediate</button>
        <button type="button" className="chip" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, true, true, true, true], range: "0-15" } })); }}>Full neck</button>
      </div>
      <StringRangeControls store={store} setStore={setStore} />
      <div className="chips">
        <button type="button" className="chip" aria-pressed={store.prefs.spelling === "both"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, spelling: s.prefs.spelling === "both" ? "sharps" : "both" } }))}>Sharps and flats</button>
        <button type="button" className="chip" aria-pressed={timed} onClick={() => { setTimed((v) => !v); setLeft(60); }}>Timed 60s</button>
        <button type="button" className="chip" onClick={() => setScore({ asked: 0, right: 0, streak: 0, best: 0 })}>Reset score</button>
        <button type="button" className="chip" onClick={endSession}>End session</button>
      </div>
    </>
  );

  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">{mode === "quiz" ? "Name the note" : "Find the fret"} · {timed ? `${Math.max(0, left)}s` : "untimed"}</p>
          <h1>{prompt}</h1>
        </div>
        <p className="stats">Score {score.right}/{score.asked} · Accuracy {accuracy}% · Streak {score.streak} · Best {score.best}</p>
      </div>
      <div className="train-bar">
        <div className="modes">
          <button type="button" className="mode" aria-pressed={mode === "quiz"} onClick={() => setMode("quiz")}>Name the note</button>
          <button type="button" className="mode" aria-pressed={mode === "reverse"} onClick={() => setMode("reverse")}>Find the fret</button>
          <button type="button" className="chip preset" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, false, false, false, false], range: "0-5" } })); }}>Beginner</button>
          <button type="button" className="chip preset" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, true, true, true, true], range: "0-12" } })); }}>Intermediate</button>
          <button type="button" className="chip preset" onClick={() => { setStore((s) => ({ ...s, prefs: { ...s.prefs, strings: [true, true, true, true, true, true], range: "0-15" } })); }}>Full neck</button>
        </div>
        <button type="button" className="chip sheet-toggle" aria-expanded={props.sheet} aria-controls="filter-sheet" onClick={() => props.setSheet(!props.sheet)}>Filters</button>
      </div>
      <div className="desktop-controls chips">
        <button type="button" className="chip" aria-pressed={store.prefs.spelling === "both"} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, spelling: s.prefs.spelling === "both" ? "sharps" : "both" } }))}>Sharps and flats</button>
        <button type="button" className="chip" aria-pressed={timed} onClick={() => { setTimed((v) => !v); setLeft(60); }}>Timed 60s</button>
        <button type="button" className="chip" onClick={() => setScore({ asked: 0, right: 0, streak: 0, best: 0 })}>Reset score</button>
        <button type="button" className="chip" onClick={endSession}>End session</button>
        <button type="button" className="chip" onClick={() => props.setSheet(!props.sheet)}>Strings and frets</button>
      </div>
      <FilterSheet open={props.sheet} onApply={() => props.setSheet(false)}>{controls}</FilterSheet>
      {props.sheet ? <div className="desktop-controls">{controls}</div> : null}
      {props.mobile && orientation === "vertical" ? (
        <button type="button" className="chip" onClick={() => setFullNeck((v) => !v)}>{fullNeck ? "Focus nearby frets" : "Show full neck"}</button>
      ) : null}
      <div className={`neck-shell ${props.mobile && orientation === "vertical" && fullNeck ? "neck-scroll" : ""}`}>
        <Fretboard
          orientation={orientation}
          frets={focused}
          spelling={store.prefs.spelling}
          showNotes="none"
          target={mode === "quiz" ? q : null}
          questionMark={mode === "quiz" && !ans}
          marks={marks}
          dimStrings={mode === "reverse" ? [0, 1, 2, 3, 4, 5].map((s) => s === q.s) : null}
          range={[lo, hi]}
          vibrating={vibe}
          onTap={(s, f) => {
            if (mode === "reverse") answerFret(s, f);
            else play(s, f);
          }}
        />
      </div>
      {mode === "quiz" ? (
        <div className="answers">
          {SHARPS.map((nm, pc) => (
            <button
              key={nm}
              type="button"
              className={`answer ${ans && pc === pcOf(q.s, q.f) ? "is-correct" : ""} ${ans && pc === ans.pc && !ans.correct ? "is-wrong" : ""}`}
              onClick={() => answerNote(pc)}
            >
              {noteLabel(pc, store.prefs.spelling)}
            </button>
          ))}
        </div>
      ) : null}
      <div className="row">
        <p className="feedback" data-tone={ans ? (ans.correct ? "good" : "bad") : ""}>{feedback}</p>
        {ans ? <button type="button" className="primary" onClick={next}>Next</button> : <button type="button" className="quiet" onClick={next}>Skip</button>}
      </div>
    </>
  );
}

function PracticeView({ store, orientation, play }: { store: Store; orientation: "horizontal" | "vertical"; play: (s: number, f: number) => void }) {
  const [lesson, setLesson] = useState<LessonId>("find");
  const [pc, setPc] = useState(0);
  const [root, setRoot] = useState(0);
  const [base, setBase] = useState(12);
  const [shift, setShift] = useState(1);
  const [step, setStep] = useState(0);
  const current = LESSONS.find((l) => l.id === lesson)!;
  const idx = LESSONS.findIndex((l) => l.id === lesson);

  const marks: Record<string, { kind: CellMark; label?: string }> = {};
  let frets: number[] | undefined;
  if (lesson === "find") {
    occurrencesOf(pc, 0, 12).forEach(({ s, f }) => {
      marks[`${s}-${f}`] = { kind: "root", label: SHARPS[pc] };
    });
    frets = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  } else if (lesson === "octave") {
    const jump = root < 2 ? 2 : 3;
    marks[`${root}-5`] = { kind: "root", label: SHARPS[pcOf(root, 5)] };
    marks[`${root + 2}-${5 + jump}`] = { kind: "highlight", label: SHARPS[pcOf(root, 5)] };
    frets = [4, 5, 6, 7, 8, 9];
  } else if (lesson === "chromatic") {
    [0, 1, 2, 3].forEach((i) => {
      marks[`0-${shift + i}`] = { kind: "selected", label: String(shift + i) };
    });
    frets = [shift, shift + 1, shift + 2, shift + 3];
  } else if (lesson === "penta") {
    const offsets = [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]];
    offsets.forEach((pair, s) => pair.forEach((o) => {
      const f = base + o;
      marks[`${s}-${f}`] = { kind: pcOf(s, f) === 4 ? "root" : "highlight", label: SHARPS[pcOf(s, f)] };
    }));
    frets = [base, base + 1, base + 2, base + 3];
  }

  return (
    <div className="practice-grid">
      <div className="practice-nav">
        {LESSONS.map((l) => (
          <button key={l.id} type="button" className="chip" aria-pressed={lesson === l.id} onClick={() => { setLesson(l.id); setStep(0); }}>{l.title}</button>
        ))}
      </div>
      <div className="lesson">
        <div className="steps" aria-hidden="true">{LESSONS.map((l, i) => <i key={l.id} className={i <= idx ? "on" : ""} />)}</div>
        <p className="kicker">Practice · step {idx + 1} of {LESSONS.length}</p>
        <h1>{current.title}</h1>
        <p>{current.body}</p>
        {lesson === "find" ? (
          <div className="chips">{SHARPS.map((nm, i) => <button key={nm} type="button" className="chip" aria-pressed={pc === i} onClick={() => setPc(i)}>{nm}</button>)}</div>
        ) : null}
        {lesson === "octave" ? (
          <div className="chips">{[0, 1, 2, 3].map((s) => <button key={s} type="button" className="chip" aria-pressed={root === s} onClick={() => setRoot(s)}>{STRING_NAMES[s]}</button>)}</div>
        ) : null}
        {lesson === "chromatic" ? (
          <>
            <div className="chips">
              <button type="button" className="chip" onClick={() => setShift((v) => Math.max(1, v - 1))}>Previous position</button>
              <button type="button" className="chip" onClick={() => setShift((v) => Math.min(9, v + 1))}>Next position</button>
            </div>
            <div className="finger-row">
              {["Index", "Middle", "Ring", "Pinky"].map((name, i) => (
                <div key={name}><b>{i + 1}</b>{name}: fret {shift + i}<br />{i % 2 === 0 ? "Down pick" : "Up pick"}</div>
              ))}
            </div>
          </>
        ) : null}
        {lesson === "penta" ? (
          <div className="chips">
            <button type="button" className="chip" aria-pressed={base === 12} onClick={() => setBase(12)}>Frets 12 to 15</button>
            <button type="button" className="chip" aria-pressed={base === 0} onClick={() => setBase(0)}>Open position</button>
          </div>
        ) : null}
        {lesson === "picking" ? <PickingDiagram play={play} /> : null}
        {lesson === "routine" ? (
          <div className="metrics">
            {ROUTINE.map((r) => (
              <div key={r.title}><b>{r.minutes}m</b><span>{r.title}: {r.detail}</span></div>
            ))}
          </div>
        ) : lesson === "picking" ? null : (
          <div className="neck-shell">
            <Fretboard
              orientation={orientation}
              frets={frets}
              spelling={store.prefs.spelling}
              showNotes="none"
              marks={marks}
              onTap={(s, f) => { play(s, f); setStep((n) => n + 1); }}
            />
          </div>
        )}
        {lesson === "octave" ? (
          <p className="stats">Root, fret 5 · same note one octave higher, fret {root < 2 ? 7 : 8}</p>
        ) : null}
        {lesson === "find" ? (
          <div className="chips">
            {occurrencesOf(pc, 0, 12).map((n) => (
              <button key={`${n.s}-${n.f}`} type="button" className="chip" onClick={() => play(n.s, n.f)}>
                {STRING_NAMES[n.s]}: {n.f === 0 ? "open" : `fret ${n.f}`}
              </button>
            ))}
          </div>
        ) : null}
        {current.after ? <p>{current.after}</p> : null}
        <p className="stats">Notes played this step: {step}</p>
      </div>
    </div>
  );
}

function ProgressView({ store, onContinue, onGoal }: { store: Store; onContinue: () => void; onGoal: (mins: number) => void }) {
  const today = store.days[todayKey()] || 0;
  const goal = store.prefs.dailyGoalMin * 60;
  const weak = weakestCells(store);
  const recent = store.sessions.slice(0, 12).reverse();
  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">Progress</p>
          <h1>Your practice, kept on this device</h1>
        </div>
        <button type="button" className="primary" onClick={onContinue}>Continue practicing</button>
      </div>
      <div className="metrics">
        <div><b>{masteryPercent(store)}%</b><span>Mastery</span></div>
        <div><b>{currentStreakDays(store)}</b><span>Day streak</span></div>
        <div><b>{Math.round(store.totalSeconds / 60)}</b><span>Minutes practiced</span></div>
        <div><b>{store.bestStreak}</b><span>Best answer streak</span></div>
      </div>
      <div className="progress-grid">
        <section className="panel">
          <h2>Fretboard mastery</h2>
          <div className="heat-frets" aria-hidden="true">{Array.from({ length: 16 }, (_, f) => <span key={f}>{f}</span>)}</div>
          <div className="heat-wrap">
            <div className="heat-strings" aria-hidden="true">{STRING_NAMES.map((nm) => <span key={nm}>{nm}</span>)}</div>
            <div className="heat" aria-label="Mastery heatmap, low E at the top, frets 0 to 15">
              {Array.from({ length: 96 }, (_, i) => {
                const acc = store.asked[i] ? store.right[i] / store.asked[i] : 0.08;
                return <i key={i} style={{ opacity: Math.max(0.08, acc) }} title={`Asked ${store.asked[i]}`} />;
              })}
            </div>
          </div>
        </section>
        <section className="panel">
          <h2>Today</h2>
          <p className="stats">{Math.round(today / 60)} of {store.prefs.dailyGoalMin} minutes</p>
          <div className="chips">
            {[10, 20, 30].map((mins) => (
              <button key={mins} type="button" className="chip" aria-pressed={store.prefs.dailyGoalMin === mins} onClick={() => onGoal(mins)}>{mins} min goal</button>
            ))}
          </div>
          <div className="trend" aria-hidden="true"><i style={{ height: `${Math.min(100, (today / Math.max(1, goal)) * 100)}%`, width: "100%" }} /></div>
          <h2 style={{ marginTop: 16 }}>Recommended</h2>
          {weak.length ? weak.map((w) => (
            <p key={`${w.s}-${w.f}`} className="stats">{STRING_NAMES[w.s]} string, fret {w.f}: {Math.round(w.acc * 100)}%</p>
          )) : <p className="stats">{store.asked.some((n) => n > 0) ? "No missed positions yet. Keep going and weak spots will show up here." : "Answer a few questions and weak spots will show up here."}</p>}
        </section>
      </div>
      <section className="panel">
        <h2>Accuracy trend</h2>
        {recent.length ? (
          <div className="trend">
            {recent.map((s) => <i key={s.id} style={{ height: `${s.asked ? (s.right / s.asked) * 100 : 4}%` }} title={`${s.right}/${s.asked}`} />)}
          </div>
        ) : <p className="stats">End a training session to plot accuracy here.</p>}
        <h2 style={{ marginTop: 16 }}>Personal records</h2>
        <p className="stats">Best accuracy {Math.round(store.bestAccuracy * 100)}% · Sessions saved {store.sessions.length}</p>
        <h2 style={{ marginTop: 16 }}>Practice history</h2>
        {store.sessions.length ? (
          <ul className="history">
            {store.sessions.slice(0, 8).map((session) => (
              <li key={session.id}>
                <span>{new Date(session.at).toLocaleString()} · {session.mode === "reverse" ? "Find the fret" : "Name the note"}</span>
                <span>{session.right}/{session.asked} · {session.seconds}s</span>
              </li>
            ))}
          </ul>
        ) : <p className="stats">End a training session to save it here. Nothing leaves this device.</p>}
      </section>
    </>
  );
}

function PickingDiagram({ play }: { play: (s: number, f: number) => void }) {
  return (
    <svg className="picking-diagram" viewBox="0 0 360 158" role="img" aria-label="Alternate picking: eight open low E notes, alternating down and up strokes">
      <rect x="4" y="61" width="352" height="42" rx="5" fill="#5a3320" />
      <line x1="4" y1="82" x2="356" y2="82" stroke="#dfc49a" strokeWidth="3.8" />
      {Array.from({ length: 8 }, (_, i) => {
        const x = 26 + i * 44;
        const down = i % 2 === 0;
        const activate = () => play(0, 0);
        return (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-label={`${down ? "Downstroke" : "Upstroke"}, open low E`}
            style={{ cursor: "pointer" }}
            onClick={activate}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                activate();
              }
            }}
          >
            <rect x={x - 21} y="0" width="42" height="158" fill="transparent" />
            <path
              d={down ? `M ${x} 12 V 51 M ${x - 8} 41 L ${x} 51 L ${x + 8} 41` : `M ${x} 51 V 12 M ${x - 8} 22 L ${x} 12 L ${x + 8} 22`}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={x} cy="82" r="15" fill={down ? "#38d9b4" : "#f3ead6"} stroke="#3c261a" strokeWidth="1.5" />
            <text className="picking-fret" x={x} y="82" textAnchor="middle" dominantBaseline="central" fill={down ? "#06241c" : "#2a1c12"} fontFamily="DM Sans, sans-serif" fontWeight="700">0</text>
            <text className="picking-label" x={x} y="124" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? "Down" : "Up"}</text>
            <text className="picking-count" x={x} y="148" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? String(i / 2 + 1) : "and"}</text>
          </g>
        );
      })}
    </svg>
  );
}

function MetronomeView(props: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  beat: number;
  running: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { store, setStore } = props;
  const change = (d: number) => {
    const bpm = Math.min(200, Math.max(40, store.prefs.metroBpm + d));
    metronome.setBpm(bpm);
    setStore((s) => ({ ...s, prefs: { ...s.prefs, metroBpm: bpm } }));
  };
  return (
    <section className="panel">
      <div className="row">
        <div>
          <p className="kicker metro-kicker"><MetronomeMark /></p>
          <h1>Keep the time honest</h1>
        </div>
        <button type="button" className="quiet" onClick={props.onClose}>Back</button>
      </div>
      <div className="metro-full">
        <div>
          <div className="bpm-xl">{store.prefs.metroBpm}</div>
          <p className="stats">BPM</p>
        </div>
        <div>
          <div className="beat-row" aria-label={`Beat ${props.beat} of ${store.prefs.metroMeter}`}>
            {Array.from({ length: store.prefs.metroMeter }, (_, i) => (
              <span key={i} className={props.beat === i + 1 ? "on" : ""}>{i + 1}</span>
            ))}
          </div>
          <div className="chips" style={{ marginTop: 14 }}>
            <button type="button" className="chip" onClick={() => change(-5)}>-5</button>
            <button type="button" className="chip" onClick={() => change(-1)}>-1</button>
            <button type="button" className="chip" onClick={() => change(1)}>+1</button>
            <button type="button" className="chip" onClick={() => change(5)}>+5</button>
            <button type="button" className="chip" onClick={() => {
              const bpm = metronome.tap();
              setStore((s) => ({ ...s, prefs: { ...s.prefs, metroBpm: bpm } }));
            }}>Tap tempo</button>
            <button type="button" className="primary" onClick={props.onToggle} aria-label={props.running ? "Pause metronome" : "Play metronome"}>
              <MetronomeMark label={props.running ? "Pause" : "Play"} />
            </button>
          </div>
          <label className="stats" style={{ display: "block", marginTop: 12 }}>
            Tempo
            <input type="range" min={40} max={200} value={store.prefs.metroBpm} onChange={(e) => {
              const bpm = Number(e.target.value);
              metronome.setBpm(bpm);
              setStore((s) => ({ ...s, prefs: { ...s.prefs, metroBpm: bpm } }));
            }} style={{ width: "100%", height: 44 }} />
          </label>
          <div className="chips">
            {METERS.map((m) => (
              <button key={m.label} type="button" className="chip" aria-pressed={store.prefs.metroMeter === m.beats} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, metroMeter: m.beats } }))}>{m.label}</button>
            ))}
            <button type="button" className="chip" aria-pressed={store.prefs.metroAccent} onClick={() => setStore((s) => ({ ...s, prefs: { ...s.prefs, metroAccent: !s.prefs.metroAccent } }))}>Accent beat 1</button>
          </div>
          <label className="stats" style={{ display: "block", marginTop: 12 }}>
            Volume
            <input type="range" min={0} max={1} step={0.05} value={store.prefs.metroVolume} onChange={(e) => setStore((s) => ({ ...s, prefs: { ...s.prefs, metroVolume: Number(e.target.value) } }))} style={{ width: "100%", height: 44 }} />
          </label>
        </div>
      </div>
    </section>
  );
}
