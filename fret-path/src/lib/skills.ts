import type { Exercise, Highlight, Lesson, PracticeCard, Quiz, Unit } from "./exercises";
import {
  INTERVALS,
  MAJOR_SCALE,
  degreeLabel,
  describePosition,
  majorScaleNames,
  midiAt,
  mulberry32,
  noteLabel,
  otherChoices,
  pcOf,
  pentatonicBox,
  pick,
  pitchClass,
  shuffle,
  stringName,
  topTriads,
  type AccidentalStyle,
  type Interval,
  type Position,
  type TriadQuality,
} from "./theory";

type Rand = () => number;

const midiOf = (p: Position) => midiAt(p.string, p.fret);

function range(notes: Position[], pad = 1): [number, number] {
  const frets = notes.map((n) => n.fret);
  return [Math.max(0, Math.min(...frets) - pad), Math.max(...frets) + pad];
}

function labeled(notes: Position[], rootPc: number): Highlight[] {
  return notes.map((n) => ({ ...n, label: degreeLabel(midiOf(n), rootPc), root: pitchClass(midiOf(n)) === rootPc }));
}

function card(prompt: string, detail: string, bpm: number, marks: Highlight[], extra: Partial<PracticeCard> = {}): PracticeCard {
  return { kind: "practice", prompt, detail, bpm, marks, frets: range(marks), ...extra };
}

function quiz(prompt: string, answer: string, wrong: string[], explain: string, rand: Rand, extra: Partial<Quiz> = {}): Quiz {
  return { kind: "quiz", prompt, answer, choices: otherChoices(answer, wrong, rand), explain, ...extra };
}

const line = (notes: Position[]) => notes.map((n) => [midiOf(n)]);
const at = (string: number, ...frets: number[]): Position[] => frets.map((fret) => ({ string, fret }));
const unique = (notes: Position[]) => notes.filter((n, i) => notes.findIndex((m) => m.string === n.string && m.fret === n.fret) === i);

/** Finds `semitones` above a root on the next one or two strings, inside a five-fret window. */
export function intervalTarget(root: Position, semitones: number): Position | null {
  const target = midiOf(root) + semitones;
  for (let string = root.string + 1; string <= Math.min(5, root.string + 2); string++) {
    const fret = target - midiAt(string, 0);
    if (fret >= 0 && Math.abs(fret - root.fret) <= 3) return { string, fret };
  }
  return null;
}

function intervalFind(root: Position, semitones: number, what: string): Exercise {
  const style = spellFor(midiOf(root), semitones);
  const target = intervalTarget(root, semitones)!;
  const [fretMin, fretMax] = [Math.max(0, root.fret - 3), root.fret + 4];
  return {
    kind: "find-fret",
    prompt: `The root ${noteLabel(midiOf(root), style)} is marked. Find ${what} on the ${stringName(target.string)}.`,
    string: target.string,
    fretMin,
    fretMax,
    pitchClasses: [pitchClass(midiOf(target))],
    style,
    anchor: root,
    explain: `${what[0].toUpperCase()}${what.slice(1)} of ${noteLabel(midiOf(root), style)} is ${noteLabel(midiOf(target), style)}, ${semitones} half steps up.`,
  };
}

function intervalName(root: Position, interval: Interval, options: Interval[], rand: Rand): Quiz {
  const target = intervalTarget(root, interval.semitones)!;
  return quiz(
    `From the root ${noteLabel(midiOf(root))}, which interval is the note marked with a question mark?`,
    interval.name,
    options.map((o) => o.name),
    `${noteLabel(midiOf(root), spellFor(midiOf(root), interval.semitones))} up to ${noteLabel(midiOf(target), spellFor(midiOf(root), interval.semitones))} is ${interval.semitones} half steps. ${interval.feel}`,
    rand,
    { marks: [{ ...root, label: "R", root: true }, { ...target, label: "?" }], frets: range([root, target], 2) },
  );
}

const bySemis = (...semis: number[]) => INTERVALS.filter((i) => semis.includes(i.semitones));

