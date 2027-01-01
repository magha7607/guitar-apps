import { Page, Section, Text, Toggle, Button, useState, useEffect, useRef, useGrokTheme } from "grok/canvas";
import type { CSSProperties, ReactNode, KeyboardEvent } from "grok/canvas";

// Strings ordered low E (index 0) to high E (index 5). MIDI numbers in standard tuning.
const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const STRING_NAMES = ["Low E", "A", "D", "G", "B", "High E"];
const STRING_SHORT = ["E", "A", "D", "G", "B", "e"];
const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const NATURAL = [true, false, true, false, true, true, false, true, false, true, false, true];
const FRETS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const MARKERS = [3, 5, 7, 9, 15];

function pcOf(s: number, f: number): number {
  return (OPEN_MIDI[s] + f) % 12;
}
function freqOf(s: number, f: number): number {
  return 440 * Math.pow(2, (OPEN_MIDI[s] + f - 69) / 12);
}
function noteLabel(pc: number, flats: boolean): string {
  if (NATURAL[pc]) return SHARPS[pc];
  return flats ? SHARPS[pc] + "/" + FLATS[pc] : SHARPS[pc];
}
function randInt(n: number): number {
  return Math.floor(Math.random() * n);
}

// ---------- Audio ----------
type AudioHolder = { current: AudioContext | null };

function getCtx(holder: AudioHolder): AudioContext | null {
  try {
    if (!holder.current) {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return null;
      holder.current = new AC();
    }
    if (holder.current.state === "suspended") void holder.current.resume();
    return holder.current;
  } catch {
    return null;
  }
}

// Karplus-Strong plucked string.
function pluck(holder: AudioHolder, freq: number) {
  const ctx = getCtx(holder);
  if (!ctx) return;
  const sr = ctx.sampleRate;
  const seconds = 1.6;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  const n = Math.max(2, Math.round(sr / freq));
  const ring = new Float32Array(n);
  for (let i = 0; i < n; i++) ring[i] = Math.random() * 2 - 1;
  let idx = 0;
  for (let i = 0; i < len; i++) {
    const cur = ring[idx];
    const nxt = ring[(idx + 1) % n];
    out[i] = cur;
    ring[idx] = 0.996 * 0.5 * (cur + nxt);
    idx = (idx + 1) % n;
  }
  const fade = Math.floor(sr * 0.08);
  for (let i = 0; i < fade; i++) out[len - 1 - i] *= i / fade;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = 0.8;
  src.connect(g);
  g.connect(ctx.destination);
  src.start();
}

function clickAt(ctx: AudioContext, time: number, accent: boolean) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = accent ? 1600 : 1000;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.3, time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.06);
}

// ---------- Small UI pieces ----------
function Chip(props: { label: string; on: boolean; onClick: () => void; grow?: boolean }) {
  const t = useGrokTheme();
  const style: CSSProperties = {
    minHeight: 44,
    padding: "8px 14px",
    borderRadius: t.radius.md,
    border: "1px solid " + (props.on ? t.fill.accent : t.border.default),
    background: props.on ? t.fill.accent : t.bg.elevated,
    color: props.on ? t.text.onColor : t.text.primary,
    fontFamily: t.font.family,
    fontSize: 15,
    fontWeight: t.weight.medium,
    cursor: "pointer",
    flex: props.grow ? "1 1 0" : "0 0 auto",
    touchAction: "manipulation",
  };
  return (
    <button type="button" aria-pressed={props.on} onClick={props.onClick} style={style}>
      {props.label}
    </button>
  );
}

function Row(props: { children?: ReactNode; label?: string }) {
  const t = useGrokTheme();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {props.label ? <div style={{ fontSize: 13, color: t.text.secondary, fontFamily: t.font.family }}>{props.label}</div> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{props.children}</div>
    </div>
  );
}

// ---------- Fretboard ----------
type CellMark = "none" | "target" | "correct" | "wrong" | "selected";

const STRING_WIDTH = [5.2, 4.4, 3.6, 2.8, 2, 1.3];
const INK = {
  wood: "#754326",
  woodDark: "#4b2918",
  woodLight: "#8b5532",
  bone: "#f6ecd2",
  ink: "#2c1c13",
  metal: "#d5d8da",
  target: "#1d4ed8",
  correct: "#137a3a",
  wrong: "#c62828",
  root: "#c2410c",
};

function NeckDefs(props: { id: string; vertical?: boolean }) {
  const id = props.id;
  const v = props.vertical;
  return (
    <defs>
      <linearGradient id={id + "-wood"} x1="0" y1="0" x2={v ? "1" : "0"} y2={v ? "0" : "1"}>
        <stop offset="0" stopColor="#4f2d1b" />
        <stop offset="0.08" stopColor="#754326" />
        <stop offset="0.48" stopColor="#8d5834" />
        <stop offset="0.92" stopColor="#714022" />
        <stop offset="1" stopColor="#4b2918" />
      </linearGradient>
      <linearGradient id={id + "-metal"} x1="0" y1="0" x2={v ? "0" : "1"} y2={v ? "1" : "0"}>
        <stop offset="0" stopColor="#6f7478" />
        <stop offset="0.3" stopColor="#f5f5f2" />
        <stop offset="0.65" stopColor="#c2c6c8" />
        <stop offset="1" stopColor="#65696c" />
      </linearGradient>
      <radialGradient id={id + "-pearl"} cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#fffdf4" />
        <stop offset="0.7" stopColor="#f1e6cc" />
        <stop offset="1" stopColor="#d8c9a8" />
      </radialGradient>
    </defs>
  );
}

function markerColors(mark: CellMark): { fill: string; text: string } {
  if (mark === "target" || mark === "selected") return { fill: INK.target, text: "#ffffff" };
  if (mark === "correct") return { fill: INK.correct, text: "#ffffff" };
  if (mark === "wrong") return { fill: INK.wrong, text: "#ffffff" };
  return { fill: INK.bone, text: INK.ink };
}

