import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { horizontalFrame, layoutNeck } from "../music/neckGeometry";
import {
  FRETS,
  MARKERS,
  NATURAL,
  STRING_WIDTH,
  type Spelling,
} from "../music/theory";
import { soundingLabel, soundingPc, stringName, stringShort } from "../music/training";

export type CellMark = "none" | "target" | "correct" | "wrong" | "selected" | "highlight" | "root" | "blue" | "active";

export type Marks = Record<string, { kind: CellMark; label?: string }>;
const ALL_FRETS: number[] = [...FRETS];

export type FretboardProps = {
  orientation: "horizontal" | "vertical";
  frets?: number[];
  spelling: Spelling;
  showNotes: "all" | "natural" | "none";
  selected?: { s: number; f: number } | null;
  highlightPc?: number | null;
  target?: { s: number; f: number } | null;
  marks?: Marks;
  /** Semitone offset for alternate tuning, -1 for half step down. */
  shift?: number;
  /** Keeps note names out of accessible labels during a quiz. */
  hideNames?: boolean;
  dimStrings?: boolean[] | null;
  activeStrings?: boolean[] | null;
  range?: [number, number] | null;
  questionMark?: boolean;
  vibrating?: { s: number; f: number } | null;
  onTap: (s: number, f: number) => void;
};

export function markerFill(kind: CellMark): { fill: string; text: string } {
  if (kind === "correct") return { fill: "#1c7a4e", text: "#ffffff" };
  if (kind === "wrong") return { fill: "#b23a31", text: "#ffffff" };
  if (kind === "blue") return { fill: "#8fb8ff", text: "#0d1b33" };
  if (kind === "active") return { fill: "#ffffff", text: "#1a140c" };
  if (kind === "target" || kind === "selected") return { fill: "#d8ab63", text: "#1a140c" };
  if (kind === "root") return { fill: "#d8ab63", text: "#1a140c" };
  if (kind === "highlight") return { fill: "#38d9b4", text: "#06241c" };
  return { fill: "#f3ead6", text: "#2a1c12" };
}