/** Picks sharps or flats so common intervals read naturally (C to Eb, E to G#). */
function spellFor(root: number, semitones: number): AccidentalStyle {
  const pc = pitchClass(root);
  if ([1, 3, 8, 10].includes(pc)) return "flat";
  if (pc === 6) return "sharp";
  if ([3, 8, 10].includes(semitones)) return pc === 4 || pc === 11 || pc === 9 ? "sharp" : "flat";
  return pc === 5 ? "flat" : "sharp";
}

/** Cycles through every interval before repeating one. */
function earRound(options: Interval[], count: number, rand: Rand, together: (i: number) => boolean = () => false): Quiz[] {
  const order: Interval[] = [];
  while (order.length < count) order.push(...shuffle(options, rand));
  return order.slice(0, count).map((interval, i) => earQuiz(options, rand, together(i), interval));
}

export function earQuiz(options: Interval[], rand: Rand, together = false, forced?: Interval): Quiz {
  const interval = forced ?? pick(options, rand);
  const root = 48 + Math.floor(rand() * 10);
  const top = root + interval.semitones;
  const style = spellFor(root, interval.semitones);
  return quiz(
    "Listen to the two notes. Which interval is it?",
    interval.name,
    options.map((o) => o.name),
    `You heard ${noteLabel(root, style)} then ${noteLabel(top, style)}. ${interval.feel}`,
    rand,
    { audio: [root, top], together },
  );
}

export function chordQualityQuiz(rand: Rand, index?: number): Quiz {
  const qualities = [
    { name: "Major", steps: [0, 4, 7], why: "A major 3rd over the root sounds bright and settled." },
    { name: "Minor", steps: [0, 3, 7], why: "A minor 3rd over the root sounds darker." },
    { name: "Dominant 7th", steps: [0, 4, 7, 10], why: "A major triad plus a minor 7th sounds bluesy and wants to resolve." },
    { name: "Sus4", steps: [0, 5, 7], why: "A 4th replaces the 3rd, so the chord hangs in the air." },
  ];
  const quality = index === undefined ? pick(qualities, rand) : qualities[index % qualities.length];
  const root = 48 + Math.floor(rand() * 8);
  return quiz(
    "Listen to the chord. What quality is it?",
    quality.name,
    qualities.map((q) => q.name),
    quality.why,
    rand,
    { audio: quality.steps.map((s) => root + s), together: true },
  );
}

const NUMERALS = ["I", "ii", "iii", "IV", "V", "vi"];
const QUALITY_SUFFIX = ["", "m", "m", "", "", "m"];

export function diatonicChords(tonic: string): string[] {
  return majorScaleNames(tonic)
    .slice(0, 6)
    .map((name, i) => name + QUALITY_SUFFIX[i]);
}

function numberQuiz(tonic: string, degree: number, rand: Rand): Quiz {
  const chords = diatonicChords(tonic);
  return quiz(
    `In the key of ${tonic} major, what is the ${NUMERALS[degree]} chord?`,
    chords[degree],
    chords,
    `${tonic} major: ${chords.map((c, i) => `${NUMERALS[i]} ${c}`).join(", ")}.`,
    rand,
  );
}

function reverseNumberQuiz(tonic: string, degree: number, rand: Rand): Quiz {
  const chords = diatonicChords(tonic);
  return quiz(
    `In ${tonic} major, which number is the ${chords[degree]} chord?`,
    NUMERALS[degree],
    NUMERALS,
    `Count up the scale: ${majorScaleNames(tonic).slice(0, degree + 1).join(", ")}. ${chords[degree]} is ${NUMERALS[degree]}.`,
    rand,
  );
}

const INVERSIONS = ["Root position", "1st inversion", "2nd inversion"];
const LOWEST = ["the root", "the 3rd", "the 5th"];

