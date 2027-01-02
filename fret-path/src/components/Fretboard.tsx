"use client";

import { memo, useRef, useState, type KeyboardEvent } from "react";
import { STRING_SHORT, describePosition, midiAt, noteLabel, noteName, type AccidentalStyle } from "@/lib/theory";

export type Tone = "target" | "good" | "bad" | "hint" | "missed" | "now";
export type Mark = { string: number; fret: number; tone?: Tone; label?: string };

const INLAYS = new Set([3, 5, 7, 9, 15, 17]);
const STRINGS = [0, 1, 2, 3, 4, 5];
const GLYPH: Partial<Record<Tone, string>> = { good: "✓", bad: "✕", missed: "!" };
const TONE_TEXT: Record<Tone, string> = {
  target: "highlighted",
  good: "correct",
  bad: "incorrect",
  hint: "marked",
  missed: "missed",
  now: "playing",
};

const LEFT = 58;
const GAP = 50;
const stringX = (string: number) => LEFT + string * GAP;

export function describeMarks(marks: Mark[]): string {
  if (!marks.length) return "Guitar fretboard";
  const shown = marks.slice(0, 12).map((m) => `${describePosition(m)} (${m.label && m.label !== "?" ? `${m.label}, ` : ""}${TONE_TEXT[m.tone ?? "target"]})`);
  return `Guitar fretboard. ${shown.join("; ")}${marks.length > 12 ? `; and ${marks.length - 12} more` : ""}.`;
}

