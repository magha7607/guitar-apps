import { OPEN_MIDI, SHARPS, FLATS } from "./theory";

export type ScaleKind = "minor" | "major" | "blues";

export type ScaleNote = {
  s: number;
  f: number;
  midi: number;
  pc: number;
  root: boolean;
  finger: number;
  blue?: boolean;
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

/**
 * The five standard minor pentatonic boxes, two notes per string from low E to high E,
 * as fret offsets from the root on the low E string.
 */
const BOXES: [number, number][][] = [
  [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]],
  [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]],
  [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]],
  [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]],
  [[-2, 0], [-2, 0], [-3, 0], [-3, 0], [-2, 0], [-2, 0]],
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

function placeOnNeck(lo: number, hi: number): number {
  let shift = 0;
  while (lo + shift < 0) shift += 12;
  while (hi + shift > 15 && lo + shift - 12 >= 0) shift -= 12;
  return shift;
}

function scaleNote(s: number, f: number, rootPc: number, finger: number): ScaleNote {
  const midi = OPEN_MIDI[s] + f;
  const pc = midi % 12;
  return { s, f, midi, pc, root: pc === rootPc, finger };
}

export function positionsFor(key: ScaleKey, kind: ScaleKind): ScalePosition[] {
  const minorRoot = kind === "major" ? relativeMinor(key).rootPc : key.rootPc;
  const rootFret = minorRootFret(minorRoot);
  const blue = (key.rootPc + 6) % 12;

  return BOXES.map((box, index) => {
    const offsets = box.flat();
    const lo = rootFret + Math.min(...offsets);
    const hi = rootFret + Math.max(...offsets);
    const base = rootFret + placeOnNeck(lo, hi);
    const startFret = base + Math.min(...offsets);
    const endFret = base + Math.max(...offsets);
    // In open position the index finger covers fret 1.
    const anchor = Math.max(1, startFret);
    const fingerFor = (f: number) => (f === 0 ? 0 : Math.max(1, Math.min(4, f - anchor + 1)));
    const notes: ScaleNote[] = [];
    box.forEach((pair, s) => {
      const frets = pair.map((o) => base + o);
      if (kind === "blues") {
        for (let f = frets[0] + 1; f < frets[1]; f++) {
          if ((OPEN_MIDI[s] + f) % 12 === blue) frets.splice(1, 0, f);
        }
      }
      frets.forEach((f) => notes.push(scaleNote(s, f, key.rootPc, fingerFor(f))));
    });
    if (kind === "blues") {
      // Blue notes that fall between two strings go on whichever string keeps them in the box.
      const core = notes.slice();
      core.forEach((note, i) => {
        const next = core[i + 1];
        if (!next || next.s === note.s || (note.midi + 1) % 12 !== blue) return;
        const up = note.f + 1;
        const down = next.f - 1;
        if (up <= endFret + 1 && up <= 15 && (up <= endFret || down < startFret)) notes.push(scaleNote(note.s, up, key.rootPc, fingerFor(up)));
        else if (down >= 0) notes.push(scaleNote(next.s, down, key.rootPc, fingerFor(down)));
      });
      notes.sort((a, b) => a.s - b.s || a.f - b.f);
    }
    if (kind === "blues") notes.forEach((n) => { if (n.pc === blue) n.blue = true; });
    return {
      id: index + 1,
      name: `Position ${index + 1}`,
      startFret: Math.min(...notes.map((n) => n.f)),
      notes,
    };
  });
}

/** Every scale tone from the open strings to fret 15. */
export function fullNeck(key: ScaleKey, kind: ScaleKind): ScalePosition {
  const allowed = new Set(scalePcs(key.rootPc, kind));
  const notes: ScaleNote[] = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 15; f++) {
      const note = scaleNote(s, f, key.rootPc, 0);
      if (!allowed.has(note.pc)) continue;
      if (kind === "blues" && note.pc === (key.rootPc + 6) % 12) note.blue = true;
      notes.push(note);
    }
  }
  return { id: 0, name: "Whole neck", startFret: 0, notes };
}

const DEGREES = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"];

export function degreeOf(pc: number, rootPc: number): string {
  return DEGREES[(pc - rootPc + 12) % 12];
}

/** Up the box and back down, without repeating the top note. */
export function upAndDown(position: ScalePosition): ScaleNote[] {
  const up = ascendingNotes(position);
  return [...up, ...up.slice(0, -1).reverse()];
}

export function ascendingNotes(position: ScalePosition): ScaleNote[] {
  return position.notes.slice().sort((a, b) => a.midi - b.midi || a.s - b.s);
}

export type TabEvent = {
  s: number;
  f: number;
  tech?: "slide" | "bend";
};

export type ScaleLick = {
  id: string;
  title: string;
  blurb: string;
  events: TabEvent[];
};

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
  const onString = (s: number) => position.notes.filter((note) => note.s === s && !note.blue).sort((a, b) => a.f - b.f);
  const lowOf = (s: number) => onString(s)[0];
  const highOf = (s: number) => onString(s)[onString(s).length - 1];
  const ev = (note: ScaleNote, tech?: TabEvent["tech"]): TabEvent => (tech ? { s: note.s, f: note.f, tech } : { s: note.s, f: note.f });
  // Bends need a fretted note; open strings fall back to a plain note.
  const bend = (note: ScaleNote) => ev(note, note.f > 0 ? "bend" : undefined);
  const slide = (note: ScaleNote) => ev(note, note.f > 0 ? "slide" : undefined);
  const top = position.notes.filter((n) => n.s >= 3);
  const home = top.find((n) => n.root) ?? position.notes.find((n) => n.root) ?? lowOf(3);
  const bendSlide: TabEvent[] = [
    ev(lowOf(2)),
    slide(highOf(2)),
    ev(lowOf(3)),
    bend(highOf(3)),
    ev(lowOf(4)),
    ev(highOf(3)),
    ev(home),
  ];
  const cascade: TabEvent[] = [
    bend(highOf(4)),
    ev(highOf(5)),
    ev(lowOf(5)),
    ev(highOf(4)),
    ev(lowOf(4)),
    ev(highOf(3)),
    ev(lowOf(4)),
    ev(highOf(3)),
    ev(lowOf(3)),
    ev(home),
  ];
  const call: TabEvent[] = [
    ev(lowOf(3)),
    ev(highOf(3)),
    bend(highOf(4)),
    ev(highOf(4)),
    ev(lowOf(4)),
    ev(highOf(3)),
    ev(lowOf(4)),
    ev(highOf(3)),
    ev(lowOf(3)),
    ev(highOf(2)),
    ev(home),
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
      blurb: "Slide into the higher note on the D string, bend the G string up a whole step, then settle on a root.",
      events: bendSlide,
    },
    {
      id: "cascade",
      title: "Falling cascade",
      blurb: "An original descending run in the arena-rock style. Open with a bend, then tumble down in even eighths or triplets.",
      events: cascade,
    },
    {
      id: "call",
      title: "Call and answer",
      blurb: "An original two-part phrase in the grunge-ballad style. Leave a breath after the bend, then answer it and land home with vibrato.",
      events: call,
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
