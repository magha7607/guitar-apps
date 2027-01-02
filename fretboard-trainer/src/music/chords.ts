import { FLATS, OPEN_MIDI, SHARPS } from "./theory";

export type Finger = 1 | 2 | 3 | 4 | "T";
export type ChordType = "major" | "minor" | "seventh" | "sus" | "power" | "barre" | "color";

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
  { id: "power", label: "Power" },
  { id: "barre", label: "Barre" },
  { id: "color", label: "Color" },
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
    easier: "If the full shape buzzes, play Cadd9 or hold only the top four strings: x-x-2-0-1-0.",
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
    easier: "A smaller G is 3-2-0-0-3-3, using the pinky on the B string if the stretch to the high E is awkward.",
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
    mistakes: "Letting the open G string ring, which adds a major color the power chord does not want.",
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
    fingering: "Open D, index on the G string, ring finger on the B string. Mute both E strings and the high E if it rings.",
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
    mistakes: "Letting the low E ring, which adds an F# under the B chord.",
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
    id: "cadd9",
    name: "Cadd9",
    type: "color",
    startFret: 1,
    strings: [mute(), fretted(3, 2), fretted(2, 1), open(), fretted(3, 3), fretted(3, 4)],
    tones: [0, 4, 7, 2],
    fingering: "Middle finger on the A string, index on the D string, ring and pinky on fret 3 of the top two strings.",
    mistakes: "Lifting the ring and pinky when moving to G or Em7. Keep them planted as anchors.",
  }),
  chord({
    id: "fmaj7",
    name: "Fmaj7",
    type: "color",
    startFret: 1,
    strings: [mute(), mute(), fretted(3, 3), fretted(2, 2), fretted(1, 1), open()],
    tones: [5, 9, 0, 4],
    fingering: "The same staircase as C, moved over one string. Let the open high E ring for the major 7th.",
    mistakes: "Catching the low strings. Start the strum on the D string.",
  }),
  chord({
    id: "d-fs",
    name: "D/F#",
    type: "color",
    startFret: 1,
    strings: [fretted(2, "T"), mute(), open(), fretted(2, 1), fretted(3, 3), fretted(2, 2)],
    tones: [2, 6, 9],
    fingering: "Hold a D chord and hook the thumb over the neck to fret 2 of the low E. The thumb also mutes the A string.",
    mistakes: "A buzzing low E. Press with the pad of the thumb, close to the fret wire.",
    easier: "Use the index finger on the low E and skip the high E: 2-x-0-2-3-x.",
  }),
  chord({
    id: "g-b",
    name: "G/B",
    type: "color",
    startFret: 1,
    strings: [mute(), fretted(2, 1), open(), open(), fretted(3, 3), fretted(3, 4)],
    tones: [7, 11, 2],
    fingering: "Index finger on fret 2 of the A string, ring and pinky on fret 3 of the top strings. A passing chord between C and Am.",
    mistakes: "Hitting the open low E, which muddies the bass line.",
  }),
  chord({
    id: "a7sus4",
    name: "A7sus4",
    type: "color",
    startFret: 1,
    strings: [mute(), open(), fretted(2, 1), open(), fretted(3, 3), open()],
    tones: [9, 2, 4, 7],
    fingering: "Index on fret 2 of the D string and ring finger on fret 3 of the B string. Three open strings ring through.",
    mistakes: "The ring finger leaning on the high E and choking it.",
  }),
  chord({
    id: "a5-5",
    name: "A5 (fret 5)",
    type: "power",
    startFret: 5,
    strings: [fretted(5, 1), fretted(7, 3), fretted(7, 4), mute(), mute(), mute()],
    tones: [9, 4],
    fingering: "Index on the root, ring on the fifth, pinky on the octave. This grip moves anywhere on the low E string.",
    mistakes: "Open strings ringing under distortion. Lay the index finger flat across them.",
  }),
  chord({
    id: "f5",
    name: "F5",
    type: "power",
    startFret: 1,
    strings: [fretted(1, 1), fretted(3, 3), fretted(3, 4), mute(), mute(), mute()],
    tones: [5, 0],
    fingering: "The movable power chord at fret 1. A favorite borrowed chord in E and A rock riffs.",
    mistakes: "Fret buzz from the stretch near the nut. Keep the elbow in and the thumb low.",
  }),
  chord({
    id: "b5",
    name: "B5",
    type: "power",
    startFret: 1,
    strings: [mute(), fretted(2, 1), fretted(4, 3), fretted(4, 4), mute(), mute()],
    tones: [11, 6],
    fingering: "Root on fret 2 of the A string. Touch the low E with the tip of the index finger to mute it.",
    mistakes: "The open G string sneaking in. Flatten the pinky slightly to cover it.",
  }),
  chord({
    id: "fsharp-m",
    name: "F#m",
    type: "barre",
    startFret: 2,
    strings: [fretted(2, 1), fretted(4, 3), fretted(4, 4), fretted(2, 1), fretted(2, 1), fretted(2, 1)],
    barres: [{ fret: 2, from: 0, to: 5, finger: 1 }],
    tones: [6, 9, 1],
    fingering: "E minor shape behind a full barre at fret 2. A common home chord in hard rock.",
    mistakes: "A dead G string under the crease of the index finger. Shift the barre up or down a little.",
    easier: "Play just the top four strings: x-x-4-2-2-2.",
  }),
  chord({
    id: "bm",
    name: "Bm",
    type: "barre",
    startFret: 2,
    strings: [mute(), fretted(2, 1), fretted(4, 3), fretted(4, 4), fretted(3, 2), fretted(2, 1)],
    barres: [{ fret: 2, from: 1, to: 5, finger: 1 }],
    tones: [11, 2, 6],
    fingering: "A minor shape behind a barre at fret 2, rooted on the A string.",
    mistakes: "The high E dropping out. Arch the middle finger so it clears that string.",
    easier: "Play the top four strings without the full barre: x-x-4-4-3-2.",
  }),
];