function triadQuiz(name: string, quality: TriadQuality, inversion: number, rand: Rand): Quiz {
  const rootPc = pcOf(name);
  const shape = topTriads(rootPc, quality).find((t) => t.inversion === inversion && t.notes.every((n) => n.fret > 0))!;
  const chord = quality === "major" ? `${name} major` : `${name} minor`;
  const style: AccidentalStyle = name.includes("b") || name === "F" || (quality === "minor" && ["C", "D", "G"].includes(name)) ? "flat" : "sharp";
  const spelled = shape.notes.map((n) => noteLabel(midiOf(n), style)).join(", ");
  return quiz(
    `This ${chord} triad is ${spelled} from low to high. Which inversion is it?`,
    INVERSIONS[inversion],
    INVERSIONS,
    `${LOWEST[inversion][0].toUpperCase()}${LOWEST[inversion].slice(1)} is the lowest note, which makes it ${INVERSIONS[inversion].toLowerCase()}.`,
    rand,
    { marks: shape.notes.map((n) => ({ ...n, label: noteLabel(midiOf(n), style) })), frets: range(shape.notes, 2) },
  );
}

function bendQuiz(string: number, fret: number, semitones: 1 | 2, rand: Rand): Quiz {
  const target = midiAt(string, fret + semitones);
  const size = semitones === 2 ? "whole-step" : "half-step";
  return quiz(
    `You play a ${size} bend from ${describePosition({ string, fret })}. Which note should it reach?`,
    noteLabel(target),
    [-2, -1, 1, 2, 3].map((d) => noteLabel(target + d)),
    `A ${size} bend raises the pitch ${semitones === 2 ? "two frets" : "one fret"}, to the sound of fret ${fret + semitones}. Play that fret first to check your pitch.`,
    rand,
    { marks: [{ string, fret, label: noteLabel(target - semitones) }], frets: [fret - 2, fret + 3] },
  );
}

function repeat<T>(count: number, make: (i: number) => T): T[] {
  return Array.from({ length: count }, (_, i) => make(i));
}

function lesson(id: string, title: string, build: (rand: Rand) => Exercise[]): Lesson {
  const seed = [...id].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7) >>> 0;
  return { id, title, exercises: build(mulberry32(seed)) };
}

const ROOTS: Position[] = [
  { string: 0, fret: 5 },
  { string: 1, fret: 5 },
  { string: 0, fret: 8 },
  { string: 1, fret: 7 },
  { string: 0, fret: 7 },
  { string: 1, fret: 3 },
  { string: 0, fret: 3 },
  { string: 1, fret: 10 },
];

const A = 9;
const E = 4;
const boxA1 = pentatonicBox(A, 1);
const boxA5 = pentatonicBox(A, 5);

const triadCard = (name: string, quality: TriadQuality, inversion: number, detail: string) => {
  const rootPc = pcOf(name);
  const shape = topTriads(rootPc, quality).find((t) => t.inversion === inversion && t.notes.every((n) => n.fret > 0))!;
  return card(`${name} ${quality}, ${INVERSIONS[inversion].toLowerCase()}`, detail, 70, labeled(shape.notes, rootPc), {
    frets: range(shape.notes, 2),
    demo: [...line(shape.notes), shape.notes.map(midiOf)],
  });
};

/** Voice-led triads: each chord takes the shape closest to the one before. */
export function voiceLead(chords: { root: string; quality: TriadQuality }[], start = 5): Position[][] {
  let center = start;
  return chords.map(({ root, quality }) => {
    const mid = (notes: Position[]) => notes.reduce((sum, n) => sum + n.fret, 0) / 3;
    const best = topTriads(pcOf(root), quality)
      .filter((t) => t.notes.every((n) => n.fret > 0))
      .reduce((a, b) => (Math.abs(mid(b.notes) - center) < Math.abs(mid(a.notes) - center) ? b : a));
    center = mid(best.notes);
    return best.notes;
  });
}

const shapeText = (notes: Position[]) => notes.map((n) => n.fret).join("-");
const PROGRESSION: { root: string; quality: TriadQuality; name: string }[] = [
  { root: "G", quality: "major", name: "G" },
  { root: "C", quality: "major", name: "C" },
  { root: "D", quality: "major", name: "D" },
  { root: "E", quality: "minor", name: "Em" },
];
const led = voiceLead(PROGRESSION, 5);

