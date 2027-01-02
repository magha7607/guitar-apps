import { OPEN_MIDI, SHARPS, FLATS } from "./theory";

export type ScaleKind = "minor" | "major" | "blues";

export type ScaleNote = {
  s: number;
  f: number;
  midi: number;
  pc: number;
  root: boolean;
  /** 1 to 4, or 0 for an open string. */
  finger: number;
};

export type ScalePosition = {
  id: number;
  name: string;
  startFret: number;
  notes: ScaleNote[];
};

export type ScaleKey = {
  id: string;
  label: string;
  kind: "minor" | "major";
  rootPc: number;
  spelling: "sharps" | "flats";
};

const MINOR_INTERVALS = [0, 3, 5, 7, 10];
const MAJOR_INTERVALS = [0, 2, 4, 7, 9];
const BLUES_INTERVALS = [0, 3, 5, 6, 7, 10];

/** Fret windows relative to the minor-pentatonic root on the low E string. */
const BOX_WINDOWS: [number, number][] = [
  [0, 3],
  [2, 5],
  [4, 8],
  [7, 10],
  [-3, 0],
];

export const MINOR_KEYS: ScaleKey[] = [
  { id: "A", label: "A minor", kind: "minor", rootPc: 9, spelling: "sharps" },
  { id: "Bb", label: "B♭ minor", kind: "minor", rootPc: 10, spelling: "flats" },
  { id: "B", label: "B minor", kind: "minor", rootPc: 11, spelling: "sharps" },
  { id: "C", label: "C minor", kind: "minor", rootPc: 0, spelling: "flats" },
  { id: "C#", label: "C♯ minor", kind: "minor", rootPc: 1, spelling: "sharps" },
  { id: "D", label: "D minor", kind: "minor", rootPc: 2, spelling: "flats" },
  { id: "Eb", label: "E♭ minor", kind: "minor", rootPc: 3, spelling: "flats" },
  { id: "E", label: "E minor", kind: "minor", rootPc: 4, spelling: "sharps" },
  { id: "F", label: "F minor", kind: "minor", rootPc: 5, spelling: "flats" },
  { id: "F#", label: "F♯ minor", kind: "minor", rootPc: 6, spelling: "sharps" },
  { id: "G", label: "G minor", kind: "minor", rootPc: 7, spelling: "flats" },
  { id: "G#", label: "G♯ minor", kind: "minor", rootPc: 8, spelling: "sharps" },
];

export const MAJOR_KEYS: ScaleKey[] = [
  { id: "C", label: "C major", kind: "major", rootPc: 0, spelling: "sharps" },
  { id: "Db", label: "D♭ major", kind: "major", rootPc: 1, spelling: "flats" },
  { id: "D", label: "D major", kind: "major", rootPc: 2, spelling: "sharps" },
  { id: "Eb", label: "E♭ major", kind: "major", rootPc: 3, spelling: "flats" },
  { id: "E", label: "E major", kind: "major", rootPc: 4, spelling: "sharps" },
  { id: "F", label: "F major", kind: "major", rootPc: 5, spelling: "flats" },
  { id: "F#", label: "F♯ major", kind: "major", rootPc: 6, spelling: "sharps" },
  { id: "G", label: "G major", kind: "major", rootPc: 7, spelling: "sharps" },
  { id: "Ab", label: "A♭ major", kind: "major", rootPc: 8, spelling: "flats" },
  { id: "A", label: "A major", kind: "major", rootPc: 9, spelling: "sharps" },
  { id: "Bb", label: "B♭ major", kind: "major", rootPc: 10, spelling: "flats" },
  { id: "B", label: "B major", kind: "major", rootPc: 11, spelling: "sharps" },
];

export function keysFor(kind: ScaleKind): ScaleKey[] {
  return kind === "major" ? MAJOR_KEYS : MINOR_KEYS;
}

export function keyById(kind: ScaleKind, id: string): ScaleKey {
  const keys = keysFor(kind);
  return keys.find((key) => key.id === id) ?? keys[0];
}

