"use client";

import { midiAt, noteLabel, type AccidentalStyle } from "@/lib/theory";

export type Mark = { string: number; fret: number; tone?: "target" | "good" | "bad" | "hint" };

const INLAYS = new Set([3, 5, 7, 9, 15]);

export function Fretboard({
  fretMin,
  fretMax,
  marks,
  activeStrings,
  showNames = false,
  nameStyle = "sharp",
  tuningOffset = 0,
  onTap,
}: {
  fretMin: number;
  fretMax: number;
  marks: Mark[];
  activeStrings?: number[];
  showNames?: boolean;
  nameStyle?: AccidentalStyle;
  tuningOffset?: number;
  onTap?: (string: number, fret: number) => void;
}) {
  const showOpen = fretMin <= 0;
  const firstFretted = Math.max(1, fretMin);
  const frets: number[] = [];
  for (let fret = firstFretted; fret <= fretMax; fret++) frets.push(fret);

  const left = 52;
  const right = 318;
  const nutY = showOpen ? 58 : 22;
  const fretH = 36;
  const height = nutY + frets.length * fretH + 22;
  const stringX = (string: number) => left + (string * (right - left)) / 5;
  const spaceTop = (fret: number) => nutY + (fret - firstFretted) * fretH;
  const spaceMid = (fret: number) => spaceTop(fret) + fretH / 2;

  return (
    <svg className="neck" viewBox={`0 0 348 ${height}`} role="img" aria-label="Guitar fretboard">
      <rect x="36" y="8" width="300" height={height - 14} rx="16" fill="#7a4326" />
      <rect x="42" y="12" width="288" height={height - 22} rx="12" fill="#8d5230" />
      {showOpen && <rect x="44" y={nutY - 7} width="284" height="9" rx="2" fill="#f4e6c4" />}
      {!showOpen && <rect x="44" y={nutY - 3} width="284" height="4" fill="#d5dde6" />}

      {frets.map((fret) => (
        <g key={`wire-${fret}`}>
          <rect x="44" y={spaceTop(fret) + fretH - 2} width="284" height="4" rx="1" fill="#e4e9f0" />
          <text x="32" y={spaceMid(fret) + 4} textAnchor="end" className="fret-num">
            {fret}
          </text>
          {INLAYS.has(fret) && <circle cx="185" cy={spaceMid(fret)} r="5.5" fill="#f7f1e2" />}
          {fret === 12 && (
            <>
              <circle cx="136" cy={spaceMid(fret)} r="5.5" fill="#f7f1e2" />
              <circle cx="234" cy={spaceMid(fret)} r="5.5" fill="#f7f1e2" />
            </>
          )}
        </g>
      ))}

      {showOpen && (
        <text x="32" y="36" textAnchor="end" className="fret-num">
          0
        </text>
      )}

      {[0, 1, 2, 3, 4, 5].map((string) => (
        <line
          key={string}
          x1={stringX(string)}
          x2={stringX(string)}
          y1={showOpen ? 18 : 16}
          y2={height - 16}
          stroke="#f6efe2"
          strokeWidth={4.6 - string * 0.55}
          strokeLinecap="round"
        />
      ))}

      {showOpen &&
        [0, 1, 2, 3, 4, 5].map((string) => (
          <NoteMark
            key={`open-${string}`}
            x={stringX(string)}
            y={32}
            string={string}
            fret={0}
            marks={marks}
            enabled={!activeStrings || activeStrings.includes(string)}
            showNames={showNames}
            nameStyle={nameStyle}
            tuningOffset={tuningOffset}
            onTap={onTap}
            hitY={14}
            hitH={40}
          />
        ))}

      {frets.map((fret) =>
        [0, 1, 2, 3, 4, 5].map((string) => (
          <NoteMark
            key={`${string}-${fret}`}
            x={stringX(string)}
            y={spaceMid(fret)}
            string={string}
            fret={fret}
            marks={marks}
            enabled={!activeStrings || activeStrings.includes(string)}
            showNames={showNames}
            nameStyle={nameStyle}
            tuningOffset={tuningOffset}
            onTap={onTap}
            hitY={spaceTop(fret)}
            hitH={fretH}
          />
        )),
      )}
    </svg>
  );
}

function NoteMark({
  x,
  y,
  string,
  fret,
  marks,
  enabled,
  showNames,
  nameStyle,
  tuningOffset,
  onTap,
  hitY,
  hitH,
}: {
  x: number;
  y: number;
  string: number;
  fret: number;
  marks: Mark[];
  enabled: boolean;
  showNames: boolean;
  nameStyle: AccidentalStyle;
  tuningOffset: number;
  onTap?: (string: number, fret: number) => void;
  hitY: number;
  hitH: number;
}) {
  const mark = marks.find((item) => item.string === string && item.fret === fret);
  return (
    <g>
      {mark && <circle cx={x} cy={y} r="12" className={`dot ${mark.tone ?? "target"}`} />}
      {showNames && (
        <text x={x} y={y + 3.5} className="note-name">
          {noteLabel(midiAt(string, fret, tuningOffset), nameStyle)}
        </text>
      )}
      {onTap && enabled && (
        <rect x={x - 18} y={hitY} width="36" height={hitH} fill="transparent" onClick={() => onTap(string, fret)}>
          <title>{fret === 0 ? `String ${string + 1}, open` : `String ${string + 1}, fret ${fret}`}</title>
        </rect>
      )}
    </g>
  );
}