export function Fretboard(props: FretboardProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 960, h: 280 });
  const frets = props.frets ?? ALL_FRETS;
  const horizontal = props.orientation === "horizontal";
  const shift = props.shift ?? 0;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [focus, setFocus] = useState<{ s: number; f: number } | null>(null);
  const pcOf = (s: number, f: number) => soundingPc(s, f, shift);
  const nameOf = (s: number, f: number) => soundingLabel(pcOf(s, f), props.spelling, shift);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) {
        const w = Math.round(r.width);
        const h = Math.round(r.height);
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => layoutNeck(props.orientation, size.w, size.h || (horizontal ? 280 : 520), frets),
    [frets, horizontal, props.orientation, size.h, size.w],
  );

  const geom = useMemo(() => {
    if (horizontal) {
      const frame = horizontalFrame(size.w, size.h || 280, frets);
      const { W, H, left, right, top, bottom, openW, nutX, fw, gap, played } = frame;
      const sy = (s: number) => top + gap * (5 - s + 0.5);
      const fx = (f: number) => {
        if (f === 0) return left + openW / 2;
        return nutX + fw * (played.indexOf(f) + 0.5);
      };
      const fretLine = (f: number) => nutX + fw * (played.indexOf(f) + 1);
      return { W, H, left, right, top, bottom, openW, nutX, fw, gap, sy, fx, fretLine, played };
    }
    const W = layout.W;
    const header = 24;
    const n = frets.length;
    const H = layout.H;
    const left = 28;
    const right = W - 8;
    const rh = (H - header - 6) / n;
    const cw = (right - left) / 6;
    const sx = (s: number) => left + cw * (s + 0.5);
    const topOf = (f: number) => header + frets.indexOf(f) * rh;
    const cy = (f: number) => topOf(f) + rh * 0.55;
    return { W, H, left, right, header, rh, cw, sx, topOf, cy, bottom: header + n * rh };
  }, [frets, horizontal, layout.H, layout.W, size.h, size.w]);

  const inlayR = layout.inlayR;
  const noteR = layout.noteR;

  function labelFor(s: number, f: number): string {
    const pc = pcOf(s, f);
    const key = `${s}-${f}`;
    if (props.questionMark && props.target && props.target.s === s && props.target.f === f) return "?";
    if (props.marks?.[key]?.label) return props.marks[key].label || "";
    if (props.showNotes === "none") {
      const picked = props.selected && props.selected.s === s && props.selected.f === f;
      return picked || (props.highlightPc != null && pc === props.highlightPc) ? nameOf(s, f) : "";
    }
    if (props.showNotes === "natural" && !NATURAL[pc]) {
      return props.highlightPc === pc ? nameOf(s, f) : "";
    }
    return nameOf(s, f);
  }

  function kindFor(s: number, f: number): CellMark {
    const key = `${s}-${f}`;
    if (props.marks?.[key]) return props.marks[key].kind;
    if (props.target && props.target.s === s && props.target.f === f) return "target";
    if (props.selected && props.selected.s === s && props.selected.f === f) return "selected";
    if (props.highlightPc != null && pcOf(s, f) === props.highlightPc) return "highlight";
    return "none";
  }

  function cellBox(s: number, f: number) {
    if (horizontal) {
      const g = geom as {
        left: number; top: number; openW: number; nutX: number; fw: number; gap: number; played: number[];
      };
      const w = f === 0 ? g.openW : g.fw;
      const x = f === 0 ? g.left : g.nutX + g.fw * g.played.indexOf(f);
      const y = g.top + g.gap * (5 - s);
      return { x, y, w, h: g.gap };
    }
    const g = geom as { left: number; cw: number; topOf: (f: number) => number; rh: number };
    return { x: g.left + g.cw * s, y: g.topOf(f), w: g.cw, h: g.rh };
  }

  function center(s: number, f: number) {
    if (horizontal) {
      const g = geom as { fx: (f: number) => number; sy: (s: number) => number };
      return { x: g.fx(f), y: g.sy(s) };
    }
    const g = geom as { sx: (s: number) => number; cy: (f: number) => number };
    return { x: g.sx(s), y: g.cy(f) };
  }

  function inlayPoints(f: number): { x: number; y: number }[] {
    return layout.inlays(f);
  }

  const id = `neck-${uid}`;
  const anchor = [focus, props.target, props.selected].find((c) => c && frets.includes(c.f)) ?? {
    s: Math.max(0, props.dimStrings ? props.dimStrings.indexOf(true) : 0),
    f: frets[0],
  };
  const moveFocus = (s: number, f: number, key: string): boolean => {
    const i = frets.indexOf(f);
    let ns = s;
    let ni = i;
    const along: Record<string, number> = horizontal ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
    const across: Record<string, number> = horizontal ? { ArrowUp: 1, ArrowDown: -1 } : { ArrowLeft: -1, ArrowRight: 1 };
    if (key in along) ni = Math.max(0, Math.min(frets.length - 1, i + along[key]));
    else if (key in across) ns = Math.max(0, Math.min(5, s + across[key]));
    else if (key === "Home") ni = 0;
    else if (key === "End") ni = frets.length - 1;
    else return false;
    setFocus({ s: ns, f: frets[ni] });
    box.current?.querySelector<SVGElement>(`[data-cell="${ns}-${frets[ni]}"]`)?.focus();
    return true;
  };
  // Labels shrink to fit small markers on compact necks.
  const fit = Math.min(1, noteR / 10);

  return (
    <div ref={box} className={`fretboard fretboard-${props.orientation}`}>
      <svg
        viewBox={`0 0 ${geom.W} ${geom.H}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        data-note-r={noteR.toFixed(2)}
        data-inlay-r={inlayR.toFixed(2)}
        role="group"
        aria-label={`Guitar fretboard, frets ${frets[0]} to ${frets[frets.length - 1]}. Use arrow keys to move.`}
        style={fit < 1 ? ({ "--note-fit": fit.toFixed(2) } as CSSProperties) : undefined}
      >
        <defs>
          <linearGradient id={`${id}-wood`} x1="0" y1="0" x2={horizontal ? "0" : "1"} y2={horizontal ? "1" : "0"}>
            <stop offset="0" stopColor="#3a2114" />
            <stop offset="0.12" stopColor="#5a3320" />
            <stop offset="0.5" stopColor="#7a4528" />
            <stop offset="0.88" stopColor="#5c3420" />
            <stop offset="1" stopColor="#2e1a10" />
          </linearGradient>
          <linearGradient id={`${id}-metal`} x1="0" y1="0" x2={horizontal ? "0" : "1"} y2={horizontal ? "1" : "0"}>
            <stop offset="0" stopColor="#6d7276" />
            <stop offset="0.3" stopColor="#f4f1ea" />
            <stop offset="0.58" stopColor="#c5c8ca" />
            <stop offset="1" stopColor="#5c6164" />
          </linearGradient>
          <radialGradient id={`${id}-pearl`} cx="38%" cy="32%" r="70%">
            <stop offset="0" stopColor="#fffdf6" />
            <stop offset="0.55" stopColor="#f0e4c8" />
            <stop offset="1" stopColor="#cbb892" />
          </radialGradient>
          <linearGradient id={`${id}-nut`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff8e8" />
            <stop offset="1" stopColor="#e4d3ae" />
          </linearGradient>
          <filter id={`${id}-grain`}>
            <feTurbulence type="fractalNoise" baseFrequency={horizontal ? "0.9 0.045" : "0.045 0.9"} numOctaves="4" seed="7" />
            <feColorMatrix type="matrix" values="0 0 0 0 0.18  0 0 0 0 0.09  0 0 0 0 0.04  0 0 0 0.28 0" />
          </filter>
        </defs>

        {horizontal ? (
          <HorizontalNeck
            geom={geom as never}
            frets={frets}
            id={id}
            range={props.range}
            dimStrings={props.dimStrings}
            activeStrings={props.activeStrings}
            vibrating={props.vibrating}
            shift={shift}
          />
        ) : (
          <VerticalNeck
            geom={geom as never}
            frets={frets}
            id={id}
            range={props.range}
            dimStrings={props.dimStrings}
            activeStrings={props.activeStrings}
            vibrating={props.vibrating}
            shift={shift}
          />
        )}

        {frets.map((f) =>
          inlayPoints(f).map((p, i) => (
            <g key={`inlay-${f}-${i}`} pointerEvents="none" aria-hidden="true" data-inlay={`${f}-${i}`}>
              <circle cx={p.x} cy={p.y + 1} r={inlayR} fill="#1a100a" opacity="0.28" />
              <circle cx={p.x} cy={p.y} r={inlayR} fill={`url(#${id}-pearl)`} stroke="#d8c49a" strokeWidth="0.8" />
            </g>
          )),
        )}

        {frets.flatMap((f) =>
          [0, 1, 2, 3, 4, 5].map((s) => {
            const label = labelFor(s, f);
            const kind = kindFor(s, f);
            if (!label && kind === "none") return null;
            const c = center(s, f);
            const colors = markerFill(kind);
            const dim = props.dimStrings ? !props.dimStrings[s] : props.activeStrings ? !props.activeStrings[s] : false;
            const parts = label.split("/");
            return (
              <g key={`note-${s}-${f}`} opacity={dim && kind === "none" ? 0.55 : 1} pointerEvents="none" aria-hidden="true" data-note={`${s}-${f}`}>
                {kind !== "none" ? (
                  <circle cx={c.x} cy={c.y} r={layout.ringR} fill="none" stroke={colors.fill} strokeWidth={kind === "active" ? 3.5 : 2} strokeDasharray={kind === "wrong" ? "3 2.5" : undefined} />
                ) : null}
                <circle cx={c.x} cy={c.y + 1.1} r={noteR} fill="#1a100a" opacity="0.32" />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={noteR}
                  fill={colors.fill}
                  stroke={kind === "none" ? "rgba(40,24,14,.45)" : "#fff8ea"}
                  strokeWidth={kind === "none" ? 0.8 : 1.2}
                />
                {parts.length === 2 ? (
                  <text className="note-label note-label-split" x={c.x} y={c.y} textAnchor="middle" fill={colors.text} fontFamily="DM Sans, sans-serif" fontWeight="700">
                    <tspan x={c.x} dy="-0.42em">{parts[0]}</tspan>
                    <tspan x={c.x} dy="1.02em">{parts[1]}</tspan>
                  </text>
                ) : (
                  <text
                    className="note-label"
                    x={c.x}
                    y={c.y + 0.4}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={colors.text}
                    fontFamily="DM Sans, sans-serif"
                    fontWeight="700"
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          }),
        )}

        {frets.flatMap((f) =>
          [0, 1, 2, 3, 4, 5].map((s) => {
            const boxCell = cellBox(s, f);
            const mark = props.marks?.[`${s}-${f}`];
            const spoken = props.hideNames ? (mark?.label ? `, ${mark.label}` : "") : `, ${nameOf(s, f)}`;
            const onKey = (e: KeyboardEvent<SVGRectElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                props.onTap(s, f);
              } else if (moveFocus(s, f, e.key)) e.preventDefault();
            };
            return (
              <rect
                key={`hit-${s}-${f}`}
                x={boxCell.x}
                y={boxCell.y}
                width={boxCell.w}
                height={boxCell.h}
                fill="transparent"
                className="fret-cell"
                data-cell={`${s}-${f}`}
                role="button"
                tabIndex={anchor.s === s && anchor.f === f ? 0 : -1}
                aria-label={`${stringName(s, shift)} string, fret ${f}${spoken}`}
                onFocus={() => setFocus({ s, f })}
                style={{ cursor: "pointer" }}
                onClick={() => props.onTap(s, f)}
                onKeyDown={onKey}
              />
            );
          }),
        )}
      </svg>
    </div>
  );
}