export function relativeMajor(minor: ScaleKey): ScaleKey {
  const pc = (minor.rootPc + 3) % 12;
  return MAJOR_KEYS.find((key) => key.rootPc === pc) ?? MAJOR_KEYS[0];
}

export function relativeMinor(major: ScaleKey): ScaleKey {
  const pc = (major.rootPc + 9) % 12;
  return MINOR_KEYS.find((key) => key.rootPc === pc) ?? MINOR_KEYS[0];
}

export function scalePcs(rootPc: number, kind: ScaleKind): number[] {
  const intervals = kind === "major" ? MAJOR_INTERVALS : kind === "blues" ? BLUES_INTERVALS : MINOR_INTERVALS;
  return intervals.map((interval) => (rootPc + interval) % 12);
}

export function noteName(pc: number, spelling: "sharps" | "flats"): string {
  return spelling === "flats" ? FLATS[pc] : SHARPS[pc];
}

export function scaleNoteNames(key: ScaleKey, kind: ScaleKind): string[] {
  return scalePcs(key.rootPc, kind).map((pc) => noteName(pc, key.spelling));
}

function minorRootFret(rootPc: number): number {
  return (rootPc - OPEN_MIDI[0] + 12) % 12;
}

function shiftWindow(lo: number, hi: number): [number, number] {
  let start = lo;
  let end = hi;
  while (start < 0) {
    start += 12;
    end += 12;
  }
  while (end > 15) {
    start -= 12;
    end -= 12;
  }
  if (start < 0) {
    start += 12;
    end += 12;
  }
  return [start, end];
}

export function positionsFor(key: ScaleKey, kind: ScaleKind): ScalePosition[] {
  const minorRoot = kind === "major" ? relativeMinor(key).rootPc : key.rootPc;
  const rootFret = minorRootFret(minorRoot);
  const allowed = new Set(scalePcs(key.rootPc, kind));
  const displayRoot = key.rootPc;

  return BOX_WINDOWS.map((window, index) => {
    const [startFret, endFret] = shiftWindow(rootFret + window[0], rootFret + window[1]);
    const notes: ScaleNote[] = [];
    for (let s = 0; s < 6; s++) {
      for (let f = startFret; f <= endFret; f++) {
        const midi = OPEN_MIDI[s] + f;
        const pc = midi % 12;
        if (!allowed.has(pc)) continue;
        // The same pitch already sits on the string below.
        if (notes.some((note) => note.midi === midi)) continue;
        notes.push({
          s,
          f,
          midi,
          pc,
          root: pc === displayRoot,
          // Open strings take no finger, so the index covers fret 1.
          finger: f === 0 ? 0 : Math.max(1, Math.min(4, f - Math.max(1, startFret) + 1)),
        });
      }
    }
    return {
      id: index + 1,
      name: `Position ${index + 1}`,
      startFret,
      notes,
    };
  });
}

export function ascendingNotes(position: ScalePosition): ScaleNote[] {
  return position.notes.slice().sort((a, b) => a.midi - b.midi || a.s - b.s);
}

export type TabEvent = {
  s: number;
  f: number;
  tech?: "slide" | "bend";
  /** Semitones to bend, chosen so the bend lands on a scale tone. */
  bend?: number;
};

export type ScaleLick = {
  id: string;
  title: string;
  blurb: string;
  events: TabEvent[];
};

function noteAt(position: ScalePosition, stringFromHigh: number, which: 0 | 1): ScaleNote {
  const s = 5 - stringFromHigh;
  const onString = position.notes.filter((note) => note.s === s).sort((a, b) => a.f - b.f);
  return (which === 0 ? onString[0] : onString[onString.length - 1]) ?? position.notes[0];
}

