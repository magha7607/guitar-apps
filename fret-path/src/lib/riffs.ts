import { midiAt, noteName } from "./theory";

export type RiffNote = {
  string: number;
  fret: number;
  chord?: { string: number; fret: number }[];
  label?: string;
};

export type Riff = {
  id: string;
  title: string;
  artist: string;
  tuningOffset: number;
  tuningNote: string;
  bpm: number;
  about: string;
  notes: RiffNote[];
};

function n(string: number, fret: number): RiffNote {
  return { string, fret };
}

/** Frets are low E to high E. null means the string is not played. */
function chord(label: string, frets: Array<number | null>): RiffNote {
  const sounded = frets
    .map((fret, string) => (fret === null ? null : { string, fret }))
    .filter((item): item is { string: number; fret: number } => item !== null);
  const root = sounded[0];
  return { string: root.string, fret: root.fret, chord: sounded.slice(1), label };
}

/**
 * Short teaching excerpts. String index 0 is low E, 5 is high E.
 * Guns N' Roses tracks recorded a half step down use tuningOffset -1
 * and the fret numbers from the Eb-tuned tabs.
 */
export const RIFFS: Riff[] = [
  {
    id: "sweet-child",
    title: "Sweet Child O' Mine",
    artist: "Guns N' Roses",
    tuningOffset: -1,
    tuningNote: "Tune down a half step to match the record. These are Slash's frets.",
    bpm: 92,
    about:
      "The opening cell, then the rest of the first bar. It starts on the 12th fret of the D string and answers on the G and high E strings.",
    notes: [n(2, 12), n(4, 15), n(3, 14), n(3, 12), n(5, 15), n(3, 14), n(5, 14), n(3, 14)],
  },
  {
    id: "jungle",
    title: "Welcome to the Jungle",
    artist: "Guns N' Roses",
    tuningOffset: -1,
    tuningNote: "Tune down a half step to match the record. The open B string is the pedal note.",
    bpm: 100,
    about:
      "The intro figure: 4th fret of the G string answered by the open B string, then the walk down the D string to the 2nd fret of the A string.",
    notes: [
      n(3, 4),
      n(4, 0),
      n(3, 4),
      n(4, 0),
      n(3, 4),
      n(3, 4),
      n(3, 4),
      n(4, 0),
      n(3, 4),
      n(3, 2),
      n(4, 0),
      n(3, 2),
      n(2, 4),
      n(2, 2),
      n(2, 0),
      n(1, 2),
    ],
  },
  {
    id: "paradise-city",
    title: "Paradise City",
    artist: "Guns N' Roses",
    tuningOffset: -1,
    tuningNote: "Tune down a half step to match the record. The shapes are the familiar G, C, and F grips.",
    bpm: 96,
    about: "The clean intro outline: G, then C, then F, then C. Each step is one chord grip.",
    notes: [
      chord("G", [3, 2, 0, 0, 0, 3]),
      chord("C", [null, 3, 2, 0, 1, 0]),
      chord("F", [1, 3, 3, 2, 1, 1]),
      chord("C", [null, 3, 2, 0, 1, 0]),
    ],
  },
  {
    id: "knockin",
    title: "Knockin' on Heaven's Door",
    artist: "Guns N' Roses",
    tuningOffset: -1,
    tuningNote: "The Guns N' Roses recording is a half step down. Play these shapes after tuning down.",
    bpm: 64,
    about: "The intro progression as chord grips: G, D, then C. A verse pass also uses A minor, shown last.",
    notes: [
      chord("G", [3, 2, 0, 0, 0, 3]),
      chord("D", [null, null, 0, 2, 3, 2]),
      chord("C", [null, 3, 2, 0, 1, 0]),
      chord("Am", [null, 0, 2, 2, 1, 0]),
    ],
  },
  {
    id: "patience",
    title: "Patience",
    artist: "Guns N' Roses",
    tuningOffset: 0,
    tuningNote: "This melody is written in standard tuning, the way it is commonly taught.",
    bpm: 72,
    about: "The opening of the intro melody, starting on the 6th fret of the G string.",
    notes: [n(3, 6), n(4, 7), n(4, 9), n(4, 11), n(5, 9), n(4, 11), n(4, 9), n(4, 7)],
  },
  {
    id: "even-flow",
    title: "Even Flow",
    artist: "Pearl Jam",
    tuningOffset: 0,
    tuningNote: "Standard tuning. This is Mike McCready's part. Stone Gossard plays the song in open D.",
    bpm: 104,
    about:
      "The standard-tuning intro: slide on the A string from the 3rd fret to the 7th, then 5 to 7 on the D, G, and B strings, then the 6-5-3 answer on the D string.",
    notes: [n(1, 3), n(1, 7), n(2, 5), n(2, 7), n(3, 5), n(3, 7), n(4, 5), n(4, 7), n(2, 6), n(2, 5), n(2, 3)],
  },
  {
    id: "alive",
    title: "Alive",
    artist: "Pearl Jam",
    tuningOffset: 0,
    tuningNote: "Standard tuning.",
    bpm: 76,
    about:
      "The opening of the clean intro: open G and D, the slide on the A string, then the hammer-on from the 7th fret to the 9th fret of the D string.",
    notes: [n(3, 0), n(2, 0), n(3, 2), n(2, 2), n(1, 0), n(1, 3), n(1, 7), n(2, 0), n(2, 7), n(2, 9), n(2, 7)],
  },
  {
    id: "black",
    title: "Black",
    artist: "Pearl Jam",
    tuningOffset: 0,
    tuningNote: "Standard tuning. Let the open B and high E strings ring across both chords.",
    bpm: 76,
    about: "The intro drone: an E voicing, then Aadd9. The top two strings stay open.",
    notes: [
      chord("E", [0, 7, 6, 4, 0, 0]),
      chord("Aadd9", [null, 0, 7, 6, 0, 0]),
      chord("E", [0, 7, 6, 4, 0, 0]),
      chord("Aadd9", [null, 0, 7, 6, 0, 0]),
    ],
  },
  {
    id: "yellow-ledbetter",
    title: "Yellow Ledbetter",
    artist: "Pearl Jam",
    tuningOffset: 0,
    tuningNote: "Standard tuning.",
    bpm: 80,
    about: "The first phrase: open low E, the hammer-on on the A string, then the answering notes on the D and G strings.",
    notes: [n(0, 0), n(1, 9), n(1, 11), n(2, 9), n(2, 9), n(3, 9), n(3, 11), n(3, 9), n(2, 11)],
  },
  {
    id: "better-man",
    title: "Better Man",
    artist: "Pearl Jam",
    tuningOffset: 0,
    tuningNote: "Standard tuning, no capo.",
    bpm: 84,
    about: "The intro picking figure: low E at the 2nd fret, then the G string, the B string, and the open B string.",
    notes: [n(0, 2), n(3, 2), n(4, 3), n(4, 0), n(3, 2), n(0, 0), n(0, 2), n(3, 2), n(4, 3), n(4, 0)],
  },
];

export function riffById(id: string): Riff {
  const riff = RIFFS.find((item) => item.id === id);
  if (!riff) throw new Error(`Unknown riff ${id}`);
  return riff;
}

export function soundingName(note: RiffNote, tuningOffset: number): string {
  if (note.label) return note.label;
  return noteName(midiAt(note.string, note.fret, tuningOffset), "sharp");
}

export function tabLines(riff: Riff): string[] {
  const names = ["E", "A", "D", "G", "B", "e"];
  return [5, 4, 3, 2, 1, 0].map((string) => {
    const cells = riff.notes.map((note) => {
      const hit = note.string === string ? note.fret : note.chord?.find((part) => part.string === string)?.fret;
      return hit === undefined ? "--" : String(hit).padStart(2, "-");
    });
    return `${names[string]}|${cells.join("-")}|`;
  });
}

export function stepMidis(note: RiffNote, tuningOffset: number): number[] {
  const parts = [{ string: note.string, fret: note.fret }, ...(note.chord ?? [])];
  return parts.map((part) => midiAt(part.string, part.fret, tuningOffset));
}