const NOTE_PC: Record<string, number> = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

function parseChordName(name: string): { root: string; pc: number; tones: number[]; type: ChordType } | null {
  const match = name.match(/^([A-G](?:#|b)?)(m|dim|7)?$/);
  if (!match) return null;
  const letterPc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const root = match[1];
  const pc = NOTE_PC[root] ?? (letterPc[root[0]] + (root.endsWith("#") ? 1 : root.endsWith("b") ? -1 : 0) + 12) % 12;
  if (pc == null || Number.isNaN(pc)) return null;
  if (match[2] === "m") return { root: match[1], pc, tones: [pc, (pc + 3) % 12, (pc + 7) % 12], type: "minor" };
  if (match[2] === "dim") return { root: match[1], pc, tones: [pc, (pc + 3) % 12, (pc + 6) % 12], type: "minor" };
  if (match[2] === "7") return { root: match[1], pc, tones: [pc, (pc + 4) % 12, (pc + 7) % 12, (pc + 10) % 12], type: "seventh" };
  return { root: match[1], pc, tones: [pc, (pc + 4) % 12, (pc + 7) % 12], type: "major" };
}

type Grip = { frets: (number | null)[]; fingers: (Finger | null)[]; barres: [number, number, number, Finger][] };

/** Standard movable grips. Frets are offsets from the root fret. */
const GRIPS: Record<string, { e?: Grip; a: Grip }> = {
  major: {
    e: { frets: [0, 2, 2, 1, 0, 0], fingers: [1, 3, 4, 2, 1, 1], barres: [[0, 0, 5, 1]] },
    a: { frets: [null, 0, 2, 2, 2, 0], fingers: [null, 1, 3, 3, 3, 1], barres: [[0, 1, 5, 1], [2, 2, 4, 3]] },
  },
  m: {
    e: { frets: [0, 2, 2, 0, 0, 0], fingers: [1, 3, 4, 1, 1, 1], barres: [[0, 0, 5, 1]] },
    a: { frets: [null, 0, 2, 2, 1, 0], fingers: [null, 1, 3, 4, 2, 1], barres: [[0, 1, 5, 1]] },
  },
  "7": {
    e: { frets: [0, 2, 0, 1, 0, 0], fingers: [1, 3, 1, 2, 1, 1], barres: [[0, 0, 5, 1]] },
    a: { frets: [null, 0, 2, 0, 2, 0], fingers: [null, 1, 3, 1, 4, 1], barres: [[0, 1, 5, 1]] },
  },
  dim: {
    a: { frets: [null, 0, 1, 2, 1, null], fingers: [null, 1, 2, 4, 3, null], barres: [] },
  },
};

function shapeFrom(name: string, parsed: { pc: number; tones: number[]; type: ChordType }, quality: string): Chord {
  const grips = GRIPS[quality];
  const eFret = (parsed.pc - OPEN_MIDI[0] + 120) % 12 || 12;
  const aFret = (parsed.pc - OPEN_MIDI[1] + 120) % 12 || 12;
  const useE = grips.e != null && eFret <= aFret;
  const grip = useE ? grips.e! : grips.a;
  const root = useE ? eFret : aFret;
  const strings = grip.frets.map((offset, i) => ({
    fret: offset == null ? null : root + offset,
    finger: grip.fingers[i],
  })) as Chord["strings"];
  const where = `${useE ? "low E" : "A"} string at fret ${root}`;
  const dim = quality === "dim";
  return {
    id: name,
    name,
    type: parsed.type,
    startFret: root,
    strings,
    barres: grip.barres.map(([offset, from, to, finger]) => ({ fret: root + offset, from, to, finger })),
    tones: parsed.tones,
    fingering: dim
      ? `Compact diminished grip with the root on the ${where}. Play only the four middle strings.`
      : `${useE ? "E" : "A"}-shape barre chord with the root on the ${where}. Roll the index finger slightly onto its side.`,
    mistakes: dim
      ? "Letting the outer strings ring. Rest the fretting fingers lightly against them."
      : "Squeezing harder instead of moving the barre closer to the fret wire.",
  };
}

export function chordForName(name: string): Chord | null {
  const known = CHORDS.find((chord) => chord.name === name || chord.id === name || chord.name === `${name} barre`);
  if (known) return known;
  const parsed = parseChordName(name);
  if (!parsed) return null;
  const quality = name.slice(parsed.root.length) || "major";
  return shapeFrom(name, parsed, quality);
}

const LETTERS = "CDEFGAB";
const LETTER_STEPS = [0, 2, 4, 5, 7, 9, 11];
/** Letter steps above the root for each interval. */
const INTERVAL_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

/** Spell a chord tone by its interval from the root, so C7 has a Bb and E has a G#. */
export function chordToneName(chord: Chord, pc: number): string {
  const root = chord.tones[0];
  const start = LETTERS.indexOf(chord.name[0]);
  if (start < 0) return SHARPS[pc];
  const index = (start + INTERVAL_STEPS[(pc - root + 12) % 12]) % 7;
  const diff = (pc - LETTER_STEPS[index] + 18) % 12 - 6;
  if (diff === 0) return LETTERS[index];
  if (diff === 1) return `${LETTERS[index]}#`;
  if (diff === -1) return `${LETTERS[index]}b`;
  return (/^[A-G]b/.test(chord.name) ? FLATS : SHARPS)[pc];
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
