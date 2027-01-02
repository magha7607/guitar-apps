import type { Chord } from "../music/chords";

const STRINGS = ["E", "A", "D", "G", "B", "e"];

export function ChordDiagram({ chord }: { chord: Chord }) {
  const left = 28;
  const top = 36;
  const gap = 22;
  const fretH = 28;
  const width = left + gap * 5 + 18;
  const height = top + fretH * 5 + 16;
  const x = (s: number) => left + s * gap;
  const y = (row: number) => top + row * fretH;

  return (
    <svg className="chord-diagram" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${chord.name} chord diagram, starting fret ${chord.startFret}. Frets from low E to high E: ${chord.strings.map((c) => c.fret ?? "muted").join(", ")}`}>
      {chord.startFret === 1 ? (
        <rect x={left - 2} y={top - 5} width={gap * 5 + 4} height="6" rx="1" fill="currentColor" />
      ) : (
        <text x={left - 11} y={top + 18} textAnchor="end" className="chord-start">{chord.startFret}</text>
      )}
      {Array.from({ length: 6 }, (_, row) => (
        <line key={`fret-${row}`} x1={left} y1={y(row)} x2={left + gap * 5} y2={y(row)} stroke="currentColor" strokeWidth={row === 0 && chord.startFret === 1 ? 0 : 1.4} />
      ))}
      {STRINGS.map((name, s) => (
        <g key={name}>
          <line x1={x(s)} y1={top} x2={x(s)} y2={top + fretH * 5} stroke="currentColor" strokeWidth={1.2 + (5 - s) * 0.15} />
          <text x={x(s)} y={height - 2} textAnchor="middle" className="chord-string">{name}</text>
        </g>
      ))}
      {chord.strings.map((string, s) => {
        const label = string.fret == null ? "×" : string.fret === 0 ? "○" : "";
        return label ? (
          <text key={`mark-${s}`} x={x(s)} y={18} textAnchor="middle" className="chord-mark">{label}</text>
        ) : null;
      })}
      {chord.barres.map((barre) => (
        <rect
          key={`barre-${barre.fret}-${barre.from}`}
          x={x(barre.from) - 8}
          y={y(barre.fret - chord.startFret) + 6}
          width={x(barre.to) - x(barre.from) + 16}
          height="16"
          rx="8"
          className="chord-barre"
        />
      ))}
      {chord.strings.map((string, s) => {
        if (string.fret == null || string.fret === 0 || string.finger == null) return null;
        const covered = chord.barres.some((barre) => barre.finger === string.finger && barre.fret === string.fret && s > barre.from && s <= barre.to);
        if (covered) return null;
        const cy = y(string.fret - chord.startFret) + 14;
        return (
          <g key={`dot-${s}`}>
            <circle cx={x(s)} cy={cy} r="9" className="chord-dot" />
            <text x={x(s)} y={cy + 4} textAnchor="middle" className="chord-finger">{string.finger}</text>
          </g>
        );
      })}
    </svg>
  );
}
