import { OPEN_MIDI } from "./theory";

export type Finger = 1 | 2 | 3 | 4 | "T";
export type ChordType = "major" | "minor" | "seventh" | "sus" | "color" | "power" | "barre";

export type ChordString = {
  fret: number | null;
  finger: Finger | null;
};

export type Barre = {
  fret: number;
  from: number;
  to: number;
  finger: Finger;
};

export type Chord = {
  id: string;
  name: string;
  type: ChordType;
  startFret: number;
  strings: [ChordString, ChordString, ChordString, ChordString, ChordString, ChordString];
  barres: Barre[];
  fingering: string;
  mistakes: string;
  easier?: string;
  tones: number[];
};

export const CHORD_TYPES: { id: ChordType | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "major", label: "Major" },
  { id: "minor", label: "Minor" },
  { id: "seventh", label: "7ths" },
  { id: "sus", label: "Sus" },
  { id: "color", label: "Rock colors" },
  { id: "power", label: "Power" },
  { id: "barre", label: "Barre" },
];

const fretted = (fret: number, finger: Finger): ChordString => ({ fret, finger });
const open = (): ChordString => ({ fret: 0, finger: null });
const mute = (): ChordString => ({ fret: null, finger: null });

function chord(
  partial: Omit<Chord, "strings" | "barres"> & { strings: Chord["strings"]; barres?: Barre[] },
): Chord {
  return { ...partial, barres: partial.barres ?? [] };
}

