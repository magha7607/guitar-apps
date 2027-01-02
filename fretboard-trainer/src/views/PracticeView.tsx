import { useEffect, useState } from "react";
import type { Orientation, SetStore } from "../app/hooks";
import { Fretboard, type Marks } from "../components/Fretboard";
import { SHARPS, STRING_NAMES, noteLabel, occurrencesOf, pcOf } from "../music/theory";
import { LESSONS, ROUTINE, type LessonId } from "../practice/content";
import { drillById } from "../practice/drills";
import type { Store } from "../storage/progress";
import { DrillsView } from "./DrillsView";

type Section = "drills" | "lessons";

export function PracticeView({ store, setStore, orientation, play, param }: { store: Store; setStore: SetStore; orientation: Orientation; play: (s: number, f: number) => void; param?: string | null }) {
  const [section, setSection] = useState<Section>(param === "lessons" ? "lessons" : "drills");
  useEffect(() => {
    if (param === "lessons") setSection("lessons");
    else if (param === "drills" || drillById(param)) setSection("drills");
  }, [param]);

  return (
    <div className="practice">
      <div className="segmented" role="group" aria-label="Practice section">
        <button type="button" className="mode" aria-pressed={section === "drills"} onClick={() => setSection("drills")}>Rock drills</button>
        <button type="button" className="mode" aria-pressed={section === "lessons"} onClick={() => setSection("lessons")}>Fundamentals</button>
      </div>
      {section === "drills" ? (
        <>
          <h1 className="sr-only">Rock drills</h1>
          <DrillsView store={store} setStore={setStore} orientation={orientation} initial={param} />
        </>
      ) : <LessonsView store={store} orientation={orientation} play={play} />}
    </div>
  );
}

function LessonsView({ store, orientation, play }: { store: Store; orientation: Orientation; play: (s: number, f: number) => void }) {
  const [lesson, setLesson] = useState<LessonId>("find");
  const [pc, setPc] = useState(0);
  const [root, setRoot] = useState(0);
  const [base, setBase] = useState(12);
  const [shift, setShift] = useState(1);
  const [step, setStep] = useState(0);
  const current = LESSONS.find((l) => l.id === lesson)!;
  const idx = LESSONS.findIndex((l) => l.id === lesson);
  const go = (i: number) => {
    setLesson(LESSONS[i].id);
    setStep(0);
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".practice-nav");
    const on = nav?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - nav.offsetLeft - 8 });
  }, [lesson]);

  const marks: Marks = {};
  let frets: number[] | undefined;
  if (lesson === "find") {
    occurrencesOf(pc, 0, 12).forEach(({ s, f }) => {
      marks[`${s}-${f}`] = { kind: "root", label: noteLabel(pc, store.prefs.spelling) };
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
      <div className="practice-nav" role="group" aria-label="Lessons">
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
          <div className="chips" role="group" aria-label="Note">{SHARPS.map((nm, i) => <button key={nm} type="button" className="chip" aria-pressed={pc === i} onClick={() => setPc(i)}>{noteLabel(i, store.prefs.spelling)}</button>)}</div>
        ) : null}
        {lesson === "octave" ? (
          <div className="chips" role="group" aria-label="Root string">{[0, 1, 2, 3].map((s) => <button key={s} type="button" className="chip" aria-pressed={root === s} onClick={() => setRoot(s)}>{STRING_NAMES[s]}</button>)}</div>
        ) : null}
        {lesson === "chromatic" ? (
          <>
            <div className="chips">
              <button type="button" className="chip" disabled={shift === 1} onClick={() => setShift((v) => Math.max(1, v - 1))}>Previous position</button>
              <button type="button" className="chip" disabled={shift === 9} onClick={() => setShift((v) => Math.min(9, v + 1))}>Next position</button>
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
        {lesson === "picking" ? <PickingDiagram play={(s, f) => { play(s, f); setStep((c) => c + 1); }} /> : null}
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
              <button key={`${n.s}-${n.f}`} type="button" className="chip" onClick={() => { play(n.s, n.f); setStep((c) => c + 1); }}>
                {STRING_NAMES[n.s]}: {n.f === 0 ? "open" : `fret ${n.f}`}
              </button>
            ))}
          </div>
        ) : null}
        {current.after ? <p>{current.after}</p> : null}
        {lesson === "routine" ? null : <p className="stats">Notes played this step: {step}</p>}
        <div className="chips lesson-pager">
          {idx > 0 ? <button type="button" className="quiet" onClick={() => go(idx - 1)}>Previous lesson</button> : null}
          {idx < LESSONS.length - 1 ? <button type="button" className="primary" onClick={() => go(idx + 1)}>Next lesson</button> : null}
        </div>
      </div>
    </div>
  );
}

function PickingDiagram({ play }: { play: (s: number, f: number) => void }) {
  return (
    <svg className="picking-diagram" viewBox="0 0 360 158" role="group" aria-label="Alternate picking: eight open low E notes, alternating down and up strokes">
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
            aria-label={`${down ? `Down ${i / 2 + 1}` : "Up and"}: open low E`}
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
            <text aria-hidden="true" className="picking-fret" x={x} y="82" textAnchor="middle" dominantBaseline="central" fill={down ? "#06241c" : "#2a1c12"} fontFamily="DM Sans, sans-serif" fontWeight="700">0</text>
            <text className="picking-label" x={x} y="124" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? "Down" : "Up"}</text>
            <text className="picking-count" x={x} y="148" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? String(i / 2 + 1) : "and"}</text>
          </g>
        );
      })}
    </svg>
  );
}
