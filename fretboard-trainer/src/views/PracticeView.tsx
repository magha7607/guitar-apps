import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { playFeedback } from "../audio/engine";
import { Fretboard, type Marks } from "../components/Fretboard";
import { Chip, ChipGroup, MetroButton, setTempo } from "../components/ui";
import { usePrefs, useSequence, useWakeLock, type Orientation, type SetStore } from "../hooks";
import { SHARPS, STRING_NAMES, occurrencesOf, pcOf } from "../music/theory";
import { LESSONS, ROUTINE, isLessonId, type LessonId } from "../practice/content";
import { BENDS, blockStart, clock, powerChord, routineAt, triads } from "../practice/drills";
import { routineTimer } from "../practice/routineTimer";
import { hrefFor } from "../router";
import type { Store } from "../storage/progress";

const span = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const PENTA = [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]];

export function PracticeView({ store, setStore, orientation, play, initial }: { store: Store; setStore: SetStore; orientation: Orientation; play: (s: number, f: number) => void; initial: string | null }) {
  const setPrefs = usePrefs(setStore);
  const saved = store.lastPractice?.lesson;
  const [lesson, setLesson] = useState<LessonId>(isLessonId(initial) ? initial : isLessonId(saved) ? saved : "find");
  const [pc, setPc] = useState(0);
  const [root, setRoot] = useState(0);
  const [rootFret, setRootFret] = useState(5);
  const [base, setBase] = useState(12);
  const [shift, setShift] = useState(1);
  const [step, setStep] = useState(0);
  const [powerRoot, setPowerRoot] = useState<0 | 1>(0);
  const [bendId, setBendId] = useState<string>(BENDS[0].id);
  const [minor, setMinor] = useState(false);
  const [inv, setInv] = useState(0);
  const seq = useSequence(store.prefs.sound);
  const nav = useRef<HTMLDivElement>(null);
  const current = LESSONS.find((l) => l.id === lesson)!;
  const idx = LESSONS.indexOf(current);

  useEffect(() => {
    if (isLessonId(initial)) setLesson(initial);
  }, [initial]);

  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    if (el && nav.current && nav.current.scrollWidth > nav.current.clientWidth) nav.current.scrollLeft = el.offsetLeft - nav.current.offsetLeft - 12;
  }, [lesson]);

  const choose = (id: LessonId) => {
    seq.stop();
    setLesson(id);
    setStep(0);
    history.replaceState(history.state, "", hrefFor("practice", id));
    setStore((s) => ({ ...s, lastPractice: { trainMode: s.lastPractice?.trainMode ?? "quiz", dest: "practice", lesson: id } }));
  };

  const marks: Marks = {};
  let frets: number[] | undefined;
  let demo: { s: number; f: number; ms?: number }[] = [];
  const bend = BENDS.find((b) => b.id === bendId) ?? BENDS[0];
  const shapes = triads(pc, minor);
  const shape = shapes[inv % Math.max(1, shapes.length)] ?? [];

  if (lesson === "find") {
    demo = occurrencesOf(pc, 0, 12);
    demo.forEach(({ s, f }) => (marks[`${s}-${f}`] = { kind: "root", label: SHARPS[pc] }));
    frets = span(0, 12);
  } else if (lesson === "octave") {
    const jump = root < 2 ? 2 : 3;
    marks[`${root}-${rootFret}`] = { kind: "root", label: SHARPS[pcOf(root, rootFret)] };
    marks[`${root + 2}-${rootFret + jump}`] = { kind: "highlight", label: SHARPS[pcOf(root, rootFret)] };
    frets = span(rootFret - 1, rootFret + 4);
    demo = [{ s: root, f: rootFret }, { s: root + 2, f: rootFret + jump }];
  } else if (lesson === "chromatic") {
    demo = [0, 1, 2, 3].map((i) => ({ s: 0, f: shift + i }));
    demo.forEach(({ s, f }, i) => (marks[`${s}-${f}`] = { kind: "selected", label: String(i + 1) }));
    frets = span(shift, shift + 3);
  } else if (lesson === "penta") {
    PENTA.forEach((pair, s) => pair.forEach((o) => {
      const f = base + o;
      marks[`${s}-${f}`] = { kind: pcOf(s, f) === 4 ? "root" : "highlight", label: SHARPS[pcOf(s, f)] };
      demo.push({ s, f });
    }));
    frets = span(base, base + 3);
  } else if (lesson === "power") {
    const spots = powerChord(pc, powerRoot);
    spots.forEach((n, i) => (marks[`${n.s}-${n.f}`] = { kind: i ? "highlight" : "root", label: n.role }));
    const f = spots[0].f;
    frets = span(Math.max(0, f - 1), f + 3);
    demo = [...spots, ...spots.map((n, i) => ({ ...n, ms: 1500 + i * 30 }))];
  } else if (lesson === "bends") {
    marks[`${bend.s}-${bend.f}`] = { kind: "highlight", label: SHARPS[pcOf(bend.s, bend.f)] };
    marks[`${bend.s}-${bend.f + bend.steps}`] = { kind: "root", label: SHARPS[pcOf(bend.s, bend.f + bend.steps)] };
    frets = span(bend.f - 2, Math.min(15, bend.f + bend.steps + 1));
    demo = [{ s: bend.s, f: bend.f + bend.steps, ms: 0 }, { s: bend.s, f: bend.f, ms: 1200 }];
  } else if (lesson === "triads") {
    shape.forEach((n) => (marks[`${n.s}-${n.f}`] = { kind: n.role === "R" ? "root" : "highlight", label: n.role }));
    const lo = Math.max(0, Math.min(...shape.map((n) => n.f)) - 1);
    frets = span(lo, Math.min(15, Math.max(lo + 4, ...shape.map((n) => n.f + 1))));
    demo = [...shape, ...shape.map((n, i) => ({ ...n, ms: 1500 + i * 30 }))];
  }
  if (seq.current) {
    const key = `${seq.current.s}-${seq.current.f}`;
    marks[key] = { kind: "active", label: marks[key]?.label };
  }

  const notePicker = (
    <ChipGroup label="Note" scroll>
      {SHARPS.map((nm, i) => <Chip key={nm} on={pc === i} onClick={() => { seq.stop(); setPc(i); setInv(0); }}>{nm}</Chip>)}
    </ChipGroup>
  );
  const gap = lesson === "chromatic" || lesson === "penta" ? 60000 / store.prefs.metroBpm / (lesson === "penta" ? 2 : 1) : 450;

  return (
    <div className="practice-grid">
      <div className="practice-nav" ref={nav} role="group" aria-label="Lessons">
        {LESSONS.map((l) => <Chip key={l.id} on={lesson === l.id} onClick={() => choose(l.id)}>{l.title}</Chip>)}
      </div>
      <div className="lesson">
        <div className="steps" aria-hidden="true">{LESSONS.map((l, i) => <i key={l.id} className={i <= idx ? "on" : ""} />)}</div>
        <div>
          <p className="kicker">Practice · step {idx + 1} of {LESSONS.length}</p>
          <h1>{current.title}</h1>
        </div>
        <p>{current.body}</p>
        {lesson === "find" || lesson === "power" || lesson === "triads" ? notePicker : null}
        {lesson === "octave" ? (
          <>
            <ChipGroup label="Starting string">{[0, 1, 2, 3].map((s) => <Chip key={s} on={root === s} onClick={() => setRoot(s)}>{STRING_NAMES[s]}</Chip>)}</ChipGroup>
            <ChipGroup label="Starting fret">
              <Chip disabled={rootFret <= 1} onClick={() => setRootFret((v) => v - 1)}>Lower fret</Chip>
              <Chip disabled={rootFret >= 11} onClick={() => setRootFret((v) => v + 1)}>Higher fret</Chip>
            </ChipGroup>
          </>
        ) : null}
        {lesson === "chromatic" ? (
          <>
            <ChipGroup label="Position">
              <Chip disabled={shift <= 1} onClick={() => setShift((v) => Math.max(1, v - 1))}>Previous position</Chip>
              <Chip disabled={shift >= 9} onClick={() => setShift((v) => Math.min(9, v + 1))}>Next position</Chip>
              <Chip on={store.prefs.metroBpm === 60} onClick={() => setTempo(setPrefs, 60)}>60 BPM</Chip>
            </ChipGroup>
            <div className="finger-row">
              {["Index", "Middle", "Ring", "Pinky"].map((name, i) => (
                <div key={name}><b>{i + 1}</b>{name}: fret {shift + i}<br />{i % 2 === 0 ? "Down pick" : "Up pick"}</div>
              ))}
            </div>
          </>
        ) : null}
        {lesson === "penta" ? (
          <ChipGroup label="Position">
            <Chip on={base === 12} onClick={() => setBase(12)}>Frets 12 to 15</Chip>
            <Chip on={base === 0} onClick={() => setBase(0)}>Open position</Chip>
          </ChipGroup>
        ) : null}
        {lesson === "power" ? (
          <ChipGroup label="Root string">
            <Chip on={powerRoot === 0} onClick={() => setPowerRoot(0)}>Root on low E</Chip>
            <Chip on={powerRoot === 1} onClick={() => setPowerRoot(1)}>Root on A</Chip>
          </ChipGroup>
        ) : null}
        {lesson === "bends" ? (
          <ChipGroup label="Bend">{BENDS.map((b) => <Chip key={b.id} on={bend.id === b.id} onClick={() => setBendId(b.id)}>{b.label}</Chip>)}</ChipGroup>
        ) : null}
        {lesson === "triads" ? (
          <ChipGroup label="Triad">
            <Chip on={!minor} onClick={() => { setMinor(false); setInv(0); }}>Major</Chip>
            <Chip on={minor} onClick={() => { setMinor(true); setInv(0); }}>Minor</Chip>
            {shapes.map((sh, i) => <Chip key={i} on={shape === sh} onClick={() => setInv(i)}>Shape {i + 1}</Chip>)}
          </ChipGroup>
        ) : null}
        {lesson === "picking" ? (
          <>
            <PickingDiagram play={(s, f) => { play(s, f); setStep((n) => n + 1); }} />
            <div className="chips"><MetroButton /></div>
          </>
        ) : null}
        {lesson === "routine" ? <Routine sound={store.prefs.sound} /> : null}
        {frets ? (
          <>
            <div className="neck-shell">
              <Fretboard orientation={orientation} frets={frets} spelling={store.prefs.spelling} showNotes="none" marks={marks} onTap={(s, f) => { play(s, f); setStep((n) => n + 1); }} />
            </div>
            <div className="chips">
              <button type="button" className="primary" onClick={() => (seq.playing ? seq.stop() : seq.play(lesson, demo.map((n, i) => ({ s: n.s, f: n.f, ms: n.ms ?? i * gap }))))}>
                {seq.playing ? "Stop" : lesson === "bends" ? "Hear target, then start" : "Hear it"}
              </button>
              {lesson === "chromatic" || lesson === "penta" ? <MetroButton /> : null}
            </div>
          </>
        ) : null}
        {lesson === "octave" ? <p className="stats">Root, fret {rootFret} · same note one octave higher, fret {rootFret + (root < 2 ? 2 : 3)}</p> : null}
        {lesson === "bends" ? <p className="stats">Bend fret {bend.f} on the {STRING_NAMES[bend.s]} string up {bend.steps === 2 ? "a whole step" : "a half step"} to match fret {bend.f + bend.steps}.</p> : null}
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
        {lesson !== "routine" ? <p className="stats">Notes played this step: {step}</p> : null}
        <div className="lesson-pager">
          {idx > 0 ? <button type="button" className="quiet" onClick={() => choose(LESSONS[idx - 1].id)}>Previous lesson</button> : <span />}
          {idx < LESSONS.length - 1 ? <button type="button" className="quiet" onClick={() => choose(LESSONS[idx + 1].id)}>Next lesson</button> : null}
        </div>
      </div>
    </div>
  );
}