export const CHORDS: Chord[] = [
  chord({
    id: "c",
    name: "C",
    type: "major",
    startFret: 1,
    strings: [mute(), fretted(3, 3), fretted(2, 2), open(), fretted(1, 1), open()],
    tones: [0, 4, 7],
    fingering: "Ring finger on the A string, middle finger on the D string, index on the B string. Keep the wrist relaxed so the open G and high E ring.",
    mistakes: "Letting the index finger lean into the high E, or muting the G string with the middle finger.",
    easier: "Hold only the top four strings, x-x-2-0-1-0, or try Cadd9.",
  }),
  chord({
    id: "a",
    name: "A",
    type: "major",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), fretted(2, 2), fretted(2, 3), open()],
    tones: [9, 1, 4],
    fingering: "Place fingers 1, 2, and 3 in a tight row on fret 2 of the D, G, and B strings. Leave the A and high E open.",
    mistakes: "Crowding the fingers so the high E is muted, or letting the first finger flatten and buzz.",
  }),
  chord({
    id: "g",
    name: "G",
    type: "major",
    startFret: 1,
    strings: [fretted(3, 2), fretted(2, 1), open(), open(), open(), fretted(3, 3)],
    tones: [7, 11, 2],
    fingering: "Middle finger on the low E, index on the A string, ring finger on the high E. All three middle strings stay open.",
    mistakes: "The ring finger collapsing onto the B string, which kills the open B.",
    easier: "A smaller G is x-x-0-0-3-3. The four-finger rock G, 3-2-0-0-3-3, also moves easily to Cadd9.",
  }),
  chord({
    id: "e",
    name: "E",
    type: "major",
    startFret: 1,
    strings: [open(), fretted(2, 2), fretted(2, 3), fretted(1, 1), open(), open()],
    tones: [4, 8, 11],
    fingering: "Index on the G string, middle finger on the A string, ring finger on the D string. Strum all six strings.",
    mistakes: "The index finger touching the open B string.",
  }),
  chord({
    id: "d",
    name: "D",
    type: "major",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 1), fretted(3, 3), fretted(2, 2)],
    tones: [2, 6, 9],
    fingering: "Make a small triangle: index on the G string, ring finger on the B string, middle finger on the high E. Strum from the open D string.",
    mistakes: "Hitting the muted low strings, or letting the ring finger mute the high E.",
  }),
  chord({
    id: "am",
    name: "Am",
    type: "minor",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 2), fretted(2, 3), fretted(1, 1), open()],
    tones: [9, 0, 4],
    fingering: "Same neighborhood as C and E: index on the B string, middle on the D string, ring on the G string.",
    mistakes: "Accidentally fretting the high E, which turns the chord toward Am(add9) or a muted string.",
  }),
  chord({
    id: "em",
    name: "Em",
    type: "minor",
    startFret: 1,
    strings: [open(), fretted(2, 2), fretted(2, 3), open(), open(), open()],
    tones: [4, 7, 11],
    fingering: "Two fingers only: middle on the A string, ring on the D string. Everything else rings open.",
    mistakes: "Pressing so hard that the open strings beside the fingers go dull.",
  }),
  chord({
    id: "dm",
    name: "Dm",
    type: "minor",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 2), fretted(3, 3), fretted(1, 1)],
    tones: [2, 5, 9],
    fingering: "Index on the high E, middle on the G string, ring on the B string. Strum from the open D string.",
    mistakes: "The index finger leaning onto the B string and muting the D that finger 3 is holding.",
  }),
  chord({
    id: "e7",
    name: "E7",
    type: "seventh",
    startFret: 1,
    strings: [open(), fretted(2, 2), open(), fretted(1, 1), open(), open()],
    tones: [4, 8, 11, 2],
    fingering: "Lift the finger that would make E major on the D string. Index stays on G, middle finger on A.",
    mistakes: "Leaving the D string fretted, which turns the chord back into E major.",
  }),
  chord({
    id: "a7",
    name: "A7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), open(), fretted(2, 2), open()],
    tones: [9, 1, 4, 7],
    fingering: "From A major, lift the finger on the G string so that string rings open.",
    mistakes: "Muting the open G, which removes the flat 7th.",
  }),
  chord({
    id: "d7",
    name: "D7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 2), fretted(1, 1), fretted(2, 3)],
    tones: [2, 6, 9, 0],
    fingering: "Index on the B string, middle on the G string, ring on the high E. The open D is the bass.",
    mistakes: "Using the D-major triangle and forgetting to move the B string down to fret 1.",
  }),
  chord({
    id: "g7",
    name: "G7",
    type: "seventh",
    startFret: 1,
    strings: [fretted(3, 3), fretted(2, 2), open(), open(), open(), fretted(1, 1)],
    tones: [7, 11, 2, 5],
    fingering: "Like G, but the high E drops to fret 1 under the index finger. Ring finger takes the low E.",
    mistakes: "Keeping the high E at fret 3, which is G major rather than G7.",
  }),
  chord({
    id: "c7",
    name: "C7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), fretted(3, 3), fretted(2, 2), fretted(3, 4), fretted(1, 1), open()],
    tones: [0, 4, 7, 10],
    fingering: "Start from C, then add the pinky on fret 3 of the G string. That note is the flat 7th.",
    mistakes: "The pinky missing the G string and leaving a plain C chord.",
  }),
  chord({
    id: "b7",
    name: "B7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), fretted(2, 2), fretted(1, 1), fretted(2, 3), open(), fretted(2, 4)],
    tones: [11, 3, 6, 9],
    fingering: "Index on the D string, then fingers 2, 3, and 4 on fret 2 of the A, G, and high E strings. The B string stays open.",
    mistakes: "Fretting the open B string, which removes the 7th.",
  }),
  chord({
    id: "am7",
    name: "Am7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 2), open(), fretted(1, 1), open()],
    tones: [9, 0, 4, 7],
    fingering: "From Am, lift the finger on the G string. Only two fingers remain.",
    mistakes: "Holding Am by habit and covering the open G.",
  }),
  chord({
    id: "em7",
    name: "Em7",
    type: "seventh",
    startFret: 1,
    strings: [open(), fretted(2, 2), open(), open(), open(), open()],
    tones: [4, 7, 11, 2],
    fingering: "One finger: middle finger on fret 2 of the A string. Strum all six strings.",
    mistakes: "Adding the Em finger on the D string, which makes Em instead of Em7.",
  }),
  chord({
    id: "dm7",
    name: "Dm7",
    type: "seventh",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 2), fretted(1, 1), fretted(1, 1)],
    barres: [{ fret: 1, from: 4, to: 5, finger: 1 }],
    tones: [2, 5, 9, 0],
    fingering: "Barre the B and high E at fret 1 with the index finger, and fret the G string at fret 2.",
    mistakes: "A weak barre that lets one of the top strings buzz.",
  }),
  chord({
    id: "asus2",
    name: "Asus2",
    type: "sus",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), fretted(2, 2), open(), open()],
    tones: [9, 11, 4],
    fingering: "From A major, lift the finger on the B string so it rings open. The open B is the 2nd.",
    mistakes: "Leaving the B string fretted, which is plain A major.",
  }),
  chord({
    id: "asus4",
    name: "Asus4",
    type: "sus",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), fretted(2, 2), fretted(3, 3), open()],
    tones: [9, 2, 4],
    fingering: "From A major, move the B-string finger up one fret to fret 3. That note is the 4th.",
    mistakes: "Stopping at fret 2, which never reaches the suspended 4th.",
  }),
  chord({
    id: "dsus2",
    name: "Dsus2",
    type: "sus",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 1), fretted(3, 3), open()],
    tones: [2, 4, 9],
    fingering: "From D, lift the high-E finger so that string rings open.",
    mistakes: "Muting the open high E with the ring finger.",
  }),
  chord({
    id: "dsus4",
    name: "Dsus4",
    type: "sus",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 1), fretted(3, 2), fretted(3, 3)],
    tones: [2, 7, 9],
    fingering: "Keep the index on the G string at fret 2. Move the B string to fret 3 with the middle finger, and the high E to fret 3 with the ring finger.",
    mistakes: "Leaving the high E at fret 2, which keeps the chord as D major instead of the suspended 4th.",
  }),
  chord({
    id: "esus4",
    name: "Esus4",
    type: "sus",
    startFret: 1,
    strings: [open(), fretted(2, 2), fretted(2, 3), fretted(2, 4), open(), open()],
    tones: [4, 9, 11],
    fingering: "From E major, move the G-string finger from fret 1 to fret 2 so it matches the A and D strings.",
    mistakes: "Leaving the G string at fret 1, which is E major.",
  }),
  chord({
    id: "csus4",
    name: "Csus4",
    type: "sus",
    startFret: 1,
    strings: [mute(), fretted(3, 3), fretted(3, 4), open(), fretted(1, 1), fretted(1, 1)],
    barres: [{ fret: 1, from: 4, to: 5, finger: 1 }],
    tones: [0, 5, 7],
    fingering: "Barre the top two strings at fret 1, and fret both the A and D strings at fret 3.",
    mistakes: "Playing C by habit and fretting the D string at fret 2 instead of fret 3.",
  }),
  chord({
    id: "e5",
    name: "E5",
    type: "power",
    startFret: 1,
    strings: [open(), fretted(2, 1), fretted(2, 2), mute(), mute(), mute()],
    tones: [4, 11],
    fingering: "Open low E, then fingers 1 and 2 on fret 2 of the A and D strings. Mute the top three strings with the fretting hand.",
    mistakes: "Letting the open G string ring, which adds a minor third and muddies the power chord.",
    easier: "One finger can barre the A and D strings at fret 2 if the two-finger shape feels stiff.",
  }),
  chord({
    id: "a5",
    name: "A5",
    type: "power",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), fretted(2, 2), mute(), mute()],
    tones: [9, 4],
    fingering: "Open A string, then fret 2 on the D and G strings. Mute the unused strings.",
    mistakes: "Strumming the open high strings and turning the power chord into a partial A chord.",
  }),
  chord({
    id: "d5",
    name: "D5",
    type: "power",
    startFret: 1,
    strings: [mute(), mute(), open(), fretted(2, 1), fretted(3, 3), mute()],
    tones: [2, 9],
    fingering: "Open D, index on the G string, ring finger on the B string. Mute both E strings and the A string.",
    mistakes: "Using the full D-major shape and adding the high E.",
  }),
  chord({
    id: "g5",
    name: "G5",
    type: "power",
    startFret: 3,
    strings: [fretted(3, 1), fretted(5, 3), fretted(5, 4), mute(), mute(), mute()],
    tones: [7, 2],
    fingering: "Index on fret 3 of the low E, ring and pinky on fret 5 of the A and D strings. This is the E5 shape moved up.",
    mistakes: "Letting the unused strings ring while the hand shifts.",
  }),
  chord({
    id: "c5",
    name: "C5",
    type: "power",
    startFret: 3,
    strings: [mute(), fretted(3, 1), fretted(5, 3), fretted(5, 4), mute(), mute()],
    tones: [0, 7],
    fingering: "Same grip as G5, moved so the root is on the A string at fret 3.",
    mistakes: "Including the low E, which puts a G under a C5 and muddies the root.",
  }),
  chord({
    id: "f",
    name: "F",
    type: "barre",
    startFret: 1,
    strings: [fretted(1, 1), fretted(3, 3), fretted(3, 4), fretted(2, 2), fretted(1, 1), fretted(1, 1)],
    barres: [{ fret: 1, from: 0, to: 5, finger: 1 }],
    tones: [5, 9, 0],
    fingering: "E-shape barre at fret 1. Index barres all six strings, middle finger takes the G string, ring and pinky take the A and D strings.",
    mistakes: "The barre sitting on the fret wire, or the index finger buckling so the B string buzzes.",
    easier: "Play the small F, x-x-3-2-1-1, until the full barre is clean.",
  }),
  chord({
    id: "f-easy",
    name: "F easy",
    type: "barre",
    startFret: 1,
    strings: [mute(), mute(), fretted(3, 3), fretted(2, 2), fretted(1, 1), fretted(1, 1)],
    barres: [{ fret: 1, from: 4, to: 5, finger: 1 }],
    tones: [5, 9, 0],
    fingering: "Skip the bass strings. Barre the top two strings at fret 1, middle finger on the G string, ring finger on the D string.",
    mistakes: "Strumming the muted low strings out of habit.",
  }),
  chord({
    id: "f-thumb",
    name: "F thumb",
    type: "barre",
    startFret: 1,
    strings: [fretted(1, "T"), fretted(3, 3), fretted(3, 4), fretted(2, 2), fretted(1, 1), fretted(1, 1)],
    barres: [{ fret: 1, from: 4, to: 5, finger: 1 }],
    tones: [5, 9, 0],
    fingering: "Wrap the thumb over the top of the neck to fret the low E at fret 1. The index finger covers the B and high E.",
    mistakes: "Squeezing the thumb so hard that the wrist locks and the top strings buzz.",
    easier: "Use the small F until the thumb wrap feels natural.",
  }),
  chord({
    id: "bb",
    name: "Bb",
    type: "barre",
    startFret: 1,
    strings: [mute(), fretted(1, 1), fretted(3, 3), fretted(3, 3), fretted(3, 3), fretted(1, 1)],
    barres: [
      { fret: 1, from: 1, to: 5, finger: 1 },
      { fret: 3, from: 2, to: 4, finger: 3 },
    ],
    tones: [10, 2, 5],
    fingering: "A-shape barre at fret 1. Index barres from the A string to the high E. The ring finger barres fret 3 across the D, G, and B strings.",
    mistakes: "The ring-finger barre collapsing and muting the high E, which the index finger must still hold.",
    easier: "Play x-x-3-3-3-1, the top of the Bb shape, without the bass note.",
  }),
  chord({
    id: "bb-easy",
    name: "Bb easy",
    type: "barre",
    startFret: 1,
    strings: [mute(), mute(), fretted(3, 2), fretted(3, 3), fretted(3, 4), fretted(1, 1)],
    tones: [10, 2, 5],
    fingering: "Index on the high E at fret 1, then fingers 2, 3, and 4 across fret 3. Strum from the D string.",
    mistakes: "Accidentally playing the open A string under the chord.",
  }),
  chord({
    id: "g-barre",
    name: "G barre",
    type: "barre",
    startFret: 3,
    strings: [fretted(3, 1), fretted(5, 3), fretted(5, 4), fretted(4, 2), fretted(3, 1), fretted(3, 1)],
    barres: [{ fret: 3, from: 0, to: 5, finger: 1 }],
    tones: [7, 11, 2],
    fingering: "E-shape barre with the root on fret 3 of the low E. The shape is the same as F, moved up two frets.",
    mistakes: "Leaving the barre behind at fret 1 while the other fingers move.",
  }),
  chord({
    id: "a-barre",
    name: "A barre",
    type: "barre",
    startFret: 5,
    strings: [fretted(5, 1), fretted(7, 3), fretted(7, 4), fretted(6, 2), fretted(5, 1), fretted(5, 1)],
    barres: [{ fret: 5, from: 0, to: 5, finger: 1 }],
    tones: [9, 1, 4],
    fingering: "E-shape barre at fret 5. Use the fret-5 dots to place the index finger, then build the E shape above it.",
    mistakes: "Pressing the barre with the flat of the finger instead of the bony side, which tires the hand.",
  }),
  chord({
    id: "b-barre",
    name: "B barre",
    type: "barre",
    startFret: 2,
    strings: [mute(), fretted(2, 1), fretted(4, 3), fretted(4, 3), fretted(4, 3), fretted(2, 1)],
    barres: [
      { fret: 2, from: 1, to: 5, finger: 1 },
      { fret: 4, from: 2, to: 4, finger: 3 },
    ],
    tones: [11, 3, 6],
    fingering: "A-shape barre at fret 2. Mute the low E with the underside of the index finger.",
    mistakes: "Letting the low E ring, which adds an E under the B chord.",
    easier: "B7, x-2-1-2-0-2, is the usual open substitute when the song allows a 7th.",
  }),
  chord({
    id: "c-barre",
    name: "C barre",
    type: "barre",
    startFret: 3,
    strings: [mute(), fretted(3, 1), fretted(5, 3), fretted(5, 3), fretted(5, 3), fretted(3, 1)],
    barres: [
      { fret: 3, from: 1, to: 5, finger: 1 },
      { fret: 5, from: 2, to: 4, finger: 3 },
    ],
    tones: [0, 4, 7],
    fingering: "A-shape barre at fret 3, the same grip as Bb moved up two frets.",
    mistakes: "The ring-finger barre not covering all three middle strings evenly.",
    easier: "Open C, x-3-2-0-1-0, is the usual first-position substitute.",
  }),
  chord({
    id: "f5",
    name: "F5",
    type: "power",
    startFret: 1,
    strings: [fretted(1, 1), fretted(3, 3), fretted(3, 4), mute(), mute(), mute()],
    tones: [5, 0],
    fingering: "Index on fret 1 of the low E, ring and pinky on fret 3. Let the index lightly touch the unused strings to mute them.",
    mistakes: "Pressing too hard near the nut. Stay close to the fret wire.",
  }),
  chord({
    id: "b5",
    name: "B5",
    type: "power",
    startFret: 2,
    strings: [mute(), fretted(2, 1), fretted(4, 3), fretted(4, 4), mute(), mute()],
    tones: [11, 6],
    fingering: "Index on fret 2 of the A string, ring and pinky on fret 4. Touch the low E with the tip of the index to mute it.",
    mistakes: "Letting the open B and high E ring under distortion.",
  }),
  chord({
    id: "cadd9",
    name: "Cadd9",
    type: "color",
    startFret: 1,
    strings: [mute(), fretted(3, 2), fretted(2, 1), open(), fretted(3, 3), fretted(3, 4)],
    tones: [0, 4, 7, 2],
    fingering: "Keep the ring and pinky planted on fret 3 of the top two strings. Index and middle move between this, G, and Em7.",
    mistakes: "Lifting the anchored fingers during the change.",
  }),
  chord({
    id: "em7-rock",
    name: "Em7 rock",
    type: "color",
    startFret: 1,
    strings: [open(), fretted(2, 1), fretted(2, 2), open(), fretted(3, 3), fretted(3, 4)],
    tones: [4, 7, 11, 2],
    fingering: "The same anchored top two strings as Cadd9, with index and middle on fret 2 of the A and D strings.",
    mistakes: "Muting the open G string with the middle finger.",
  }),
  chord({
    id: "d-fsharp",
    name: "D/F#",
    type: "color",
    startFret: 1,
    strings: [fretted(2, "T"), mute(), open(), fretted(2, 1), fretted(3, 3), fretted(2, 2)],
    tones: [2, 6, 9],
    fingering: "Hold a D shape and hook the thumb over the neck for F# on the low E. The thumb also mutes the A string.",
    mistakes: "Letting the open A string ring under the bass note.",
    easier: "Use the index on the low E and play 2-x-0-2-3-x.",
  }),
  chord({
    id: "g-b",
    name: "G/B",
    type: "color",
    startFret: 1,
    strings: [mute(), fretted(2, 1), open(), open(), fretted(3, 3), fretted(3, 4)],
    tones: [7, 11, 2],
    fingering: "A passing chord between C and Am. Index on the A string, ring and pinky on fret 3 of the top strings.",
    mistakes: "Strumming the low E, which hides the walking bass line.",
  }),
  chord({
    id: "fmaj7",
    name: "Fmaj7",
    type: "color",
    startFret: 1,
    strings: [mute(), mute(), fretted(3, 3), fretted(2, 2), fretted(1, 1), open()],
    tones: [5, 9, 0, 4],
    fingering: "A staircase across frets 3, 2, and 1 with the high E open. A softer stand-in for F in ballads.",
    mistakes: "The index finger muting the open high E.",
  }),
  chord({
    id: "cmaj7",
    name: "Cmaj7",
    type: "color",
    startFret: 1,
    strings: [mute(), fretted(3, 3), fretted(2, 2), open(), open(), open()],
    tones: [0, 4, 7, 11],
    fingering: "Lift the index finger off a C chord and let the open B ring.",
    mistakes: "The middle finger touching the open G string.",
  }),
  chord({
    id: "a7sus4",
    name: "A7sus4",
    type: "color",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), open(), fretted(3, 3), open()],
    tones: [9, 2, 4, 7],
    fingering: "Two fingers and three open strings. A wide, ringing sound for mid-tempo rock.",
    mistakes: "Crowding the open strings between the fretted notes.",
  }),
];