function HorizontalNeck(props: {
  geom: {
    W: number; H: number; left: number; right: number; top: number; bottom: number;
    openW: number; nutX: number; fw: number; gap: number;
    sy: (s: number) => number; fx: (f: number) => number; fretLine: (f: number) => number; played: number[];
  };
  frets: number[];
  id: string;
  range?: [number, number] | null;
  dimStrings?: boolean[] | null;
  activeStrings?: boolean[] | null;
  vibrating?: { s: number; f: number } | null;
  shift: number;
}) {
  const { geom, frets, id } = props;
  const hasOpen = frets[0] === 0;
  return (
    <g aria-hidden="true">
      <rect x={geom.left - 8} y={geom.top - 8} width={geom.right - geom.left + 16} height={geom.bottom - geom.top + 16} rx="10" fill="#120e0c" />
      <rect x={geom.left} y={geom.top} width={geom.right - geom.left} height={geom.bottom - geom.top} fill={`url(#${id}-wood)`} />
      <rect x={geom.left} y={geom.top} width={geom.right - geom.left} height={geom.bottom - geom.top} filter={`url(#${id}-grain)`} opacity="0.42" />
      {hasOpen ? <rect x={geom.left} y={geom.top} width={geom.openW} height={geom.bottom - geom.top} fill="#2a1a12" /> : null}
      {geom.played.map((f) => (
        <rect key={`wire-${f}`} x={geom.fretLine(f) - 2.1} y={geom.top} width="4.2" height={geom.bottom - geom.top} fill={`url(#${id}-metal)`} />
      ))}
      {hasOpen ? (
        <rect x={geom.nutX - 5} y={geom.top - 3} width="10" height={geom.bottom - geom.top + 6} rx="1.5" fill={`url(#${id}-nut)`} stroke="#cbb892" strokeWidth="0.8" />
      ) : (
        <rect x={geom.left} y={geom.top} width="4" height={geom.bottom - geom.top} fill={`url(#${id}-metal)`} />
      )}
      {props.range
        ? frets.map((f) => {
            if (f >= props.range![0] && f <= props.range![1]) return null;
            const x0 = f === 0 ? geom.left : geom.fretLine(f) - geom.fw;
            const w = f === 0 ? geom.openW : geom.fw;
            return <rect key={`out-${f}`} x={x0} y={geom.top} width={w} height={geom.bottom - geom.top} fill="#0b0c0e" opacity="0.38" pointerEvents="none" />;
          })
        : null}
      {[0, 1, 2, 3, 4, 5].map((s) => {
        const y = geom.sy(s);
        const active = props.dimStrings ? props.dimStrings[s] : props.activeStrings ? props.activeStrings[s] : true;
        const wound = s < 4;
        const vib = props.vibrating?.s === s;
        return (
          <g key={`str-${s}`} className={vib ? "string-vibrate" : undefined}>
            <g opacity={active ? 1 : 0.35}>
            <line x1={geom.left} y1={y + 1.1} x2={geom.right} y2={y + 1.1} stroke="#1a100a" strokeWidth={STRING_WIDTH[s] + 1.4} opacity="0.45" />
            <line x1={geom.left} y1={y} x2={geom.right} y2={y} stroke={wound ? "#e2c79a" : "#eceeef"} strokeWidth={STRING_WIDTH[s]} strokeLinecap="round" />
            {wound ? (
              <line x1={geom.left} y1={y} x2={geom.right} y2={y} stroke="#8d704e" strokeWidth={STRING_WIDTH[s] * 0.62} strokeDasharray="1.1 2.6" opacity="0.7" />
            ) : null}
            </g>
            <text className="string-name" opacity={active ? 1 : 0.75} x={geom.left - 12} y={y} textAnchor="end" dominantBaseline="central" fontFamily="DM Sans, sans-serif" fontWeight="600">
              {stringShort(s, props.shift)}
            </text>
          </g>
        );
      })}
      {frets.map((f) => {
        const marked = MARKERS.includes(f as (typeof MARKERS)[number]) || f === 12;
        return (
          <text key={`fn-${f}`} className={marked ? "fret-num is-marked" : "fret-num"} x={geom.fx(f)} y={geom.H - (geom.H < 210 ? 5 : 10)} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontWeight={marked ? 600 : 400}>
            {f}
          </text>
        );
      })}
    </g>
  );
}

