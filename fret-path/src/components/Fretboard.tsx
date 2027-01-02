"use client";

import { memo, useRef, useState, type KeyboardEvent } from "react";
import { STRING_LABELS, STRING_SHORT, midiAt, noteLabel, noteName, spotLabel, type AccidentalStyle } from "@/lib/theory";

export type Tone = "target" | "good" | "bad" | "hint" | "root" | "missed";
export type Mark = { string: number; fret: number; tone?: Tone; label?: string };

const INLAYS = new Set([3, 5, 7, 9, 15, 17]);
const STRINGS = [0, 1, 2, 3, 4, 5];
const TONE_TEXT: Partial<Record<Tone, string>> = { target: "highlighted", good: "correct", bad: "wrong", missed: "missed", hint: "reference", root: "root" };
const TONE_GLYPH: Partial<Record<Tone, string>> = { good: "✓", bad: "✕" };

const LEFT = 66;
const GAP = 50;
const stringX = (s: number) => LEFT + s * GAP;

export const Fretboard = memo(function Fretboard({
  fretMin,
  fretMax,
  marks,
  activeStrings,
  showNames = false,
  nameStyle = "sharp",
  tuningOffset = 0,
  onTap,
  selectable = false,
  label = "Guitar fretboard",
}: {
  fretMin: number;
  fretMax: number;
  marks: Mark[];
  activeStrings?: number[];
  showNames?: boolean;
  nameStyle?: AccidentalStyle;
  tuningOffset?: number;
  onTap?: (string: number, fret: number) => void;
  selectable?: boolean;
  label?: string;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [focus, setFocus] = useState<string | null>(null);

  const showOpen = fretMin <= 0;
  const first = Math.max(1, fretMin);
  const count = fretMax - first + 1;
  const rowH = count > 10 ? 34 : count > 7 ? 38 : 42;
  const top = 24;
  const nutY = showOpen ? top + rowH + 4 : top + 6;
  const bottom = nutY + count * rowH;
  const height = bottom + 10;
  const rows = Array.from({ length: fretMax - Math.max(0, fretMin) + 1 }, (_, i) => Math.max(0, fretMin) + i);
  const mid = (fret: number) => (fret === 0 ? top + rowH / 2 : nutY + (fret - first) * rowH + rowH / 2);

  const byKey = new Map(marks.map((m) => [`${m.string}:${m.fret}`, m]));
  const enabled = STRINGS.filter((s) => !activeStrings || activeStrings.includes(s));
  const interactive = Boolean(onTap);
  const focusKey = focus && enabled.includes(Number(focus.split(":")[0])) && rows.includes(Number(focus.split(":")[1])) ? focus : `${enabled[0]}:${rows[0]}`;

  function onKey(event: KeyboardEvent, string: number, fret: number) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onTap?.(string, fret);
      return;
    }
    let s = string;
    let f = fret;
    const i = enabled.indexOf(string);
    if (event.key === "ArrowDown") f = Math.min(fretMax, fret + 1);
    else if (event.key === "ArrowUp") f = Math.max(rows[0], fret - 1);
    else if (event.key === "ArrowRight") s = enabled[Math.min(enabled.length - 1, i + 1)];
    else if (event.key === "ArrowLeft") s = enabled[Math.max(0, i - 1)];
    else if (event.key === "Home") f = rows[0];
    else if (event.key === "End") f = fretMax;
    else return;
    event.preventDefault();
    svg.current?.querySelector<SVGGElement>(`[data-cell="${s}:${f}"]`)?.focus();
  }

  const describe = (m: Mark) => {
    const tone = m.tone ?? "target";
    const name = m.label ?? (showNames ? noteLabel(midiAt(m.string, m.fret, tuningOffset), nameStyle) : "");
    return `${spotLabel(m)}${name ? ` (${name})` : ""}${TONE_TEXT[tone] ? `, ${TONE_TEXT[tone]}` : ""}`;
  };
  const summary = `${label}, frets ${fretMin} to ${fretMax}.${marks.length ? ` Marked: ${marks.slice(0, 30).map(describe).join("; ")}.` : ""}`;

  return (
    <svg
      ref={svg}
      className="neck"
      viewBox={`0 0 348 ${height}`}
      role={interactive ? "group" : "img"}
      aria-label={interactive ? `${summary} Use arrow keys to move and Enter to choose.` : summary}
    >
      <rect x="40" y={top - 2} width="302" height={height - top} rx="12" fill="#6e3b20" />
      {rows.map((fret) => (
        <g key={fret} aria-hidden="true">
          {fret > 0 && <rect x="42" y={mid(fret) + rowH / 2 - 1.5} width="298" height="3" fill="#cfd6de" />}
          <text x="32" y={mid(fret) + 5} textAnchor="end" className="fret-num">{fret}</text>
          {INLAYS.has(fret) && <circle cx={stringX(2.5)} cy={mid(fret)} r="5" fill="#e9dcc4" opacity="0.7" />}
          {fret === 12 && [1.5, 3.5].map((s) => <circle key={s} cx={stringX(s)} cy={mid(fret)} r="5" fill="#e9dcc4" opacity="0.7" />)}
        </g>
      ))}
      <rect x="42" y={nutY - (showOpen ? 5 : 2)} width="298" height={showOpen ? 7 : 3} fill={showOpen ? "#f4e6c4" : "#cfd6de"} />
      {STRINGS.map((s) => {
        const on = enabled.includes(s);
        return (
          <g key={s} aria-hidden="true">
            <text x={stringX(s)} y="15" className={`string-name ${on && activeStrings ? "on" : ""}`}>
              {tuningOffset ? noteName(midiAt(s, 0, tuningOffset), "flat") : STRING_SHORT[s]}
            </text>
            <line x1={stringX(s)} x2={stringX(s)} y1={top + 2} y2={bottom + 4} stroke="#f6efe2" strokeWidth={3.6 - s * 0.45} opacity={on ? 0.9 : 0.3} />
          </g>
        );
      })}
      {rows.map((fret) =>
        STRINGS.map((s) => {
          const key = `${s}:${fret}`;
          const mark = byKey.get(key);
          const live = interactive && enabled.includes(s);
          if (!mark && !live) return null;
          const x = stringX(s);
          const y = mid(fret);
          const tone = mark?.tone ?? "target";
          const text = mark ? (mark.label ?? (showNames ? noteName(midiAt(s, fret, tuningOffset), nameStyle === "flat" ? "flat" : "sharp") : TONE_GLYPH[tone])) : undefined;
          return (
            <g
              key={key}
              data-cell={key}
              data-tone={mark ? tone : undefined}
              className={live ? "cell" : undefined}
              role={live ? "button" : undefined}
              tabIndex={live ? (key === focusKey ? 0 : -1) : undefined}
              aria-label={live ? `${fret === 0 ? `Open ${STRING_LABELS[s]} string` : `${STRING_LABELS[s]} string, fret ${fret}`}${mark?.label ? `, ${mark.label}` : ""}` : undefined}
              aria-pressed={live && selectable ? tone === "target" && Boolean(mark) : undefined}
              onClick={live ? () => onTap?.(s, fret) : undefined}
              onKeyDown={live ? (e) => onKey(e, s, fret) : undefined}
              onFocus={live ? () => setFocus(key) : undefined}
            >
              {live && <rect className="hit" x={x - GAP / 2} y={y - rowH / 2} width={GAP} height={rowH} rx="8" fill="transparent" />}
              {mark && <circle cx={x} cy={y} r={Math.min(15, rowH / 2 - 2)} className={`dot ${tone}`} />}
              {text && <text x={x} y={y + 4.5} className={`note-name ${tone}`}>{text}</text>}
            </g>
          );
        }),
      )}
    </svg>
  );
});