export function licksFor(position: ScalePosition): ScaleLick[] {
  const line = ascendingNotes(position);
  const thirds: TabEvent[] = [];
  for (let i = 0; i < line.length - 2; i++) {
    thirds.push({ s: line[i].s, f: line[i].f }, { s: line[i + 1].s, f: line[i + 1].f }, { s: line[i + 2].s, f: line[i + 2].f });
  }
  const fours: TabEvent[] = [];
  for (let i = 0; i < Math.min(line.length - 3, 8); i++) {
    fours.push(
      { s: line[i].s, f: line[i].f },
      { s: line[i + 1].s, f: line[i + 1].f },
      { s: line[i + 2].s, f: line[i + 2].f },
      { s: line[i + 3].s, f: line[i + 3].f },
    );
  }
  const ev = (note: ScaleNote, tech?: TabEvent["tech"]): TabEvent => (tech && note.f > 0 ? { s: note.s, f: note.f, tech } : { s: note.s, f: note.f });
  const dHigh = noteAt(position, 3, 1);
  const gLow = noteAt(position, 2, 0);
  const gHigh = noteAt(position, 2, 1);
  const bLow = noteAt(position, 1, 0);
  const bHigh = noteAt(position, 1, 1);
  const eLow = noteAt(position, 0, 0);
  const inScale = new Set(position.notes.map((note) => note.pc));
  const bendUp = [2, 3, 1].find((step) => inScale.has((bHigh.pc + step) % 12)) ?? 2;
  const bent = ev(bHigh, "bend");
  const bendSlide: TabEvent[] = [
    ev(dHigh),
    ev(gLow),
    ev(gHigh, "slide"),
    ev(bLow),
    bent.tech ? { ...bent, bend: bendUp } : bent,
    ev(eLow),
    ev(bHigh),
    ev(bLow),
    ev(gHigh),
  ];
  return [
    {
      id: "threes",
      title: "Groups of 3",
      blurb: "Play three notes, then start the next group one note later. Keep the picking down-up-down.",
      events: thirds.slice(0, 18),
    },
    {
      id: "fours",
      title: "Groups of 4",
      blurb: "Four-note cells climb the box. Accent the first note of each group.",
      events: fours,
    },
    {
      id: "bend-slide",
      title: "Slide and bend",
      blurb: `Slide up the G string (/), then bend the B string up ${bendUp === 1 ? "a half step" : bendUp === 2 ? "a whole step" : "a step and a half"} (b) and walk back down.`,
      events: bendSlide,
    },
  ];
}

export function renderTab(events: TabEvent[]): string {
  const labels = ["e", "B", "G", "D", "A", "E"];
  const rows = labels.map(() => [] as string[]);
  events.forEach((event) => {
    const row = 5 - event.s;
    const fret = String(event.f);
    const cell = event.tech === "slide" ? `/${fret}` : event.tech === "bend" ? `${fret}b` : fret;
    const width = Math.max(3, cell.length + 1);
    rows.forEach((line, index) => {
      line.push(index === row ? cell.padEnd(width, "-") : "-".repeat(width));
    });
  });
  return rows.map((line, index) => `${labels[index]}|-${line.join("")}|`).join("\n");
}

export const PRACTICE_BPMS = [60, 72, 84, 96, 108, 120];

const DEGREES: Record<number, string> = { 0: "R", 2: "2", 3: "b3", 4: "3", 5: "4", 6: "b5", 7: "5", 9: "6", 10: "b7" };

export function degreeName(pc: number, rootPc: number): string {
  return DEGREES[(pc - rootPc + 12) % 12] ?? "";
}

/** Every note of the scale across the neck, for seeing how the boxes connect. */
export function fullNeckNotes(key: ScaleKey, kind: ScaleKind): { s: number; f: number; pc: number; root: boolean }[] {
  const allowed = new Set(scalePcs(key.rootPc, kind));
  const out = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 15; f++) {
      const pc = (OPEN_MIDI[s] + f) % 12;
      if (allowed.has(pc)) out.push({ s, f, pc, root: pc === key.rootPc });
    }
  }
  return out;
}

/** Up the box and back down, without repeating the top or bottom note when looped. */
export function roundTrip(line: ScaleNote[]): ScaleNote[] {
  return [...line, ...line.slice(1, -1).reverse()];
}