const NOTE_PC: Record<string, number> = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

type Quality = "" | "m" | "dim" | "7" | "5";
type Parsed = { root: string; pc: number; tones: number[]; type: ChordType; quality: Quality };

const QUALITIES: Record<Quality, { intervals: number[]; type: ChordType }> = {
  "": { intervals: [0, 4, 7], type: "major" },
  m: { intervals: [0, 3, 7], type: "minor" },
  dim: { intervals: [0, 3, 6], type: "minor" },
  "7": { intervals: [0, 4, 7, 10], type: "seventh" },
  "5": { intervals: [0, 7], type: "power" },
};

function parseChordName(name: string): Parsed | null {
  const match = name.match(/^([A-G](?:##|#|bb|b)?)(m|dim|7|5)?$/);
  if (!match) return null;
  const letterPc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const root = match[1];
  const shift = [...root.slice(1)].reduce((sum, c) => sum + (c === "#" ? 1 : -1), 0);
  const pc = NOTE_PC[root] ?? (letterPc[root[0]] + shift + 12) % 12;
  const quality = (match[2] ?? "") as Quality;
  const { intervals, type } = QUALITIES[quality];
  return { root, pc, quality, type, tones: intervals.map((i) => (pc + i) % 12) };
}

/** Movable voicings as [fret offset, finger] per string, rooted on the low E or A string. */
type Grip = { rootString: 0 | 1; label: string; cells: ([number, Finger] | null)[] };
const X = null;
const GRIPS: Record<Quality, Grip[]> = {
  "": [
    { rootString: 0, label: "E-shape barre", cells: [[0, 1], [2, 3], [2, 4], [1, 2], [0, 1], [0, 1]] },
    { rootString: 1, label: "A-shape barre", cells: [X, [0, 1], [2, 3], [2, 3], [2, 3], [0, 1]] },
  ],
  m: [
    { rootString: 0, label: "Em-shape barre", cells: [[0, 1], [2, 3], [2, 4], [0, 1], [0, 1], [0, 1]] },
    { rootString: 1, label: "Am-shape barre", cells: [X, [0, 1], [2, 3], [2, 4], [1, 2], [0, 1]] },
  ],
  "7": [
    { rootString: 0, label: "E7-shape barre", cells: [[0, 1], [2, 3], [0, 1], [1, 2], [0, 1], [0, 1]] },
    { rootString: 1, label: "A7-shape barre", cells: [X, [0, 1], [2, 3], [0, 1], [2, 4], [0, 1]] },
  ],
  dim: [
    { rootString: 0, label: "diminished grip", cells: [[0, 1], [1, 2], [2, 4], [0, 1], X, X] },
    { rootString: 1, label: "diminished grip", cells: [X, [0, 1], [1, 2], [2, 4], [1, 3], X] },
  ],
  "5": [
    { rootString: 0, label: "power chord", cells: [[0, 1], [2, 3], [2, 4], X, X, X] },
    { rootString: 1, label: "power chord", cells: [X, [0, 1], [2, 3], [2, 4], X, X] },
  ],
};

function buildGrip(name: string, parsed: Parsed): Chord {
  const options = GRIPS[parsed.quality].map((grip) => ({ grip, fret: (parsed.pc - OPEN_MIDI[grip.rootString] + 120) % 12 || 12 }));
  const { grip, fret } = options.sort((a, b) => a.fret - b.fret)[0];
  const strings = grip.cells.map((cell) => (cell ? fretted(fret + cell[0], cell[1]) : mute())) as Chord["strings"];
  const barres: Barre[] = [];
  for (const finger of [1, 2, 3, 4] as Finger[]) {
    const held = strings.flatMap((string, i) => (string.finger === finger ? [i] : []));
    if (held.length > 1) barres.push({ fret: strings[held[0]].fret!, from: held[0], to: held[held.length - 1], finger });
  }
  const where = grip.rootString === 0 ? "low E" : "A";
  return {
    id: name,
    name,
    type: parsed.type,
    startFret: fret,
    strings,
    barres,
    tones: parsed.tones,
    fingering: `${grip.label[0].toUpperCase()}${grip.label.slice(1)} with the root ${parsed.root} on fret ${fret} of the ${where} string. The same grip slides to any other root.`,
    mistakes: barres.length ? "Pressing with the flat of the index finger. Roll it slightly onto its bony edge and stay close to the fret wire." : "Letting the unused strings ring. Rest the fretting fingers lightly against them.",
  };
}

export function chordForName(name: string): Chord | null {
  const known = CHORDS.find((chord) => chord.name === name || chord.id === name);
  if (known) return known;
  const parsed = parseChordName(name);
  if (!parsed) return null;
  // Reuse a library voicing for the same sound, such as Db for C# or B for "B barre".
  const same = CHORDS.find((chord) => {
    const other = parseChordName(chord.name.replace(/ barre$/, ""));
    return other && other.pc === parsed.pc && other.quality === parsed.quality;
  });
  if (same) return same.name.replace(/ barre$/, "") === name ? same : { ...same, id: name, name };
  const chord = buildGrip(name, parsed);
  return chordProblems(chord).length ? null : chord;
}

/** Chord names mentioned in a study note, such as "G, D, Am, C shapes". */
export function chordsInText(text: string): string[] {
  const found = [...text.matchAll(/(?:^|[^A-Za-z])([A-G](?:#|b)?(?:m|dim|7|5)?)(?![A-Za-z0-9#])/g)].map((m) => m[1]);
  return [...new Set(found)].filter((name) => chordForName(name));
}

export function soundingMidis(chord: Chord): number[] {
  return chord.strings.flatMap((string, index) => (string.fret == null ? [] : [OPEN_MIDI[index] + string.fret]));
}

export function chordProblems(chord: Chord): string[] {
  const problems: string[] = [];
  if (chord.strings.length !== 6) problems.push("needs 6 strings");
  if (chord.startFret < 1 || chord.startFret > 12) problems.push("start fret out of range");
  chord.strings.forEach((string, index) => {
    if (string.fret == null) {
      if (string.finger != null) problems.push(`string ${index} is muted but has a finger`);
      return;
    }
    if (!Number.isInteger(string.fret) || string.fret < 0 || string.fret > 15) problems.push(`string ${index} fret out of range`);
    if (string.fret === 0 && string.finger != null) problems.push(`string ${index} is open but has a finger`);
    if (string.fret > 0 && string.finger == null) problems.push(`string ${index} is fretted but has no finger`);
    if (string.finger != null && string.finger !== "T" && ![1, 2, 3, 4].includes(string.finger)) problems.push(`string ${index} finger is not 1-4 or T`);
    if (string.finger === "T" && index > 1) problems.push(`thumb used above the A string`);
    if (string.fret > 0 && string.fret < chord.startFret) problems.push(`string ${index} is below the starting fret`);
    if (string.fret >= chord.startFret + 5) problems.push(`string ${index} is outside the diagram window`);
  });
  for (const barre of chord.barres) {
    if (barre.from < 0 || barre.to > 5 || barre.from > barre.to) problems.push("barre string range invalid");
    for (let s = barre.from; s <= barre.to; s++) {
      const string = chord.strings[s];
      const heldByBarre = string.fret === barre.fret && string.finger === barre.finger;
      const stoppedAbove = string.fret != null && string.fret > barre.fret;
      if (!heldByBarre && !stoppedAbove) problems.push(`barre does not match string ${s}`);
    }
  }
  const heard = new Set(soundingMidis(chord).map((midi) => midi % 12));
  if (heard.size === 0) problems.push("no sounding strings");
  for (const pc of heard) {
    if (!chord.tones.includes(pc)) problems.push(`unexpected pitch class ${pc}`);
  }
  if (![...chord.tones].some((pc) => heard.has(pc))) problems.push("chord tones missing");
  return problems;
}