const legatoRun = [...at(2, 5, 7), ...at(3, 5, 7), ...at(4, 5, 8), ...at(5, 8, 5), ...at(4, 8, 5)];
const phrase = [...at(3, 7), ...at(4, 5, 8), ...at(5, 5), ...at(4, 8, 5), ...at(3, 7)];
const link = [...at(3, 5, 7, 9), ...at(4, 8, 10), ...at(5, 8, 10, 12)];
const blues = [...boxA1, { string: 1, fret: 6 }, { string: 3, fret: 8 }].sort((a, b) => a.string - b.string || a.fret - b.fret);
const eShape = [0, 2, 2, 1, 0, 0].map((f, string) => ({ string, fret: f + 5 }));
const aShape = [0, 2, 2, 2, 0].map((f, i) => ({ string: i + 1, fret: f + 5 }));

export const SKILL_UNITS: Unit[] = [
  {
    id: "skill-intervals",
    title: "Intervals from the root",
    subtitle: "See every barre chord as root, 3rd and 5th",
    accent: "#58cc02",
    lessons: [
      lesson("skill-int-1", "Inside the barre chord", () => [
        card("E-shape barre: A major", "This is an open E chord moved to fret 5. Find the three roots (R), the two 5ths and the single major 3rd on the G string. Move that 3rd down one fret and the chord turns minor.", 70, labeled(eShape, A), { demo: [...line(eShape), eShape.map(midiOf)] }),
        card("A-shape barre: D major", "An open A chord moved to fret 5. The root sits on the A and G strings, and the major 3rd is on the B string.", 70, labeled(aShape, 2), { demo: [...line(aShape), aShape.map(midiOf)] }),
        intervalFind(ROOTS[0], 7, "the 5th"),
        intervalFind(ROOTS[1], 4, "the major 3rd"),
        intervalFind(ROOTS[2], 4, "the major 3rd"),
        intervalFind(ROOTS[3], 3, "the minor 3rd"),
        intervalFind(ROOTS[4], 3, "the minor 3rd"),
        intervalFind(ROOTS[5], 7, "the 5th"),
        intervalFind(ROOTS[6], 4, "the major 3rd"),
        intervalFind(ROOTS[7], 3, "the minor 3rd"),
      ]),
      lesson("skill-int-2", "Name the distance", (rand) => {
        const options = bySemis(3, 4, 5, 7, 10, 12);
        return [
          card("Measure from any root", "Every shape you know is a set of distances from the root. Here are the common ones around A at fret 5. Say each number out loud as you play it.", 66, labeled([{ string: 0, fret: 5 }, ...[3, 4, 5, 7, 10, 12].map((s) => intervalTarget({ string: 0, fret: 5 }, s)!)], A)),
          ...shuffle([...options, ...options.slice(0, 2)], rand).map((interval, i) => intervalName(ROOTS[i], interval, options, rand)),
        ];
      }),
    ],
  },
  {
    id: "skill-harmony",
    title: "Chords in a key",
    subtitle: "Use numbers to learn and move progressions",
    accent: "#1cb0f6",
    lessons: [
      lesson("skill-key-1", "The number system", (rand) => {
        const roots = MAJOR_SCALE.slice(0, 6).map((step, i) => ({ string: 0, fret: 3 + step, label: NUMERALS[i], root: i === 0 }));
        return [
          card("Six chords in G major", "Build a chord on each note of the major scale. I, IV and V are major. ii, iii and vi are minor. In G that is G, Am, Bm, C, D and Em. Play each as a barre chord from these roots.", 72, roots, { demo: line(roots) }),
          numberQuiz("G", 4, rand),
          numberQuiz("G", 5, rand),
          numberQuiz("C", 3, rand),
          numberQuiz("C", 1, rand),
          numberQuiz("D", 5, rand),
          numberQuiz("A", 4, rand),
          numberQuiz("E", 1, rand),
          numberQuiz("F", 3, rand),
        ];
      }),
      lesson("skill-key-2", "Move a progression", (rand) => [
        card("I, V, vi, IV in any key", "Learn progressions as numbers. In G, I–V–vi–IV is G, D, Em, C. In A it is A, E, F#m, D. Play both, one bar per chord, then work out the same numbers in D.", 80, [
          { string: 0, fret: 3, label: "I", root: true },
          { string: 1, fret: 5, label: "V" },
          { string: 1, fret: 7, label: "vi" },
          { string: 1, fret: 3, label: "IV" },
        ], { demo: [[43, 47, 50], [50, 54, 57], [52, 55, 59], [48, 52, 55]] }),
        reverseNumberQuiz("G", 5, rand),
        reverseNumberQuiz("C", 4, rand),
        reverseNumberQuiz("D", 3, rand),
        reverseNumberQuiz("A", 1, rand),
        quiz("G, C, D is I–IV–V in G. What is it in A?", "A, D, E", ["A, D, F#m", "A, E, D", "A, C, E"], "Count up the A major scale: D is 4 and E is 5.", rand),
        quiz("Em, C, G, D is vi–IV–I–V in G. What is it in C?", "Am, F, C, G", ["Am, F, G, C", "Dm, F, C, G", "Em, F, C, G"], "In C major, vi is Am, IV is F, I is C and V is G.", rand),
        quiz("Which chord is the relative minor of D major?", "Bm", ["Em", "F#m", "Dm"], "The relative minor starts on the 6th note of the major scale, three frets below the major root.", rand),
        quiz("A song in E minor uses the same notes as which major key?", "G major", ["E major", "C major", "D major"], "E is the 6th note of G major, so the two keys share their notes.", rand),
      ]),
    ],
  },
  {
    id: "skill-triads",
    title: "Triads up the neck",
    subtitle: "Three-note chords on the top strings",
    accent: "#ce82ff",
    lessons: [
      lesson("skill-tri-1", "Three shapes for one chord", (rand) => [
        triadCard("C", "major", 0, "Only three notes, on the G, B and high E strings, with the root lowest. This is the top of an A-shape C barre chord. Small shapes like this cut through a band mix."),
        triadCard("C", "major", 1, "The same three notes in a new order, with the 3rd (E) lowest. This is the top of an E-shape C barre chord at fret 8."),
        triadCard("C", "major", 2, "The 5th (G) is lowest. This is the top of a D-shape chord moved up the neck. Move between all three shapes without stopping."),
        triadQuiz("G", "major", 0, rand),
        triadQuiz("A", "minor", 1, rand),
        triadQuiz("D", "major", 2, rand),
        triadQuiz("E", "minor", 0, rand),
        triadQuiz("F", "major", 1, rand),
        triadQuiz("B", "minor", 2, rand),
      ]),
      lesson("skill-tri-2", "Smooth chord changes", (rand) => [
        card(
          "Stay in one area",
          `Play ${PROGRESSION.map((c, i) => `${c.name} (${shapeText(led[i])})`).join(", ")}. Frets are listed G, B, high E. Choose the nearest shape each time so your hand barely moves.`,
          72,
          unique(led.flat()),
          { demo: led.map((notes) => notes.map(midiOf)), targetBpm: 100 },
        ),
        quiz("Which note do G major and C major share?", "G", ["B", "C", "D", "E"], "G major is G B D and C major is C E G. Hold the shared G while the other notes move.", rand),
        quiz("Which two notes do C major and A minor share?", "C and E", ["C and G", "E and G", "A and C"], "C E G and A C E differ by one note: G moves up to A.", rand),
        quiz("To turn a major triad into minor, what moves?", "3rd down a fret", ["5th down a fret", "Root down a fret", "3rd up a fret"], "Lowering the major 3rd by one half step makes the chord minor.", rand),
        quiz("To turn a major triad into sus4, what moves?", "3rd up a fret", ["5th up a fret", "3rd down a fret", "Root up a fret"], "Sus4 replaces the major 3rd with the 4th, one fret higher.", rand),
        triadQuiz("A", "major", 2, rand),
        triadQuiz("D", "minor", 1, rand),
      ]),
    ],
  },
  {
    id: "skill-lead",
    title: "Lead technique",
    subtitle: "In-tune bends, even legato, connected boxes",
    accent: "#ff9600",
    lessons: [
      lesson("skill-lead-1", "Bends that land in tune", (rand) => [
        card("Check, then bend", "Play fret 9 on the G string and remember the pitch. Then bend fret 7 up to match it, with three fingers behind the bend. Turn from the wrist and hold the top for two beats.", 60, [
          { string: 3, fret: 7, label: "D" },
          { string: 3, fret: 9, label: "E", root: true },
        ], { frets: [5, 10], demo: [[62], [64], [62], [64]] }),
        card("Controlled vibrato", "Hold fret 8 on the B string. Bend slightly sharp and release back to pitch, twice per click. Keep the width even. Vibrato on a fretted note moves above the pitch and returns to it.", 70, [{ string: 4, fret: 8, label: "G" }], { frets: [5, 10], subdivision: 2 }),
        bendQuiz(3, 7, 2, rand),
        bendQuiz(4, 8, 2, rand),
        bendQuiz(4, 10, 1, rand),
        bendQuiz(5, 12, 2, rand),
        bendQuiz(3, 14, 2, rand),
        bendQuiz(4, 13, 1, rand),
      ]),
      lesson("skill-lead-2", "Even hammer-ons and pull-offs", (rand) => [
        card("One pick per string", "Pick only the first note on each string. Hammer on going up and pull off coming down. Pull slightly toward the floor so the second note rings as loudly as the first.", 70, unique(legatoRun).map((n) => ({ ...n, label: noteLabel(midiOf(n)) })), { demo: line(legatoRun), subdivision: 2, targetBpm: 110 }),
        card("Trill for stamina", "On the G string, trill between frets 5 and 7 for four beats with fingers 1 and 3. Then switch to 1 and 2, then 2 and 4. Stop if your hand tightens.", 60, at(3, 5, 7), { frets: [4, 9], subdivision: 4, targetBpm: 90 }),
        quiz("What keeps a pull-off loud?", "Flick slightly sideways", ["Lift straight up", "Press harder first", "Pick both notes"], "A small sideways pluck from the fretting finger puts energy back into the string.", rand),
        quiz("Where should a hammer-on land?", "Just behind the fret", ["On top of the fret wire", "Middle of the fret space", "Near the previous fret"], "Landing just behind the fret wire gives a clean note with the least pressure.", rand),
        quiz("Your pull-offs rush ahead of the beat. What helps most?", "Slow down, use a click", ["Play louder", "Add distortion", "Skip the weak finger"], "Uneven timing is easiest to fix slowly, with each note locked to a subdivision.", rand),
      ]),
      lesson("skill-lead-3", "Link the pentatonic boxes", (rand) => [
        card("Box 1 in A minor", "The home box at fret 5. R marks the three roots. End your phrases on one of them.", 72, labeled(boxA1, A), { demo: line(boxA1), subdivision: 2 }),
        card("Slide into box 2", "Climb box 1, slide from fret 7 to 9 on the G string, and finish in box 2. The slide is what joins the two shapes.", 72, labeled(unique(link), A), { demo: line(link), subdivision: 2, targetBpm: 110 }),
        card("Box 5 sits below", "Box 5 is just behind box 1. Its highest notes are the lowest notes of box 1, so you can drop back into it mid-phrase.", 72, labeled(boxA5, A), { demo: line(boxA5), subdivision: 2 }),
        { kind: "find-fret", prompt: "Find the root A on the B string in box 2.", string: 4, fretMin: 6, fretMax: 13, pitchClasses: [A], explain: "Fret 10 on the B string is the root that anchors box 2." },
        { kind: "find-fret", prompt: "Find the root A on the high E string, where box 5 meets box 1.", string: 5, fretMin: 1, fretMax: 9, pitchClasses: [A], explain: "Fret 5 on the high E string is the top of box 5 and the start of box 1." },
        { kind: "find-all", prompt: "Find every A on the G, B and high E strings, frets 5 to 12.", strings: [3, 4, 5], fretMin: 5, fretMax: 12, pitchClass: A },
        quiz("Which five notes make up A minor pentatonic?", "A C D E G", ["A B C E F#", "A C D E F", "A B D E G"], "Minor pentatonic is root, b3, 4, 5 and b7.", rand),
        quiz("The same box 1 shape at fret 5 also plays which major pentatonic?", "C major", ["A major", "G major", "E major"], "C major pentatonic uses the same five notes. Aim for C as home and the sound brightens.", rand),
        quiz("Where does box 1 of B minor pentatonic start on the low E?", "Fret 7", ["Fret 5", "Fret 9", "Fret 2"], "Box 1 starts on the root, and B is at fret 7 of the low E string.", rand),
      ]),
    ],
  },
  {
    id: "skill-rhythm",
    title: "Rhythm and timing",
    subtitle: "Subdivisions, accents and a steady hand",
    accent: "#ff6b6b",
    lessons: [
      lesson("skill-rhy-1", "Lock in subdivisions", (rand) => [
        card("Switch gears on one note", "Palm-mute the open low E. Play one bar of quarter notes, one of eighths, one of triplets and one of sixteenths. The click stays on the beat throughout.", 60, [{ string: 0, fret: 0, label: "E", root: true }], { frets: [0, 4], targetBpm: 90 }),
        card("Accent the offbeat", "Strum constant eighth notes on E5 and count 1 & 2 & 3 & 4 &. Accent only the & counts, which fall on upstrokes.", 76, labeled(at(0, 0).concat(at(1, 2), at(2, 2)), E), { frets: [0, 4], subdivision: 2, targetBpm: 110 }),
        quiz("How many eighth-note triplets fit in one bar of 4/4?", "12", ["8", "16", "6"], "Three notes per beat across four beats makes 12.", rand),
        quiz("With strict alternate picking in sixteenths, which stroke plays the \"e\"?", "Upstroke", ["Downstroke", "Either", "Hammer-on"], "In 1 e & a, the 1 and the & are downstrokes. The e and the a are upstrokes.", rand),
        quiz("At 120 BPM, how many eighth notes do you play per second?", "4", ["2", "3", "8"], "120 BPM is two beats per second, and each beat holds two eighth notes.", rand),
        quiz("In a 4/4 rock groove, which beats usually get the snare?", "2 and 4", ["1 and 3", "1 and 2", "3 and 4"], "The backbeat on 2 and 4 drives most rock. Accenting it locks you in with the drummer.", rand),
      ]),
      lesson("skill-rhy-2", "Rests and syncopation", (rand) => [
        card("Make silence count", "Play A5 on beat 1 and on the & of 2. Mute everything else with both hands. Clean stops matter as much as clean attacks.", 84, labeled([{ string: 0, fret: 5 }, { string: 1, fret: 7 }, { string: 2, fret: 7 }], A), { subdivision: 2, targetBpm: 120 }),
        card("The 3-3-2 pattern", "Count eight eighth notes and accent 1, 4 and 7: ONE two three FOUR five six SEVEN eight. Keep the strumming hand moving down and up the whole time.", 80, labeled([{ string: 1, fret: 3 }, { string: 2, fret: 5 }, { string: 3, fret: 5 }], 0), { subdivision: 2, targetBpm: 116, demo: [[48], [], [], [48], [], [], [48], []] }),
        quiz("In 3-3-2 eighths, where does the second accent fall?", "The & of 2", ["Beat 2", "Beat 3", "The & of 3"], "Count 1 & 2 &. The fourth eighth note is the & of 2.", rand),
        quiz("In 3-3-2 eighths, where does the third accent fall?", "Beat 4", ["The & of 3", "Beat 3", "The & of 4"], "Three plus three is six eighth notes, so the seventh lands on beat 4.", rand),
        quiz("During a rest in an eighth-note strum, your hand should…", "Keep moving in time", ["Stop and wait", "Rest on the strings", "Switch to downstrokes"], "A hand that keeps swinging like a pendulum comes back in exactly on time.", rand),
      ]),
    ],
  },
  {
    id: "skill-ear",
    title: "Ear training",
    subtitle: "Recognize intervals and chord colors",
    accent: "#2ec4b6",
    lessons: [
      lesson("skill-ear-1", "Four core intervals", (rand) => [
        card("Sing before you guess", "You will hear two notes. Hum the distance between them. A minor 3rd sounds darker than a major 3rd, a 5th sounds hollow like a power chord, and an octave sounds like the same note.", 60, labeled([{ string: 1, fret: 3 }, ...[3, 4, 7, 12].map((s) => intervalTarget({ string: 1, fret: 3 }, s)!)], 0), { demo: [3, 4, 7, 12].flatMap((s) => [[48], [48 + s]]) }),
        ...earRound(bySemis(3, 4, 7, 12), 8, rand),
      ]),
      lesson("skill-ear-2", "Wider intervals", (rand) => earRound(bySemis(2, 5, 7, 9, 10, 12), 10, rand, (i) => i % 2 === 1)),
      lesson("skill-ear-3", "Chord colors", (rand) => shuffle([0, 1, 2, 3, 0, 1, 2, 3], rand).map((i) => chordQualityQuiz(rand, i))),
    ],
  },
  {
    id: "skill-solo",
    title: "Phrasing and improvising",
    subtitle: "Turn scale shapes into solos",
    accent: "#f4a261",
    lessons: [
      lesson("skill-solo-1", "Call and response", (rand) => [
        card("Ask, then answer", "Play this short phrase in A minor and leave a full bar of silence. Then answer it with the same rhythm but end on a different note. Space makes a phrase memorable.", 76, labeled(unique(phrase), A), { demo: line(phrase), subdivision: 2 }),
        card("Add the blue note", "The b5 (Eb) turns minor pentatonic into the blues scale. Pass through it between the 4th and 5th. Landing on it for long sounds sour.", 70, labeled(blues, A), { demo: line([...at(1, 5, 6, 7), ...at(2, 5, 7), ...at(3, 5, 7, 8), ...at(4, 5), ...at(3, 7)]), subdivision: 2 }),
        quiz("Which note does the blues scale add to minor pentatonic?", "b5", ["2", "6", "Major 7"], "The b5, or blue note, sits between the 4th and the 5th.", rand),
        quiz("What is the blue note in E minor?", "Bb", ["A", "B", "Db"], "B is the 5th of E. Lower it one half step to get Bb.", rand),
        quiz("Over an Am chord, which note sounds most at rest?", "A", ["D", "B", "F"], "The root of the chord underneath is the most settled place to land.", rand),
        quiz("The band moves to a C chord. Which note is its 3rd, a strong target?", "E", ["D", "A", "G"], "E is the 3rd of C major. Targeting the 3rd outlines the chord clearly.", rand),
      ]),
      lesson("skill-solo-2", "Solo with limits", (rand) => [
        card("Three notes only", "Improvise for one minute using only C, D and E on the G and B strings. With few notes to choose from, you have to vary rhythm, bends and space.", 80, labeled([...at(3, 5, 7), ...at(4, 5)], A), { frets: [4, 9] }),
        card("Follow the chords", "Loop Am, F and G on a backing track, two bars each. On beat 1 of every chord, land on its root or 3rd. The board shows those target notes around the 5th fret.", 80, [...at(2, 7), ...at(3, 4, 5), ...at(4, 6, 8), ...at(5, 5, 7, 8)].map((n) => ({ ...n, label: noteLabel(midiOf(n), "sharp") }))),
        quiz("Over the F chord, which pair is root and 3rd?", "F and A", ["F and C", "A and C", "F and G"], "F major is F A C. A belongs to both F major and A minor pentatonic.", rand),
        quiz("Over the G chord, which note is the 3rd?", "B", ["D", "C", "A"], "G major is G B D. B is outside A minor pentatonic, so adding it highlights the change.", rand),
        { kind: "find-fret", prompt: "Land on C, the 3rd of Am, on the G string between frets 4 and 10.", string: 3, fretMin: 4, fretMax: 10, pitchClasses: [0], explain: "C is the minor 3rd of A and gives the chord its color." },
        { kind: "find-fret", prompt: "Land on B, the 3rd of G, on the high E string between frets 4 and 10.", string: 5, fretMin: 4, fretMax: 10, pitchClasses: [11], explain: "Fret 7 on the high E string puts the 3rd of G right inside box 1." },
      ]),
    ],
  },
];

export const SKILL_LESSONS: Lesson[] = SKILL_UNITS.flatMap((unit) => unit.lessons);

export function mixedEarSession(rand: Rand): Exercise[] {
  return shuffle([...earRound(INTERVALS, 7, rand, (i) => i % 3 === 2), ...repeat(3, () => chordQualityQuiz(rand))], rand);
}