function VerticalNeck(props: {
  geom: {
    W: number; H: number; left: number; right: number; header: number; rh: number; cw: number;
    sx: (s: number) => number; topOf: (f: number) => number; cy: (f: number) => number; bottom: number;
  };
  frets: number[];
  id: string;
  range?: [number, number] | null;
  dimStrings?: boolean[] | null;
  activeStrings?: boolean[] | null;
  vibrating?: { s: number; f: number } | null;
  shift: number;
}) {
  const { geom, frets, id } = props;
  const hasOpen = frets[0] === 0;
  const nutY = hasOpen ? geom.header + geom.rh : geom.header;
  return (
    <g aria-hidden="true">
      <rect x={geom.left - 6} y={geom.header - 6} width={geom.right - geom.left + 12} height={geom.bottom - geom.header + 12} rx="10" fill="#120e0c" />
      <rect x={geom.left} y={geom.header} width={geom.right - geom.left} height={geom.bottom - geom.header} fill={`url(#${id}-wood)`} />
      <rect x={geom.left} y={geom.header} width={geom.right - geom.left} height={geom.bottom - geom.header} filter={`url(#${id}-grain)`} opacity="0.42" />
      {hasOpen ? <rect x={geom.left} y={geom.header} width={geom.right - geom.left} height={geom.rh} fill="#2a1a12" /> : null}
      {frets.map((f) =>
        f === 0 ? null : <rect key={`wire-${f}`} x={geom.left} y={geom.topOf(f) + geom.rh - 2.1} width={geom.right - geom.left} height="4.2" fill={`url(#${id}-metal)`} />,
      )}
      {hasOpen ? (
        <rect x={geom.left - 1} y={nutY - 5} width={geom.right - geom.left + 2} height="10" rx="1.5" fill={`url(#${id}-nut)`} stroke="#cbb892" strokeWidth="0.8" />
      ) : null}
      {props.range
        ? frets.map((f) =>
            f < props.range![0] || f > props.range![1] ? (
              <rect key={`out-${f}`} x={geom.left} y={geom.topOf(f)} width={geom.right - geom.left} height={geom.rh} fill="#0b0c0e" opacity="0.38" pointerEvents="none" />
            ) : null,
          )
        : null}
      {[0, 1, 2, 3, 4, 5].map((s) => {
        const x = geom.sx(s);
        const active = props.dimStrings ? props.dimStrings[s] : props.activeStrings ? props.activeStrings[s] : true;
        const wound = s < 4;
        const vib = props.vibrating?.s === s;
        return (
          <g key={`str-${s}`} className={vib ? "string-vibrate" : undefined}>
            <g opacity={active ? 1 : 0.35}>
            <line x1={x + 1} y1={geom.header} x2={x + 1} y2={geom.bottom} stroke="#1a100a" strokeWidth={STRING_WIDTH[s] + 1.3} opacity="0.45" />
            <line x1={x} y1={geom.header} x2={x} y2={geom.bottom} stroke={wound ? "#e2c79a" : "#eceeef"} strokeWidth={STRING_WIDTH[s]} strokeLinecap="round" />
            {wound ? (
              <line x1={x} y1={geom.header} x2={x} y2={geom.bottom} stroke="#8d704e" strokeWidth={STRING_WIDTH[s] * 0.62} strokeDasharray="1.1 2.6" opacity="0.7" />
            ) : null}
            </g>
            <text className="string-name" opacity={active ? 1 : 0.75} x={x} y="15" textAnchor="middle" fontFamily="DM Sans, sans-serif" fontWeight="600">
              {stringShort(s, props.shift)}
            </text>
          </g>
        );
      })}
      {frets.map((f) => {
        const marked = MARKERS.includes(f as (typeof MARKERS)[number]) || f === 12;
        return (
          <text key={`fn-${f}`} className={marked ? "fret-num is-marked" : "fret-num"} x={geom.left - 8} y={geom.cy(f)} textAnchor="end" dominantBaseline="central" fontFamily="IBM Plex Mono, monospace" fontWeight={marked ? 600 : 400}>
            {f}
          </text>
        );
      })}
    </g>
  );
}