const ROUTINE_LINKS = [
  { href: hrefFor("train"), label: "Open Train" },
  { href: hrefFor("practice", "chromatic"), label: "Open warm-up" },
  { href: hrefFor("scales"), label: "Open Scales" },
  { href: hrefFor("tabs", "guns"), label: "Open song list" },
];

function Routine({ sound }: { sound: boolean }) {
  const running = useSyncExternalStore(routineTimer.subscribe, routineTimer.running);
  const [, tick] = useState(0);
  const at = routineAt(routineTimer.elapsed());
  const lastIndex = useRef(at.index);
  useWakeLock(running);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (at.index !== lastIndex.current && running && sound) playFeedback(true);
    lastIndex.current = at.index;
    if (at.done && running) {
      routineTimer.pause();
      if (sound) playFeedback(true);
    }
  }, [at.index, at.done, running, sound]);

  const elapsed = routineTimer.elapsed();
  return (
    <section className="panel routine" aria-label="Routine timer">
      <p className="kicker">{at.done ? "Routine complete" : `Block ${at.index + 1} of ${ROUTINE.length} · ${ROUTINE[at.index].title}`}</p>
      <p className="routine-clock" role="timer">{clock(at.remaining)}</p>
      <div className="chips">
        <button type="button" className="primary" onClick={() => (running ? routineTimer.pause() : routineTimer.start())}>
          {running ? "Pause" : at.done ? "Start again" : elapsed > 0 ? "Resume" : "Start routine"}
        </button>
        <button type="button" className="quiet" disabled={at.done} onClick={() => routineTimer.seek(blockStart(at.index + 1))}>Next block</button>
        <button type="button" className="quiet" onClick={() => { routineTimer.pause(); routineTimer.seek(0); }}>Reset</button>
        <a className="quiet link-btn" href={ROUTINE_LINKS[at.index].href}>{ROUTINE_LINKS[at.index].label}</a>
      </div>
      <p className="stats">The timer keeps running while you visit other screens.</p>
      <ol className="metrics routine-list">
        {ROUTINE.map((r, i) => (
          <li key={r.title} aria-current={i === at.index && !at.done ? "step" : undefined}>
            <b>{r.minutes}m</b><span>{r.title}: {r.detail}</span>
          </li>
        ))}
      </ol>
    </section>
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
            aria-label={`${down ? "Down" : "Up"} ${down ? String(i / 2 + 1) : "and"}, open low E`}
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
            <text className="picking-fret" x={x} y="82" textAnchor="middle" dominantBaseline="central" fill={down ? "#06241c" : "#2a1c12"} fontFamily="DM Sans, sans-serif" fontWeight="700" />
            {" "}
            <text className="picking-label" x={x} y="124" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? "Down" : "Up"}</text>
            {" "}
            <text className="picking-count" x={x} y="148" textAnchor="middle" fontFamily="DM Sans, sans-serif">{down ? String(i / 2 + 1) : "and"}</text>
          </g>
        );
      })}
    </svg>
  );
}
