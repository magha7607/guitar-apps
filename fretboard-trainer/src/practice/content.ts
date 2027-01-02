export const ROUTINE = [
  { minutes: 5, title: "Note drills", detail: "Name the note and Find the fret" },
  { minutes: 3, title: "Warm-up", detail: "Chromatic 1-2-3-4" },
  { minutes: 4, title: "Technique or scales", detail: "Alternate picking or E minor pentatonic" },
  { minutes: 8, title: "Songs", detail: "Guns N' Roses or Pearl Jam" },
];

export const LESSONS = [
  {
    id: "find",
    title: "Find every occurrence",
    body: "Pick a note, C to start. On each string from low E to high E, play every place that note appears between the open string and fret 12, and say its name out loud. Then go back down. Once C is easy, switch to G, then A, then a sharp such as F#.",
    after: "Check yourself with Explore set to Natural notes, or use Find the fret and ask for the same note on different strings.",
  },
  {
    id: "octave",
    title: "Octave shapes",
    body: "If you know a note on the low E or A string, the same note an octave higher sits two strings over and two frets up. If the shape starts on the D or G string, the octave is two strings over and three frets up, because the G and B strings are tuned a third apart instead of a fourth. Learn the low E and A strings first, then use these shapes to name notes on the D, G, B and high E strings.",
    after: "Example: fret 5 on the low E string is A, so fret 7 on the D string is also A. Fret 5 on the D string is G, so fret 8 on the B string is also G.",
  },
  {
    id: "chromatic",
    title: "Chromatic 1-2-3-4",
    body: "Use one finger per fret: index on fret 1, middle on 2, ring on 3, pinky on 4. Play frets 1, 2, 3, 4 on the low E string, then shift up one fret and play 2, 3, 4, 5, and keep going to fret 12. Come back down, then move to the A string and repeat. Alternate pick every note, keep fingers close to the frets, and press just hard enough for a clean note. Start around 60 BPM, one note per click.",
    after: "",
  },
  {
    id: "penta",
    title: "E minor pentatonic, box 1",
    body: "E minor pentatonic is E, G, A, B, D. Box 1 is the most common rock lead shape, and it sits at frets 12 to 15 in E, with the root E on the low E string at fret 12. The same shape at the open position, frets 0 to 3, gives the identical notes an octave lower. Play it up and down slowly, then start making short phrases: bend the G string at fret 14 up a whole step, add vibrato on held notes, and land phrases on the root E. Minor pentatonic box 1 is the core vocabulary of much of the lead playing in Guns N' Roses and Pearl Jam solos, so once the shape is under your fingers, move it to other roots, such as A at fret 5 or D at fret 10.",
    after: "",
  },
  {
    id: "picking",
    title: "Alternate picking",
    body: "Pick strictly down, up, down, up, and keep the pick moving in a steady small motion even between strings. Play eight notes on each open string, low E to high E and back. Then play the chromatic pattern above with alternate picking. Start at 60 BPM with one note per click, then two notes per click, and add 5 BPM when a tempo feels easy.",
    after: "",
  },
  {
    id: "power",
    title: "Power chord roots",
    body: "Most hard-rock rhythm parts are power chords: a root, the fifth one string over and two frets up, and often the octave above that. Pick a root and find it on both the low E and the A string. Knowing both spots lets you choose the shorter move between chords. In half-step-down tuning, the same shapes sound one fret lower, so players usually keep naming them by the standard shape.",
    after: "Drill: call out G, C, D, A and land on each root within one beat at 60 BPM.",
  },
  {
    id: "bends",
    title: "Bend targets",
    body: "A bend is only expressive when it lands in tune. Before you bend, play the target note so your ear knows where to stop. Push with the ring finger, back it up with the middle and index, and turn from the wrist. Whole-step bends on the G and B strings carry much of the vocal quality in classic rock solos.",
    after: "Play the target, then the starting note, then bend up to match. Hold for two beats and add slow vibrato.",
  },
  {
    id: "triads",
    title: "Triads on the top strings",
    body: "Three-note chords on the G, B, and high E strings cut through a band mix and map the chord tones inside each pentatonic box. Learn the three inversions of one chord up the neck, then aim for the nearest chord tone whenever the chord changes under a solo.",
    after: "Try G, C, and D without moving more than three frets between them.",
  },
  {
    id: "routine",
    title: "20-minute daily routine",
    body: "Five minutes on notes: one round of Name the note and one of Find the fret, starting with low E and A, frets 0 to 5, and widening as your score climbs. Three minutes on the chromatic 1-2-3-4 warm-up with the metronome. Four minutes on alternate picking or E minor pentatonic box 1, alternating days. Eight minutes on a Guns N' Roses or Pearl Jam song, naming the notes of the riff or lick you are working on as you play it.",
    after: "",
  },
] as const;

export type LessonId = (typeof LESSONS)[number]["id"];

export function isLessonId(v: unknown): v is LessonId {
  return LESSONS.some((l) => l.id === v);
}