function Fretboard(props: {
  labelFor: (s: number, f: number) => string;
  markFor: (s: number, f: number) => CellMark;
  onTap: (s: number, f: number) => void;
  dimStrings?: boolean[];
  range?: [number, number];
}) {
  const t = useGrokTheme();
  const box = useRef<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState(360);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setMeasured(Math.round(w));
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const W = measured;
  const left = 29;
  const right = W - 3;
  const cw = (right - left) / 6;
  const header = 30;
  const rh = 56;
  const nut = header + rh;
  const H = header + FRETS.length * rh + 4;
  const sx = (s: number) => left + cw * (s + 0.5);
  const top = (f: number) => header + f * rh;
  const cy = (f: number) => top(f) + (f === 0 ? rh / 2 : 37);
  const radius = Math.min(16, cw / 2 - 7);
  const bottom = H - 4;

  // Answers and targets are drawn last so their highlight rings stay visible.
  const cells = FRETS.flatMap((f) => [0, 1, 2, 3, 4, 5].map((s) => ({ s, f })));
  const ordered = cells.slice().sort((a, b) => {
    const am = props.markFor(a.s, a.f) === "none" ? 0 : 1;
    const bm = props.markFor(b.s, b.f) === "none" ? 0 : 1;
    return am - bm;
  });

  return (
    <div ref={box} style={{ width: "100%", maxWidth: 520, margin: "0 auto" }}>
      <svg
        viewBox={"0 0 " + W + " " + H}
        width="100%"
        height={H}
        style={{ display: "block", width: "100%", height: "auto", touchAction: "manipulation", userSelect: "none" }}
        aria-label="Guitar fretboard, frets 0 to 15"
      >
        <NeckDefs id="main-neck" vertical />
        {STRING_NAMES.map((nm, s) => (
          <text key={nm} x={sx(s)} y={19} textAnchor="middle" fill={props.dimStrings && props.dimStrings[s] ? t.text.primary : t.text.secondary}
            fontFamily={t.font.family} fontSize={W < 320 ? 11 : 12}
            fontWeight={props.dimStrings && props.dimStrings[s] ? 700 : 500}>
            {nm}
          </text>
        ))}

        <rect x={left} y={header} width={right - left} height={rh} rx={6} fill="#3e281d" />
        <rect x={left} y={nut} width={right - left} height={bottom - nut} rx={4} fill="url(#main-neck-wood)" stroke="#432616" strokeWidth={2} />
        {Array.from({ length: 18 }, (_, i) => {
          const x = left + 7 + ((right - left - 14) * i) / 17;
          const bend = i % 2 === 0 ? 4 : -3;
          return (
            <path key={i}
              d={"M " + x + " " + nut + " C " + (x + bend) + " " + (H * 0.3) + ", " + (x - bend) + " " + (H * 0.65) + ", " + x + " " + bottom}
              fill="none" stroke={i % 3 === 0 ? "#b07b51" : "#3f2416"} strokeOpacity={i % 3 === 0 ? 0.16 : 0.18}
              strokeWidth={i % 2 === 0 ? 1.5 : 0.8} pointerEvents="none" />
          );
        })}

        {FRETS.map((f) => {
          const single = MARKERS.includes(f);
          if (!single && f !== 12) return null;
          const xs = f === 12 ? [(sx(1) + sx(2)) / 2, (sx(3) + sx(4)) / 2] : [(sx(2) + sx(3)) / 2];
          return (
            <g key={"inlay-" + f} pointerEvents="none">
              {xs.map((x, i) => (
                <circle key={i} cx={x} cy={top(f) + 13} r={10} fill="url(#main-neck-pearl)" stroke="#d1bf9b" strokeWidth={1} />
              ))}
            </g>
          );
        })}

        {FRETS.filter((f) => f > 0).map((f) => (
          <rect key={"wire-" + f} x={left} y={top(f) + rh - 2.5} width={right - left} height={5} rx={1} fill="url(#main-neck-metal)" />
        ))}

        {props.range
          ? FRETS.filter((f) => f < props.range![0] || f > props.range![1]).map((f) => (
              <rect key={"outside-" + f} x={left} y={top(f)} width={right - left} height={rh} fill="#1d120c" opacity={0.28} pointerEvents="none" />
            ))
          : null}

        {props.dimStrings
          ? [0, 1, 2, 3, 4, 5].map((s) =>
              props.dimStrings![s] ? (
                <rect key={"active-" + s} x={left + cw * s} y={header} width={cw} height={bottom - header} fill="#60a5fa" opacity={0.2} pointerEvents="none" />
              ) : (
                <rect key={"dim-" + s} x={left + cw * s} y={header} width={cw} height={bottom - header} fill="#1d120c" opacity={0.22} pointerEvents="none" />
              )
            )
          : null}

        <rect x={left - 1} y={nut - 5} width={right - left + 2} height={10} rx={2} fill="#f3e7c8" stroke="#bbaa85" strokeWidth={1} />

        {[0, 1, 2, 3, 4, 5].map((s) => {
          const active = props.dimStrings ? props.dimStrings[s] : false;
          return (
            <g key={"string-" + s} pointerEvents="none" opacity={props.dimStrings && !active ? 0.6 : 1}>
              <line x1={sx(s) + 1} y1={header} x2={sx(s) + 1} y2={bottom} stroke="#2d1b11" strokeWidth={STRING_WIDTH[s] + 1.5} opacity={0.55} />
              <line x1={sx(s)} y1={header} x2={sx(s)} y2={bottom}
                stroke={active ? "#ffe08a" : s < 4 ? "#dfc49a" : "#e5e7e8"}
                strokeWidth={STRING_WIDTH[s]} strokeLinecap="round" />
              {s < 4 ? (
                <line x1={sx(s)} y1={header} x2={sx(s)} y2={bottom} stroke="#8d704e" strokeWidth={STRING_WIDTH[s] * 0.65}
                  strokeDasharray="1 3" opacity={0.65} />
              ) : null}
            </g>
          );
        })}

        {FRETS.map((f) => {
          const marked = MARKERS.includes(f) || f === 12;
          const outside = props.range ? f < props.range[0] || f > props.range[1] : false;
          return (
            <g key={"num-" + f} opacity={outside ? 0.5 : 1}>
              <text x={left - 7} y={top(f) + rh / 2 + 4} textAnchor="end" fill={marked ? t.text.primary : t.text.secondary}
                fontFamily={t.font.family} fontSize={12} fontWeight={marked ? 700 : 400}>
                {f}
              </text>
            </g>
          );
        })}

        <g pointerEvents="none">
          {ordered.map(({ s, f }) => {
            const mark = props.markFor(s, f);
            const label = props.labelFor(s, f);
            if (!label && mark === "none") return null;
            const c = markerColors(mark);
            const parts = label.split("/");
            const text = mark === "target" && !label ? "?" : label;
            const r = mark === "none" ? radius : Math.min(17, radius + 1);
            const dim = props.dimStrings ? !props.dimStrings[s] : false;
            return (
              <g key={s + "-" + f} opacity={dim && mark === "none" ? 0.65 : 1}>
                {mark !== "none" ? (
                  <circle cx={sx(s)} cy={cy(f)} r={Math.min(20, r + 3, cw / 2 - 1)} fill="none"
                    stroke={mark === "target" ? "#ffdc66" : "#ffffff"} strokeWidth={3} />
                ) : null}
                <circle cx={sx(s)} cy={cy(f) + 1.5} r={r} fill="#2b190f" opacity={0.5} />
                <circle cx={sx(s)} cy={cy(f)} r={r} fill={c.fill}
                  stroke={mark === "none" ? "#4a3020" : "#ffffff"} strokeWidth={mark === "none" ? 1 : 1.5} />
                {parts.length === 2 ? (
                  <text x={sx(s)} y={cy(f)} textAnchor="middle" dominantBaseline="central" fill={c.text}
                    fontFamily={t.font.family} fontSize={11} fontWeight={700}>
                    <tspan x={sx(s)} dy="-0.55em">{parts[0]}</tspan>
                    <tspan x={sx(s)} dy="1.1em">{parts[1]}</tspan>
                  </text>
                ) : (
                  <text x={sx(s)} y={cy(f) + 0.5} textAnchor="middle" dominantBaseline="central" fill={c.text}
                    fontFamily={t.font.family} fontSize={mark === "target" ? 21 : 14} fontWeight={700}>
                    {text}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {cells.map(({ s, f }) => {
          const label = props.labelFor(s, f);
          return (
            <rect key={"hit-" + s + "-" + f}
              x={left + cw * s} y={top(f)} width={cw} height={rh}
              fill="transparent" role="button" tabIndex={0}
              aria-label={STRING_NAMES[s] + " string, fret " + f + (label ? ", " + label : "")}
              style={{ cursor: "pointer" }}
              onClick={() => props.onTap(s, f)}
              onKeyDown={(e: KeyboardEvent<SVGRectElement>) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  props.onTap(s, f);
                }
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}

// ---------- Trainer ----------
type Mode = "explore" | "quiz" | "reverse";
type ShowNotes = "all" | "natural" | "none";
type Range = "0-5" | "0-12" | "5-12" | "7-12" | "12-15" | "0-15";

type Question = { s: number; f: number };
type Answer = { pickedPc?: number; pickedFret?: number; correct: boolean } | null;

function Trainer(props: { sound: boolean; holder: AudioHolder }) {
  const t = useGrokTheme();
  const [mode, setMode] = useState<Mode>("explore");
  const [show, setShow] = useState<ShowNotes>("all");
  const [flats, setFlats] = useState(false);
  const [sel, setSel] = useState<{ s: number; f: number } | null>(null);

  const [strings, setStrings] = useState<boolean[]>([true, true, true, true, true, true]);
  const [range, setRange] = useState<Range>("0-15");
  const [q, setQ] = useState<Question | null>(null);
  const [ans, setAns] = useState<Answer>(null);
  const [score, setScore] = useState({ asked: 0, right: 0, streak: 0, best: 0 });

  const bounds = (r: Range): [number, number] => {
    const [lo, hi] = r.split("-").map(Number);
    return [lo, hi];
  };

  const play = (s: number, f: number) => {
    if (props.sound) pluck(props.holder, freqOf(s, f));
  };

  const newQuestion = (st: boolean[], r: Range, prev: Question | null) => {
    const [lo, hi] = bounds(r);
    const avail = [0, 1, 2, 3, 4, 5].filter((s) => st[s]);
    const pool = avail.length ? avail : [0, 1, 2, 3, 4, 5];
    let next: Question = { s: pool[0], f: lo };
    for (let i = 0; i < 20; i++) {
      next = { s: pool[randInt(pool.length)], f: lo + randInt(hi - lo + 1) };
      if (!prev || prev.s !== next.s || prev.f !== next.f) break;
    }
    setQ(next);
    setAns(null);
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setSel(null);
    if (m !== "explore") newQuestion(strings, range, null);
  };

  const toggleString = (s: number) => {
    const next = strings.slice();
    next[s] = !next[s];
    if (!next.some((v) => v)) return;
    setStrings(next);
    newQuestion(next, range, null);
  };

  const changeRange = (r: Range) => {
    setRange(r);
    newQuestion(strings, r, null);
  };

  const record = (correct: boolean) => {
    setScore((sc) => {
      const streak = correct ? sc.streak + 1 : 0;
      return { asked: sc.asked + 1, right: sc.right + (correct ? 1 : 0), streak, best: Math.max(sc.best, streak) };
    });
  };

  const answerNote = (pc: number) => {
    if (!q || ans) return;
    const correct = pcOf(q.s, q.f) === pc;
    setAns({ pickedPc: pc, correct });
    record(correct);
    play(q.s, q.f);
  };

  const answerFret = (s: number, f: number) => {
    if (!q || ans) return;
    if (s !== q.s) return;
    const correct = pcOf(s, f) === pcOf(q.s, q.f);
    setAns({ pickedFret: f, correct });
    record(correct);
    play(s, f);
  };

  const resetScore = () => setScore({ asked: 0, right: 0, streak: 0, best: 0 });

  const labelFor = (s: number, f: number): string => {
    const pc = pcOf(s, f);
    if (mode === "explore") {
      if (sel && sel.s === s && sel.f === f) return noteLabel(pc, flats);
      if (show === "all") return noteLabel(pc, flats);
      if (show === "natural" && NATURAL[pc]) return SHARPS[pc];
      return "";
    }
    if (mode === "quiz") {
      if (ans && q && q.s === s && q.f === f) return noteLabel(pc, flats);
      return "";
    }
    // reverse
    if (ans && q && s === q.s && pc === pcOf(q.s, q.f)) return noteLabel(pc, flats);
    if (ans && q && s === q.s && ans.pickedFret === f) return noteLabel(pc, flats);
    return "";
  };

  const markFor = (s: number, f: number): CellMark => {
    if (mode === "explore") return sel && sel.s === s && sel.f === f ? "selected" : "none";
    if (!q) return "none";
    if (mode === "quiz") {
      if (q.s === s && q.f === f) return ans ? (ans.correct ? "correct" : "wrong") : "target";
      return "none";
    }
    if (s !== q.s) return "none";
    if (!ans) return "none";
    const isAnswer = pcOf(s, f) === pcOf(q.s, q.f);
    if (ans.pickedFret === f && !ans.correct) return "wrong";
    if (isAnswer) return "correct";
    return "none";
  };

  const onTap = (s: number, f: number) => {
    if (mode === "explore") {
      setSel({ s, f });
      play(s, f);
      return;
    }
    if (mode === "reverse") answerFret(s, f);
  };

  const dim = mode === "reverse" && q ? [0, 1, 2, 3, 4, 5].map((s) => s === q.s) : undefined;

  const statStyle: CSSProperties = { fontFamily: t.font.family, fontSize: 15, color: t.text.primary };
  const feedbackStyle = (ok: boolean): CSSProperties => ({
    fontFamily: t.font.family,
    fontSize: 16,
    fontWeight: t.weight.semibold,
    color: ok ? t.text.success : t.text.danger,
  });

  let prompt = "";
  if (q && mode === "quiz") prompt = "Which note is on the " + STRING_NAMES[q.s] + " string, fret " + q.f + "?";
  if (q && mode === "reverse") prompt = "Tap " + noteLabel(pcOf(q.s, q.f), flats) + " on the " + STRING_NAMES[q.s] + " string.";

  let feedback = "";
  if (q && ans) {
    const name = noteLabel(pcOf(q.s, q.f), flats);
    if (mode === "quiz") {
      feedback = ans.correct
        ? "Correct. " + STRING_NAMES[q.s] + " string, fret " + q.f + " is " + name + "."
        : "Not quite. You picked " + noteLabel(ans.pickedPc ?? 0, flats) + ". The answer is " + name + ".";
    } else {
      const spots = FRETS.filter((f) => pcOf(q.s, f) === pcOf(q.s, q.f));
      const where = spots.map((f) => (f === 0 ? "the open string" : "fret " + f)).join(" and ");
      feedback = ans.correct
        ? "Correct. " + name + " is at " + where + " on the " + STRING_NAMES[q.s] + " string."
        : "Not quite. Fret " + ans.pickedFret + " there is " + noteLabel(pcOf(q.s, ans.pickedFret ?? 0), flats) + ". " + name + " is at " + where + ".";
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {([
          { value: "explore", label: "Explore" },
          { value: "quiz", label: "Name the note" },
          { value: "reverse", label: "Find the fret" },
        ] as { value: Mode; label: string }[]).map((o) => (
          <button key={o.value} type="button" aria-pressed={mode === o.value} onClick={() => switchMode(o.value)}
            style={{
              minHeight: 48, padding: "8px 4px", borderRadius: t.radius.md,
              border: "1px solid " + (mode === o.value ? t.fill.accent : t.border.default),
              background: mode === o.value ? t.fill.accent : t.bg.elevated,
              color: mode === o.value ? t.text.onColor : t.text.primary,
              fontFamily: t.font.family, fontSize: 14, fontWeight: t.weight.semibold,
              cursor: "pointer", touchAction: "manipulation",
            }}>
            {o.label}
          </button>
        ))}
      </div>

      {mode === "explore" ? (
        <>
          <Row label="Notes shown">
            <Chip label="All notes" on={show === "all"} onClick={() => setShow("all")} />
            <Chip label="Natural notes" on={show === "natural"} onClick={() => setShow("natural")} />
            <Chip label="Hide notes" on={show === "none"} onClick={() => setShow("none")} />
          </Row>
          <Toggle label="Show flats too" value={flats} onChange={setFlats} />
          <div style={{ fontFamily: t.font.family, fontSize: 16, color: t.text.primary, minHeight: 24 }}>
            {sel
              ? STRING_NAMES[sel.s] + " string, " + (sel.f === 0 ? "open" : "fret " + sel.f) + ": " + noteLabel(pcOf(sel.s, sel.f), flats)
              : "Tap any fret to see and hear its note."}
          </div>
        </>
      ) : (
        <>
          <Row label="Strings in the quiz">
            {STRING_NAMES.map((nm, s) => (
              <Chip key={nm} label={nm} on={strings[s]} onClick={() => toggleString(s)} />
            ))}
          </Row>
          <Row label="Presets">
            <Chip label="Low E and A only" on={strings[0] && strings[1] && !strings[2] && !strings[3] && !strings[4] && !strings[5]} onClick={() => { const n = [true, true, false, false, false, false]; setStrings(n); newQuestion(n, range, null); }} />
            <Chip label="All strings" on={strings.every((v) => v)} onClick={() => { const n = [true, true, true, true, true, true]; setStrings(n); newQuestion(n, range, null); }} />
          </Row>
          <Row label="Frets">
            {(["0-5", "5-12", "7-12", "0-12", "12-15", "0-15"] as Range[]).map((r) => (
              <Chip key={r} label={r.replace("-", " to ")} on={range === r} onClick={() => changeRange(r)} />
            ))}
          </Row>
          <Toggle label="Show flats too" value={flats} onChange={setFlats} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "center" }}>
            <span style={statStyle}>Score {score.right}/{score.asked}</span>
            <span style={statStyle}>Streak {score.streak}</span>
            <span style={statStyle}>Best {score.best}</span>
            <Button label="Reset score" variant="quiet" onClick={resetScore} />
          </div>
          <div style={{ fontFamily: t.font.family, fontSize: 18, fontWeight: t.weight.semibold, color: t.text.primary }}>{prompt}</div>
        </>
      )}

      <Fretboard labelFor={labelFor} markFor={markFor} onTap={onTap} dimStrings={dim} range={mode === "explore" ? undefined : bounds(range)} />
      <div style={{ fontSize: 12, color: t.text.tertiary, fontFamily: t.font.family }}>
        Fret numbers are on the left. The dots on the wood mark frets 3, 5, 7, 9 and 15, with two dots at fret 12. Fret 0 means the open string, above the cream-coloured nut.
      </div>

      {mode === "quiz" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
          {SHARPS.map((nm, pc) => {
            let bg = t.bg.elevated;
            let fg = t.text.primary;
            let border = t.border.default;
            if (ans && q) {
              if (pc === pcOf(q.s, q.f)) {
                bg = INK.correct;
                fg = "#ffffff";
                border = INK.correct;
              } else if (pc === ans.pickedPc) {
                bg = INK.wrong;
                fg = "#ffffff";
                border = INK.wrong;
              }
            }
            return (
              <button
                key={nm}
                type="button"
                onClick={() => answerNote(pc)}
                style={{
                  minHeight: 52,
                  padding: "4px 2px",
                  borderRadius: t.radius.xl,
                  border: "1px solid " + border,
                  background: bg,
                  color: fg,
                  fontFamily: t.font.family,
                  fontSize: flats && !NATURAL[pc] ? 15 : 17,
                  fontWeight: t.weight.semibold,
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                {flats && !NATURAL[pc] ? (
                  <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
                    <span>{nm}</span>
                    <span style={{ fontSize: 12 }}>{FLATS[pc]}</span>
                  </span>
                ) : nm}
              </button>
            );
          })}
        </div>
      ) : null}

      {mode !== "explore" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={ans ? feedbackStyle(ans.correct) : { fontFamily: t.font.family, fontSize: 15, color: t.text.secondary, minHeight: 22 }}>
            {ans ? feedback : mode === "reverse" ? "Only frets on the named string count." : "Choose the note from the buttons below."}
          </div>
          {ans ? <Button label="Next question" variant="primary" onClick={() => newQuestion(strings, range, q)} /> : null}
          {!ans ? <Button label="Skip" variant="quiet" onClick={() => newQuestion(strings, range, q)} /> : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------- Exercise diagrams ----------
type MiniNote = { s: number; f: number; label: string; root?: boolean };
type PlayNote = (s: number, f: number) => void;

function tapKeys(e: KeyboardEvent<SVGGElement>, action: () => void) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    action();
  }
}

function MiniNeck(props: {
  id: string;
  frets: number[];
  notes: MiniNote[];
  play: PlayNote;
  title: string;
  connect?: boolean;
}) {
  const t = useGrokTheme();
  const W = 360;
  const left = 34;
  const right = 356;
  const top = 8;
  const n = props.frets.length;
  const cw = (right - left) / n;
  const gap = n > 8 ? 29 : 33;
  const bottom = top + gap * 6;
  const H = bottom + 29;
  const sy = (s: number) => top + gap * (5 - s + 0.5);
  const sx = (f: number) => left + cw * (props.frets.indexOf(f) + 0.5);
  const r = Math.min(15, cw / 2 - 0.7, gap / 2 - 2);
  const paint = (name: string) => "url(#" + props.id + "-" + name + ")";

  return (
    <div style={{ width: "100%", maxWidth: 520, margin: "0 auto", display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontFamily: t.font.family, fontSize: 14, fontWeight: t.weight.semibold, color: t.text.primary }}>{props.title}</div>
      <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ display: "block", width: "100%", height: "auto" }} aria-label={props.title}>
        <NeckDefs id={props.id} />
        <rect x={left} y={top} width={right - left} height={bottom - top} rx={4} fill={paint("wood")} stroke="#432616" strokeWidth={1.5} />
        {Array.from({ length: 12 }, (_, i) => {
          const y = top + 7 + i * ((bottom - top - 14) / 11);
          return <path key={i} d={"M " + left + " " + y + " Q 180 " + (y + (i % 2 ? 4 : -4)) + " " + right + " " + y}
            fill="none" stroke="#3f2416" strokeOpacity={0.16} strokeWidth={1.2} />;
        })}
        {props.frets[0] === 0 ? <rect x={left} y={top} width={cw} height={bottom - top} rx={3} fill="#3e281d" /> : null}

        {props.frets.map((f) => {
          if (!MARKERS.includes(f) && f !== 12) return null;
          const ys = f === 12 ? [(sy(1) + sy(2)) / 2, (sy(3) + sy(4)) / 2] : [(sy(2) + sy(3)) / 2];
          return (
            <g key={"dot-" + f}>
              {ys.map((y, i) => <circle key={i} cx={sx(f)} cy={y} r={Math.min(11, cw * 0.32)} fill={paint("pearl")} />)}
            </g>
          );
        })}

        {props.frets.map((f, i) => (
          <g key={"fret-" + f}>
            {f > 0 ? <rect x={left + cw * (i + 1) - 2} y={top} width={4} height={bottom - top} fill={paint("metal")} /> : null}
            <text x={sx(f)} y={bottom + 20} textAnchor="middle" fill={t.text.secondary} fontFamily={t.font.family}
              fontSize={12} fontWeight={MARKERS.includes(f) || f === 12 ? 700 : 400}>{f}</text>
          </g>
        ))}
        {props.frets[0] === 0 ? (
          <rect x={left + cw - 4} y={top - 1} width={8} height={bottom - top + 2} rx={1.5} fill="#f3e7c8" stroke="#bbaa85" strokeWidth={0.8} />
        ) : (
          <rect x={left} y={top} width={3} height={bottom - top} fill={paint("metal")} />
        )}

        {[0, 1, 2, 3, 4, 5].map((s) => (
          <g key={"s-" + s}>
            <text x={left - 12} y={sy(s)} textAnchor="middle" dominantBaseline="central" fill={t.text.primary}
              fontFamily={t.font.family} fontSize={13} fontWeight={600}>{STRING_SHORT[s]}</text>
            <line x1={left} y1={sy(s)} x2={right} y2={sy(s)} stroke={s < 4 ? "#dfc49a" : "#e5e7e8"}
              strokeWidth={STRING_WIDTH[s] * 0.72} />
          </g>
        ))}

        {props.connect && props.notes.length === 2 ? (
          <line x1={sx(props.notes[0].f)} y1={sy(props.notes[0].s)} x2={sx(props.notes[1].f)} y2={sy(props.notes[1].s)}
            stroke="#fff4dc" strokeWidth={2.5} strokeDasharray="5 4" />
        ) : null}

        {props.notes.map((note) => (
          <g key={note.s + "-" + note.f} role="button" tabIndex={0}
            aria-label={STRING_NAMES[note.s] + " string, fret " + note.f + ", " + SHARPS[pcOf(note.s, note.f)]}
            style={{ cursor: "pointer", touchAction: "manipulation" }}
            onClick={() => props.play(note.s, note.f)}
            onKeyDown={(e: KeyboardEvent<SVGGElement>) => tapKeys(e, () => props.play(note.s, note.f))}>
            <rect x={sx(note.f) - cw / 2} y={sy(note.s) - gap / 2} width={cw} height={gap} fill="transparent" />
            <circle cx={sx(note.f)} cy={sy(note.s)} r={r}
              fill={note.root ? INK.root : INK.bone}
              stroke={note.root ? "#ffe8c7" : "#3c261a"} strokeWidth={1.5} />
            <text x={sx(note.f)} y={sy(note.s)} textAnchor="middle" dominantBaseline="central"
              fill={note.root ? "#ffffff" : INK.ink} fontFamily={t.font.family}
              fontSize={n > 8 ? 10 : 12} fontWeight={700}>
              {note.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function DiagramLegend(props: { root: string; other?: string }) {
  const t = useGrokTheme();
  const items = [{ color: INK.root, label: props.root }];
  if (props.other) items.push({ color: INK.bone, label: props.other });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", color: t.text.secondary, fontFamily: t.font.family, fontSize: 13 }}>
      {items.map((item) => (
        <span key={item.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: t.radius.full, background: item.color, border: "1px solid " + t.border.default }} />
          {item.label}
        </span>
      ))}
      <span>Tap a marked note to hear it.</span>
    </div>
  );
}

function FindNoteDiagram(props: { play: PlayNote }) {
  const t = useGrokTheme();
  const [pc, setPc] = useState(0);
  const notes: MiniNote[] = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 12; f++) {
      if (pcOf(s, f) === pc) notes.push({ s, f, label: SHARPS[pc], root: true });
    }
  }

  // A horizontal overview of all twelve frets, followed by larger taps for each string.
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Row label="Show every occurrence of">
        {SHARPS.map((nm, i) => (
          <button key={nm} type="button" aria-pressed={pc === i} onClick={() => setPc(i)}
            style={{
              flex: "1 1 44px", minWidth: 44, minHeight: 44, padding: 0,
              borderRadius: t.radius.full,
              border: "1px solid " + (pc === i ? t.fill.accent : t.border.default),
              background: pc === i ? t.fill.accent : t.bg.elevated,
              color: pc === i ? t.text.onColor : t.text.primary,
              fontFamily: t.font.family, fontSize: 15, fontWeight: t.weight.medium,
              cursor: "pointer", touchAction: "manipulation",
            }}>
            {nm}
          </button>
        ))}
      </Row>
      <MiniNeck id="find-neck" frets={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} notes={notes} play={props.play}
        title={"Every " + SHARPS[pc] + " from frets 0 to 12"} />
      <Row label="Notes on each string">
        {[0, 1, 2, 3, 4, 5].map((s) => {
          const ns = notes.filter((n) => n.s === s);
          return ns.map((n) => (
            <Chip key={s + "-" + n.s + "-" + n.f}
              label={STRING_NAMES[s] + ": " + (n.f === 0 ? "open" : "fret " + n.f)}
              on={false} onClick={() => props.play(s, n.f)} />
          ));
        })}
      </Row>
    </div>
  );
}

function OctaveDiagram(props: { play: PlayNote }) {
  const [root, setRoot] = useState(0);
  const shift = root < 2 ? 2 : 3;
  const name = SHARPS[pcOf(root, 5)];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Row label="Start the shape on">
        {[0, 1, 2, 3].map((s) => (
          <Chip key={s} label={STRING_NAMES[s]} on={root === s} onClick={() => setRoot(s)} />
        ))}
      </Row>
      <MiniNeck id="octave-neck" frets={[4, 5, 6, 7, 8, 9]} connect play={props.play}
        title={"Root on " + STRING_NAMES[root] + ": two strings over, " + shift + " frets up"}
        notes={[
          { s: root, f: 5, label: name, root: true },
          { s: root + 2, f: 5 + shift, label: name },
        ]} />
      <DiagramLegend root="Root, fret 5" other={"Same note one octave higher, fret " + (5 + shift)} />
    </div>
  );
}

function PentatonicDiagram(props: { play: PlayNote }) {
  const [base, setBase] = useState(12);
  const offsets = [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]];
  const notes: MiniNote[] = offsets.flatMap((pair, s) =>
    pair.map((o) => {
      const pc = pcOf(s, base + o);
      return { s, f: base + o, label: SHARPS[pc], root: pc === 4 };
    })
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Row>
        <Chip label="Frets 12 to 15" on={base === 12} onClick={() => setBase(12)} />
        <Chip label="Open position" on={base === 0} onClick={() => setBase(0)} />
      </Row>
      <MiniNeck id="penta-neck" frets={[base, base + 1, base + 2, base + 3]} notes={notes} play={props.play}
        title={base === 12 ? "E minor pentatonic, box 1 at fret 12" : "E minor pentatonic, open position"} />
      <DiagramLegend root="Root E" other="Other scale notes" />
    </div>
  );
}

function ChromaticDiagram(props: { play: PlayNote }) {
  const t = useGrokTheme();
  const [shift, setShift] = useState(1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Row label="Starting position, low E string">
        <Chip label="Previous position" on={false} onClick={() => setShift((v) => Math.max(1, v - 1))} />
        <Chip label="Next position" on={false} onClick={() => setShift((v) => Math.min(9, v + 1))} />
      </Row>
      <MiniNeck id="chromatic-neck"
        frets={[shift, shift + 1, shift + 2, shift + 3]}
        notes={[0, 1, 2, 3].map((i) => ({ s: 0, f: shift + i, label: String(shift + i) }))}
        play={props.play}
        title={"Low E frets " + [0, 1, 2, 3].map((i) => shift + i).join(", ")} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6, textAlign: "center", fontFamily: t.font.family }}>
        {["Index", "Middle", "Ring", "Pinky"].map((name, i) => (
          <div key={name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{ width: 32, height: 32, borderRadius: t.radius.full, display: "flex", alignItems: "center", justifyContent: "center",
              background: t.fill.accent, color: t.text.onColor, fontWeight: t.weight.semibold }}>
              {i + 1}
            </div>
            <span style={{ fontSize: 12, color: t.text.primary }}>{name}: fret {shift + i}</span>
            <span style={{ fontSize: 12, color: t.text.secondary }}>{i % 2 === 0 ? "Down pick" : "Up pick"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PickingDiagram(props: { play: PlayNote }) {
  const t = useGrokTheme();
  return (
    <svg viewBox="0 0 360 158" width="100%" style={{ display: "block", width: "100%", maxWidth: 520, height: "auto", margin: "0 auto" }}
      aria-label="Alternate picking: eight open low E notes, alternating down and up strokes">
      <NeckDefs id="pick-neck" />
      <rect x={4} y={61} width={352} height={42} rx={5} fill="url(#pick-neck-wood)" />
      <line x1={4} y1={82} x2={356} y2={82} stroke="#dfc49a" strokeWidth={3.8} />
      {Array.from({ length: 8 }, (_, i) => {
        const x = 26 + i * 44;
        const down = i % 2 === 0;
        return (
          <g key={i} onClick={() => props.play(0, 0)} role="button" tabIndex={0}
            aria-label={(down ? "Downstroke" : "Upstroke") + ", open low E"}
            style={{ cursor: "pointer" }}
            onKeyDown={(e: KeyboardEvent<SVGGElement>) => tapKeys(e, () => props.play(0, 0))}>
            <rect x={x - 21} y={0} width={42} height={158} fill="transparent" />
            <path d={down ? ("M " + x + " 12 V 51 M " + (x - 8) + " 41 L " + x + " 51 L " + (x + 8) + " 41")
              : ("M " + x + " 51 V 12 M " + (x - 8) + " 22 L " + x + " 12 L " + (x + 8) + " 22")}
              fill="none" stroke={t.text.primary} strokeWidth={3}
              strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={x} cy={82} r={15} fill={down ? INK.root : INK.bone} stroke="#3c261a" strokeWidth={1.5} />
            <text x={x} y={82} textAnchor="middle" dominantBaseline="central" fill={down ? "#ffffff" : INK.ink}
              fontFamily={t.font.family} fontSize={13} fontWeight={700}>0</text>
            <text x={x} y={124} textAnchor="middle" fill={t.text.primary} fontFamily={t.font.family} fontSize={12}>
              {down ? "Down" : "Up"}
            </text>
            <text x={x} y={148} textAnchor="middle" fill={t.text.secondary} fontFamily={t.font.family} fontSize={12}>
              {down ? String(i / 2 + 1) : "and"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const ROUTINE = [
  { minutes: 5, title: "Note drills", detail: "Name the note and Find the fret" },
  { minutes: 3, title: "Warm-up", detail: "Chromatic 1-2-3-4" },
  { minutes: 4, title: "Technique or scales", detail: "Alternate picking or E minor pentatonic" },
  { minutes: 8, title: "Songs", detail: "Guns N' Roses or Pearl Jam" },
];

function RoutineVisual() {
  const t = useGrokTheme();
  const colors = [t.dataviz.categorical[0], t.dataviz.categorical[1], t.dataviz.categorical[2], t.dataviz.other];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", width: "100%", height: 30, gap: 3 }} aria-label="20-minute practice timeline">
        {ROUTINE.map((r, i) => (
          <div key={r.title} style={{ flex: r.minutes + " 1 0", minWidth: 0, borderRadius: t.radius.sm, background: colors[i] }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
        {ROUTINE.map((r, i) => (
          <div key={r.title} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontFamily: t.font.family }}>
            <span style={{ flex: "0 0 auto", width: 12, height: 12, marginTop: 5, borderRadius: t.radius.full, background: colors[i] }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: t.weight.semibold, color: t.text.primary }}>{r.minutes} min · {r.title}</div>
              <div style={{ fontSize: 13, color: t.text.secondary }}>{r.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Metronome ----------
function Metronome(props: { holder: AudioHolder }) {
  const t = useGrokTheme();
  const [bpm, setBpm] = useState(70);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  useEffect(() => {
    if (!running) return;
    const ctx = getCtx(props.holder);
    if (!ctx) return;
    let next = ctx.currentTime + 0.08;
    let count = 0;
    const timers: number[] = [];
    const tick = () => {
      while (next < ctx.currentTime + 0.12) {
        const b = count % 4;
        clickAt(ctx, next, b === 0);
        const delay = Math.max(0, (next - ctx.currentTime) * 1000);
        const id = window.setTimeout(() => setBeat(b + 1), delay);
        timers.push(id);
        count++;
        next += 60 / bpmRef.current;
      }
    };
    tick();
    const iv = window.setInterval(tick, 25);
    return () => {
      window.clearInterval(iv);
      timers.forEach((id) => window.clearTimeout(id));
      setBeat(0);
    };
  }, [running]);

  const change = (d: number) => setBpm((b) => Math.min(200, Math.max(40, b + d)));

  const stepBtn = (label: string, d: number) => (
    <button
      type="button"
      onClick={() => change(d)}
      aria-label={(d > 0 ? "Increase" : "Decrease") + " tempo by " + Math.abs(d)}
      style={{
        minWidth: 56,
        minHeight: 48,
        borderRadius: t.radius.md,
        border: "1px solid " + t.border.default,
        background: t.bg.elevated,
        color: t.text.primary,
        fontFamily: t.font.family,
        fontSize: 16,
        fontWeight: t.weight.medium,
        cursor: "pointer",
        touchAction: "manipulation",
      }}
    >
      {label}
    </button>
  );

  const angle = running && beat > 0 ? (beat % 2 === 1 ? -26 : 26) : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
        <svg viewBox="0 0 150 166" width="150" height="166" style={{ display: "block", flex: "0 0 auto" }}
          role="img" aria-label={running ? "Metronome running, beat " + beat + " of 4" : "Metronome stopped"}>
          <path d="M 55 8 H 95 L 132 153 H 18 Z" fill="url(#metro-wood)" stroke="#432616" strokeWidth={2} strokeLinejoin="round" />
          <defs>
            <linearGradient id="metro-wood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#5a321e" />
              <stop offset="0.5" stopColor="#925c37" />
              <stop offset="1" stopColor="#5a321e" />
            </linearGradient>
          </defs>
          <path d="M 59 20 H 91 L 118 143 H 32 Z" fill="#f3e7c8" />
          {Array.from({ length: 7 }, (_, i) => (
            <line key={i} x1={i % 2 === 0 ? 61 : 65} x2={i % 2 === 0 ? 89 : 85}
              y1={34 + i * 13} y2={34 + i * 13} stroke="#8b6b4d" strokeWidth={1.5} />
          ))}
          <g style={{
            transform: "rotate(" + angle + "deg)",
            transformOrigin: "75px 132px",
            transformBox: "view-box",
            transition: running ? "transform " + Math.round(60000 / bpm) + "ms ease-in-out" : "none",
          }}>
            <line x1={75} y1={132} x2={75} y2={22} stroke="#29231f" strokeWidth={3.5} strokeLinecap="round" />
            <path d={"M 66 " + (44 + ((bpm - 40) / 160) * 44) + " h 18 l -2 14 h -14 Z"}
              fill={INK.root} stroke="#4b2918" strokeWidth={1} />
          </g>
          <circle cx={75} cy={132} r={7} fill="#e1e3e4" stroke="#55595c" strokeWidth={2} />
          <rect x={12} y={150} width={126} height={11} rx={3} fill="#432616" />
        </svg>
        <div style={{ flex: "1 1 130px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontFamily: t.font.family, fontSize: 40, fontWeight: t.weight.semibold, color: t.text.primary }}>{bpm}</span>
            <span style={{ fontFamily: t.font.family, fontSize: 15, color: t.text.secondary }}>BPM</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }} aria-label="Beat indicator">
            {[1, 2, 3, 4].map((b) => (
              <div key={b} style={{
                aspectRatio: "1 / 1", maxWidth: 44, width: "100%", boxSizing: "border-box",
                borderRadius: t.radius.full,
                display: "flex", alignItems: "center", justifyContent: "center",
                border: "2px solid " + (beat === b ? (b === 1 ? INK.root : t.fill.accent) : t.border.strong),
                background: beat === b ? (b === 1 ? INK.root : t.fill.accent) : t.bg.elevated,
                color: beat === b ? (b === 1 ? "#ffffff" : t.text.onColor) : t.text.secondary,
                fontFamily: t.font.family, fontSize: 16, fontWeight: t.weight.semibold,
                transform: beat === b ? "scale(1.08)" : "scale(1)",
              }}>
                {b}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {stepBtn("-5", -5)}
        {stepBtn("-1", -1)}
        {stepBtn("+1", 1)}
        {stepBtn("+5", 5)}
      </div>
      <input
        type="range"
        min={40}
        max={200}
        step={1}
        value={bpm}
        aria-label="Tempo in beats per minute"
        onChange={(e) => setBpm(Number(e.target.value))}
        style={{ width: "100%", height: 44, accentColor: t.fill.accent }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Button label={running ? "Stop" : "Start"} variant="primary" icon={running ? undefined : "play"} onClick={() => setRunning((r) => !r)} />
      </div>
      <div style={{ fontSize: 13, color: t.text.secondary, fontFamily: t.font.family }}>Beat 1 of each group of four has a higher click.</div>
    </div>
  );
}

// ---------- Page ----------
export default function App() {
  const [sound, setSound] = useState(true);
  const holder = useRef<AudioContext | null>(null);
  const play: PlayNote = (s: number, f: number) => {
    if (sound) pluck(holder, freqOf(s, f));
  };

  return (
    <Page title="Guitar fretboard trainer" summary="Learn every note on the neck, quiz yourself on it, and work through short rock practice exercises with a built-in metronome.">
      <Section heading="Fretboard trainer">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Toggle label="Note sounds" value={sound} onChange={setSound} />
          <Text>Standard tuning, low E to high E, frets 0 to 15. Scores last for this visit only.</Text>
          <Trainer sound={sound} holder={holder} />
        </div>
      </Section>

      <Section heading="Practice exercises">
        <Text>Short drills for an intermediate rock player. Use the metronome below and raise the tempo only while every note stays clean.</Text>

        <Section heading="Find every C on all six strings">
          <Text>Pick a note, C to start. On each string from low E to high E, play every place that note appears between the open string and fret 12, and say its name out loud. Then go back down. Once C is easy, switch to G, then A, then a sharp such as F#.</Text>
          <FindNoteDiagram play={play} />
          <Text>Check yourself with the Explore mode set to Natural notes, or use Find the fret and ask for the same note on different strings.</Text>
        </Section>

        <Section heading="Octave shapes for finding notes">
          <Text>If you know a note on the low E or A string, the same note an octave higher sits two strings over and two frets up. If the shape starts on the D or G string, the octave is two strings over and three frets up, because the G and B strings are tuned a third apart instead of a fourth. Learn the low E and A strings first, then use these shapes to name notes on the D, G, B and high E strings.</Text>
          <OctaveDiagram play={play} />
          <Text>Example: fret 5 on the low E string is A, so fret 7 on the D string is also A. Fret 5 on the D string is G, so fret 8 on the B string is also G.</Text>
        </Section>

        <Section heading="Chromatic 1-2-3-4 warm-up">
          <Text>Use one finger per fret: index on fret 1, middle on 2, ring on 3, pinky on 4. Play frets 1, 2, 3, 4 on the low E string, then shift up one fret and play 2, 3, 4, 5, and keep going to fret 12. Come back down, then move to the A string and repeat. Alternate pick every note, keep fingers close to the frets, and press just hard enough for a clean note. Start around 60 BPM, one note per click.</Text>
          <ChromaticDiagram play={play} />
        </Section>

        <Section heading="E minor pentatonic, box 1">
          <Text>E minor pentatonic is E, G, A, B, D. Box 1 is the most common rock lead shape, and it sits at frets 12 to 15 in E, with the root E on the low E string at fret 12. The same shape at the open position, frets 0 to 3, gives the identical notes an octave lower. Play it up and down slowly, then start making short phrases: bend the G string at fret 14 up a whole step, add vibrato on held notes, and land phrases on the root E. Minor pentatonic box 1 is the core vocabulary of much of the lead playing in Guns N' Roses and Pearl Jam solos, so once the shape is under your fingers, move it to other roots, such as A at fret 5 or D at fret 10.</Text>
          <PentatonicDiagram play={play} />
        </Section>

        <Section heading="Alternate picking drill">
          <Text>Pick strictly down, up, down, up, and keep the pick moving in a steady small motion even between strings. Play eight notes on each open string, low E to high E and back. Then play the chromatic pattern above with alternate picking. Start at 60 BPM with one note per click, then two notes per click, and add 5 BPM when a tempo feels easy.</Text>
          <PickingDiagram play={play} />
        </Section>

        <Section heading="A 20-minute daily routine">
          <RoutineVisual />
          <Text>Five minutes on notes: one round of Name the note and one of Find the fret, starting with low E and A, frets 0 to 5, and widening as your score climbs. Three minutes on the chromatic 1-2-3-4 warm-up with the metronome. Four minutes on alternate picking or E minor pentatonic box 1, alternating days. Eight minutes on a Guns N' Roses or Pearl Jam song, naming the notes of the riff or lick you are working on as you play it.</Text>
        </Section>
      </Section>

      <Section heading="Metronome">
        <Metronome holder={holder} />
      </Section>
    </Page>
  );
}


</cursor_untrusted_data_1337>