export const Fretboard = memo(function Fretboard({
  fretMin,
  fretMax,
  marks,
  activeStrings,
  nameStyle = "sharp",
  tuningOffset = 0,
  multi = false,
  onTap,
}: {
  fretMin: number;
  fretMax: number;
  marks: Mark[];
  activeStrings?: number[];
  nameStyle?: AccidentalStyle;
  tuningOffset?: number;
  multi?: boolean;
  onTap?: (string: number, fret: number) => void;
}) {
  const showOpen = fretMin <= 0;
  const first = Math.max(0, fretMin);
  const firstFretted = Math.max(1, fretMin);
  const frets: number[] = [];
  for (let fret = firstFretted; fret <= fretMax; fret++) frets.push(fret);

  const interactive = Boolean(onTap);
  const enabled = activeStrings ? [...activeStrings].sort((a, b) => a - b) : STRINGS;
  const [focus, setFocus] = useState({ string: enabled[0], fret: first });
  const svg = useRef<SVGSVGElement>(null);
  const focusString = enabled.includes(focus.string) ? focus.string : enabled[0];
  const focusFret = Math.min(fretMax, Math.max(first, focus.fret));

  const top = 24;
  const nutY = showOpen ? top + 44 : top + 8;
  const fretH = frets.length > 10 ? 32 : frets.length > 7 ? 36 : 42;
  const radius = Math.min(15, fretH / 2 - 2);
  const bottom = nutY + frets.length * fretH;
  const height = bottom + 10;
  const spaceTop = (fret: number) => nutY + (fret - firstFretted) * fretH;
  const mid = (fret: number) => (fret === 0 ? top + 20 : spaceTop(fret) + fretH / 2);
  const center = (stringX(0) + stringX(5)) / 2;

  const byKey = new Map(marks.map((m) => [`${m.string}:${m.fret}`, m]));

  function move(event: KeyboardEvent, string: number, fret: number) {
    const col = enabled.indexOf(string);
    let next = { string, fret };
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onTap?.(string, fret);
      return;
    }
    if (event.key === "ArrowUp") next = { string, fret: Math.max(first, fret - 1) };
    else if (event.key === "ArrowDown") next = { string, fret: Math.min(fretMax, fret + 1) };
    else if (event.key === "ArrowLeft") next = { string: enabled[Math.max(0, col - 1)], fret };
    else if (event.key === "ArrowRight") next = { string: enabled[Math.min(enabled.length - 1, col + 1)], fret };
    else if (event.key === "Home") next = { string, fret: first };
    else if (event.key === "End") next = { string, fret: fretMax };
    else return;
    event.preventDefault();
    setFocus(next);
    svg.current?.querySelector<SVGGElement>(`[data-cell="${next.string}:${next.fret}"]`)?.focus();
  }

  const cells = showOpen ? [0, ...frets] : frets;

  return (
    <svg
      ref={svg}
      className="neck"
      viewBox={`0 0 340 ${height}`}
      role={interactive ? "group" : "img"}
      aria-label={interactive ? `Guitar fretboard. Use the arrow keys to move and Enter to choose. ${marks.length ? describeMarks(marks) : ""}` : describeMarks(marks)}
    >
      <g aria-hidden="true">
        {STRINGS.map((string) => (
          <text key={string} x={stringX(string)} y="15" className={`string-label ${enabled.includes(string) ? "" : "dim"}`}>
            {tuningOffset ? noteName(midiAt(string, 0, tuningOffset), nameStyle === "both" ? "sharp" : nameStyle) : STRING_SHORT[string]}
          </text>
        ))}
        <rect x="32" y={top} width="302" height={bottom - top + 6} rx="12" fill="#6b3a20" />
        {activeStrings &&
          enabled.map((string) => (
            <rect key={string} x={stringX(string) - 20} y={top + 2} width="40" height={bottom - top + 2} rx="8" fill="#8f5532" />
          ))}
        {showOpen ? (
          <rect x="34" y={nutY - 4} width="298" height="8" rx="2" fill="#f4e6c4" />
        ) : (
          <rect x="34" y={nutY - 2} width="298" height="4" fill="#cfd6de" />
        )}
        {showOpen && (
          <text x="26" y={mid(0) + 5} textAnchor="end" className="fret-num">
            0
          </text>
        )}
        {frets.map((fret) => (
          <g key={fret}>
            <rect x="34" y={spaceTop(fret) + fretH - 1.5} width="298" height="3" fill="#cfd6de" />
            <text x="26" y={mid(fret) + 5} textAnchor="end" className="fret-num">
              {fret}
            </text>
            {INLAYS.has(fret) && <circle cx={center} cy={mid(fret)} r="5" fill="#e9dcc0" opacity="0.8" />}
            {fret === 12 && (
              <>
                <circle cx={center - GAP} cy={mid(fret)} r="5" fill="#e9dcc0" opacity="0.8" />
                <circle cx={center + GAP} cy={mid(fret)} r="5" fill="#e9dcc0" opacity="0.8" />
              </>
            )}
          </g>
        ))}
        {STRINGS.map((string) => (
          <line
            key={string}
            x1={stringX(string)}
            x2={stringX(string)}
            y1={top + 4}
            y2={bottom + 2}
            stroke="#f6efe2"
            strokeWidth={4 - string * 0.5}
            strokeLinecap="round"
            opacity={enabled.includes(string) ? 1 : 0.3}
          />
        ))}
        {[...byKey.values()]
          .filter((m) => m.fret >= first && m.fret <= fretMax)
          .map((m) => {
            const tone = m.tone ?? "target";
            const text = m.label ?? GLYPH[tone];
            return (
              <g key={`${m.string}:${m.fret}`} className={`dot ${tone}`}>
                <circle cx={stringX(m.string)} cy={mid(m.fret)} r={radius} />
                {text && (
                  <text x={stringX(m.string)} y={mid(m.fret) + 4.5} className={text.length > 2 ? "note-name small" : "note-name"}>
                    {text}
                  </text>
                )}
              </g>
            );
          })}
      </g>
      {interactive &&
        enabled.map((string) =>
          cells.map((fret) => {
            const mark = byKey.get(`${string}:${fret}`);
            const y = fret === 0 ? top : spaceTop(fret);
            const h = fret === 0 ? nutY - top : fretH;
            const name = describePosition({ string, fret }).replace(/^the /, "");
            return (
              <g
                key={`${string}:${fret}`}
                className="cell"
                data-cell={`${string}:${fret}`}
                role="button"
                tabIndex={string === focusString && fret === focusFret ? 0 : -1}
                aria-label={name[0].toUpperCase() + name.slice(1)}
                aria-pressed={multi ? Boolean(mark) : undefined}
                onFocus={() => setFocus({ string, fret })}
                onClick={() => onTap?.(string, fret)}
                onKeyDown={(event) => move(event, string, fret)}
              >
                <rect x={stringX(string) - GAP / 2} y={y} width={GAP} height={h} fill="transparent" />
                <circle className="ring" cx={stringX(string)} cy={mid(fret)} r={radius + 1} />
              </g>
            );
          }),
        )}
    </svg>
  );
});

export function namedMark(string: number, fret: number, tone: Tone, style: AccidentalStyle = "sharp", offset = 0): Mark {
  return { string, fret, tone, label: noteLabel(midiAt(string, fret, offset), style === "both" ? "sharp" : style) };
}
