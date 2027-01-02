import { sequence, type Exercise, type Highlight, type Lesson, type Sound, type Unit } from "./exercises";
import {
  KEY_NAMES,
  NUMERALS,
  diatonicChords,
  ascendingMidis,
  chordName,
  chordTones,
  degreeOf,
  fretWindow,
  intervalOf,
  intervalSpot,
  pentatonicBox,
  qualityById,
  rootFret,
  scaleById,
  scaleSpots,
  spell,
  triadVoicing,
} from "./harmony";
import { deck, mulberry32, pick, shuffle, withDistractors, type Rand } from "./random";
import { STRING_LABELS, listStrings, midiAt, pitchClass, pitchClassOf, type Spot } from "./theory";

const KEYS = ["C", "D", "E", "F", "G", "A", "Bb"];
const COMMON_INTERVALS = [2, 3, 4, 5, 7, 9, 10, 12];
const ORDINAL: Record<number, string> = { 2: "2nd", 3: "3rd", 4: "3rd", 5: "4th", 6: "5th", 7: "5th", 10: "7th", 11: "7th" };

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function labelled(spots: Spot[], rootPc: number): Highlight[] {
  return spots.map((spot) => {
    const label = degreeOf(rootPc, midiAt(spot.string, spot.fret));
    return { ...spot, label, root: label === "R" };
  });
}

function chordSound(midis: number[]): Sound[] {
  return [...sequence(midis, 0.35), { midis, at: midis.length * 0.35 + 0.2 }];
}

function intervalSound(low: number, semitones: number): Sound[] {
  return [
    { midis: [low], at: 0 },
    { midis: [low + semitones], at: 0.7 },
  ];
}

function rootSpot(rand: Rand, key: string, strings = [0, 1]): Spot {
  const string = pick(strings, rand);
  return { string, fret: rootFret(string, pitchClassOf(key), 1) };
}

// ---------- question builders ----------

export function nameIntervalQ(rand: Rand, key: string, semitones: number): Exercise {
  const root = rootSpot(rand, key, [0, 1, 2]);
  const target = intervalSpot(root, semitones);
  const interval = intervalOf(semitones);
  return {
    kind: "quiz",
    prompt: `The gold note is the root, ${key}. What interval is the blue note above it?`,
    marks: [{ ...root, label: "R", root: true }, target],
    frets: fretWindow([root, target]),
    answer: interval.name,
    choices: withDistractors(interval.name, COMMON_INTERVALS.map((s) => intervalOf(s).name), rand),
    explain: `${key} up to ${spell(key, semitones)} is ${semitones} half steps, a ${interval.name.toLowerCase()}. ${interval.feel}`,
  };
}

export function findIntervalQ(rand: Rand, key: string, semitones: number): Exercise {
  const root = rootSpot(rand, key);
  const target = intervalSpot(root, semitones);
  const string = target.string === root.string ? root.string + 1 : target.string;
  const fret = midiAt(root.string, root.fret) + semitones - midiAt(string, 0);
  const spot = fret >= 1 ? { string, fret } : { string: root.string, fret: root.fret + semitones };
  const [fretMin, fretMax] = fretWindow([root, spot], 2);
  const interval = intervalOf(semitones);
  return {
    kind: "find-fret",
    prompt: `From the root ${key}, find the ${interval.name.toLowerCase()} on the ${STRING_LABELS[spot.string]} string.`,
    string: spot.string,
    fretMin,
    fretMax,
    pitchClasses: [pitchClass(pitchClassOf(key) + semitones)],
    hints: [{ ...root, label: "R", root: true }],
    noStats: true,
    explain: `A ${interval.name.toLowerCase()} above ${key} is ${spell(key, semitones)}, ${semitones} half steps up.`,
  };
}

export function spellIntervalQ(rand: Rand, key: string, semitones: number): Exercise {
  const interval = intervalOf(semitones);
  const answer = spell(key, semitones);
  const pool = [semitones - 1, semitones + 1, semitones - 2, semitones + 2]
    .filter((s) => s > 0 && s < 12)
    .map((s) => spell(key, s));
  return {
    kind: "quiz",
    prompt: `What note is a ${interval.name.toLowerCase()} above ${key}?`,
    answer,
    choices: withDistractors(answer, pool, rand),
    explain: `Count ${semitones} half steps up from ${key} to reach ${answer}.`,
  };
}

export function hearIntervalQ(rand: Rand, semitones: number, pool: number[]): Exercise {
  const low = 48 + Math.floor(rand() * 12);
  const interval = intervalOf(semitones);
  return {
    kind: "quiz",
    prompt: "Listen to the two notes. What interval is this?",
    sound: intervalSound(low, semitones),
    answer: interval.name,
    choices: withDistractors(interval.name, pool.map((s) => intervalOf(s).name), rand),
    explain: `That was a ${interval.name.toLowerCase()} (${semitones} half steps). ${interval.feel}`,
  };
}

export function hearChordQ(rand: Rand, qualityId: string, pool: string[]): Exercise {
  const root = 48 + Math.floor(rand() * 10);
  const quality = qualityById(qualityId);
  const midis = quality.steps.map((s) => root + s);
  return {
    kind: "quiz",
    prompt: "Listen to the chord. What quality is it?",
    sound: chordSound(midis),
    answer: quality.name,
    choices: withDistractors(quality.name, pool.map((id) => qualityById(id).name), rand),
    explain: `That was a ${quality.name.toLowerCase()} chord: ${quality.steps.map((s) => degreeOf(0, s)).join(" ")}.`,
  };
}

export function chordToneQ(rand: Rand, key: string, qualityId: string): Exercise {
  const steps = qualityById(qualityId).steps.slice(1);
  const step = pick(steps, rand);
  const answer = spell(key, step);
  const name = chordName(key, qualityId);
  const pool = [step - 1, step + 1, step + 2, step - 2].filter((s) => s > 0 && s < 12).map((s) => spell(key, s));
  return {
    kind: "quiz",
    prompt: `What is the ${ORDINAL[step]} of ${name}?`,
    answer,
    choices: withDistractors(answer, pool, rand),
    explain: `${name} is spelled ${chordTones(key, qualityId).join(" ")}.`,
  };
}

export function findChordToneQ(rand: Rand, key: string, qualityId: string): Exercise {
  const pc = pitchClassOf(key);
  const step = pick(qualityById(qualityId).steps.slice(1), rand);
  const string = pick([3, 4, 5], rand);
  const fret = rootFret(string, pitchClass(pc + step), 2);
  const [fretMin, fretMax] = [Math.max(0, fret - 3 - Math.floor(rand() * 2)), Math.min(15, fret + 3)];
  const name = chordName(key, qualityId);
  return {
    kind: "find-fret",
    prompt: `Over ${name}, find the ${ORDINAL[step]} on the ${STRING_LABELS[string]} string.`,
    string,
    fretMin,
    fretMax,
    pitchClasses: [pitchClass(pc + step)],
    noStats: true,
    explain: `The ${ORDINAL[step]} of ${name} is ${spell(key, step)} (${chordTones(key, qualityId).join(" ")}).`,
  };
}

export function numberQ(rand: Rand, key: string, degree: number, reverse = false): Exercise {
  const chords = diatonicChords(key);
  const explain = `In ${key} major: ${chords.map((c, i) => `${NUMERALS[i]} ${c}`).join(", ")}.`;
  return reverse
    ? { kind: "quiz", prompt: `In ${key} major, which number is ${chords[degree]}?`, answer: NUMERALS[degree], choices: withDistractors(NUMERALS[degree], NUMERALS, rand), explain }
    : { kind: "quiz", prompt: `What is the ${NUMERALS[degree]} chord in ${key} major?`, answer: chords[degree], choices: withDistractors(chords[degree], chords, rand), explain };
}

const INVERSIONS = ["Root position", "1st inversion", "2nd inversion"];

export function triadQ(rand: Rand, key: string, qualityId: string, ask: "name" | "inversion"): Exercise {
  const pc = pitchClassOf(key);
  const inversion = Math.floor(rand() * 3);
  const spots = triadVoicing(pc, qualityId, pick([2, 3], rand), inversion);
  const name = chordName(key, qualityId);
  const tones = chordTones(key, qualityId);
  const explain = `${name} (${tones.join(" ")}), ${INVERSIONS[inversion].toLowerCase()}, with ${tones[inversion]} in the bass.`;
  if (ask === "inversion") {
    return {
      kind: "quiz",
      prompt: `This is ${name}. Which inversion is it?`,
      marks: spots,
      frets: fretWindow(spots),
      answer: INVERSIONS[inversion],
      choices: INVERSIONS,
      explain,
    };
  }
  const other = qualityId === "major" ? "minor" : "major";
  const pool = [chordName(key, other), ...[-2, 2, 5, 7].map((s) => chordName(KEY_NAMES[pitchClass(pc + s)], qualityId))];
  return {
    kind: "quiz",
    prompt: "Name this triad.",
    marks: spots,
    frets: fretWindow(spots),
    answer: name,
    choices: withDistractors(name, pool, rand),
    explain,
  };
}

function findRootsQ(key: string, spots: Spot[], strings: number[], what: string): Exercise {
  const [fretMin, fretMax] = fretWindow(spots, 0);
  return {
    kind: "find-all",
    prompt: `In ${what}, tap every ${key} root on ${listStrings(strings)}.`,
    strings,
    fretMin,
    fretMax,
    pitchClass: pitchClassOf(key),
    noStats: true,
    explain: "Knowing where the roots sit lets you move the shape to any key.",
  };
}

function card(prompt: string, detail: string, bpm: number, spots: Spot[], rootPc: number, sound?: Sound[]): Exercise {
  return {
    kind: "practice",
    prompt,
    detail,
    bpm,
    marks: labelled(spots, rootPc),
    frets: fretWindow(spots),
    sound: sound ?? sequence(ascendingMidis(spots), 0.28),
  };
}

function quiz(prompt: string, answer: string, wrong: string[], explain: string, seed: number): Exercise {
  return { kind: "quiz", prompt, answer, choices: withDistractors(answer, wrong, mulberry32(seed)), explain };
}

function lesson(id: string, title: string, exercises: Exercise[]): Lesson {
  return { id, title, exercises };
}

// ---------- lessons ----------

function intervalLesson(id: string, title: string, set: number[], seed: number, intro: Exercise): Lesson {
  const rand = mulberry32(seed);
  const nextKey = deck(KEYS, rand);
  const next = deck(set, rand);
  const builders = [nameIntervalQ, findIntervalQ, spellIntervalQ];
  return lesson(id, title, [intro, ...range(9).map((i) => builders[i % 3](rand, nextKey(), next()))]);
}

function triadLesson(id: string, title: string, lowString: number, seed: number): Lesson {
  const rand = mulberry32(seed);
  const nextKey = deck(KEYS, rand);
  const set = listStrings([lowString, lowString + 1, lowString + 2]);
  const cards = [0, 1, 2].map((inv) => {
    const spots = triadVoicing(7, "major", lowString, inv);
    return card(
      `G major, ${INVERSIONS[inv].toLowerCase()}`,
      inv === 0
        ? `Three-note chords on ${set} cut through a mix and leave room for the bass. Here the root is lowest.`
        : `The same three notes with the ${inv === 1 ? "3rd" : "5th"} lowest. Play all three shapes up the neck and say the degrees out loud.`,
      60,
      spots,
      7,
      chordSound(ascendingMidis(spots)),
    );
  });
  const qs = range(7).map((i) => triadQ(rand, nextKey(), i % 2 ? "minor" : "major", i % 3 === 2 ? "inversion" : "name"));
  return lesson(id, title, [...cards, ...qs]);
}

function chordToneLesson(id: string, title: string, qualities: string[], seed: number, intro: Exercise): Lesson {
  const rand = mulberry32(seed);
  const nextKey = deck(KEYS, rand);
  const next = deck(qualities, rand);
  return lesson(id, title, [intro, ...range(9).map((i) => (i % 2 ? findChordToneQ : chordToneQ)(rand, nextKey(), next()))]);
}

function boxLesson(id: string, title: string, box: number, detail: string, seed: number): Lesson {
  const rand = mulberry32(seed);
  const spots = pentatonicBox(9, box);
  const [fretMin, fretMax] = fretWindow(spots, 0);
  const withRoot = [0, 1, 2, 3, 4, 5].filter((s) =>
    spots.some((spot) => spot.string === s && pitchClass(midiAt(s, spot.fret)) === 9),
  );
  const others = shuffle(spots.filter((spot) => pitchClass(midiAt(spot.string, spot.fret)) !== 9), rand).slice(0, 4);
  const degreeQs: Exercise[] = others.map((spot) => {
    const degree = degreeOf(9, midiAt(spot.string, spot.fret));
    return {
      kind: "quiz",
      prompt: `Box ${box} in A minor. Which scale degree is the blue note?`,
      marks: [...labelled(spots.filter((s) => pitchClass(midiAt(s.string, s.fret)) === 9), 9), spot],
      frets: fretWindow(spots),
      answer: degree,
      choices: ["b3", "4", "5", "b7"],
      explain: `${spell("A", pitchClass(midiAt(spot.string, spot.fret) - 9))} is the ${degree} of A minor pentatonic.`,
    };
  });
  return lesson(id, title, [
    card(`A minor pentatonic, box ${box}`, detail, 72, spots, 9),
    findRootsQ("A", spots, withRoot, `box ${box} (frets ${fretMin} to ${fretMax})`),
    ...degreeQs,
    quiz(
      `Which major key uses the same notes as A minor pentatonic?`,
      "C major",
      ["A major", "E major", "G major"],
      "C major pentatonic and A minor pentatonic share C D E G A. The relative major is three frets above the minor root.",
      seed,
    ),
    quiz(
      "To move this box to C minor, where does it go?",
      "3 frets up",
      ["3 frets down", "2 frets up", "5 frets up"],
      "C is three half steps above A, so every note moves up three frets.",
      seed + 1,
    ),
  ]);
}

function modeLesson(id: string, title: string, scaleId: string, key: string, color: number, detail: string, compare: string, seed: number): Lesson {
  const rand = mulberry32(seed);
  const pc = pitchClassOf(key);
  const scale = scaleById(scaleId);
  const start = rootFret(0, pc, 3);
  const spots = scaleSpots(pc, scale.steps, start - 1, start + 3);
  const colorName = spell(key, color);
  const degree = degreeOf(0, color);
  const colorSpots = spots.filter((spot) => pitchClass(midiAt(spot.string, spot.fret) - pc) === color);
  const findQs: Exercise[] = shuffle(colorSpots, rand).slice(0, 3).map((spot) => ({
    kind: "find-fret",
    prompt: `In ${key} ${scale.name}, find the ${degree} on the ${STRING_LABELS[spot.string]} string.`,
    string: spot.string,
    fretMin: start - 1,
    fretMax: start + 3,
    pitchClasses: [pitchClass(pc + color)],
    hints: labelled(spots.filter((s) => pitchClass(midiAt(s.string, s.fret)) === pc), pc),
    noStats: true,
    explain: `${colorName} is the ${degree} of ${key} ${scale.name}. ${scale.tip}`,
  }));
  const root = 48 + pc;
  const others = deck(KEYS.filter((k) => k !== key), rand);
  const spellQs = range(3).map(() => {
    const k = others();
    const answer = spell(k, color);
    return {
      kind: "quiz" as const,
      prompt: `Which note is the ${degree} in ${k} ${scale.name}?`,
      answer,
      choices: withDistractors(answer, [color - 1, color + 1, color - 2].filter((s) => s < 12).map((s) => spell(k, s)), rand),
      explain: `${k} ${scale.name}: ${scale.steps.map((s) => spell(k, s)).join(" ")}.`,
    };
  });
  return lesson(id, title, [
    card(`${key} ${scale.name}`, detail, 70, spots, pc, [{ midis: [root - 12, root - 5], at: 0 }, ...sequence([...scale.steps, 12].map((s) => root + s), 0.32, 0.6)]),
    quiz(`What sets ${scale.name} apart?`, compare.split("|")[0], compare.split("|").slice(1), scale.tip, seed),
    ...findQs,
    ...spellQs,
  ]);
}

function earLesson(id: string, title: string, seed: number, build: (rand: Rand) => Exercise[]): Lesson {
  return lesson(id, title, build(mulberry32(seed)));
}

function intervalEar(pool: number[], count: number) {
  return (rand: Rand) => {
    const next = deck(pool, rand);
    return range(count).map(() => hearIntervalQ(rand, next(), pool));
  };
}

function chordEar(pool: string[], count: number) {
  return (rand: Rand) => {
    const next = deck(pool, rand);
    return range(count).map(() => hearChordQ(rand, next(), pool));
  };
}

const A = 9;
const G = 7;
const at = (pairs: [number, number][]): Spot[] => pairs.map(([string, fret]) => ({ string, fret }));

export const INTERMEDIATE_UNITS: Unit[] = [
  {
    id: "adv-intervals",
    title: "Intervals on the neck",
    subtitle: "See shapes as distances from the root",
    accent: "#58cc02",
    lessons: [
      intervalLesson("adv-int-1", "3rds, 4ths and 5ths", [3, 4, 5, 7], 101,
        card("Intervals around A", "Each label is a scale degree counted from A. Learn where these four sit: the 3rds and 5th build every major and minor chord.", 60,
          [{ string: 0, fret: 5 }, ...[3, 4, 5, 7].map((s) => intervalSpot({ string: 0, fret: 5 }, s))], A)),
      intervalLesson("adv-int-2", "2nds, 6ths and 7ths", [2, 9, 10, 11], 102,
        card("Color intervals around A", "The 2, 6, b7 and 7 add color to chords and solos. Play each against the root and listen to its character.", 60,
          [{ string: 0, fret: 5 }, ...[2, 9, 10, 11].map((s) => intervalSpot({ string: 0, fret: 5 }, s))], A)),
    ],
  },
  {
    id: "adv-keys",
    title: "Chords in a key",
    subtitle: "Use numbers to learn and move progressions",
    accent: "#ff86c8",
    lessons: [
      lesson("adv-key-1", "The number system", [
        {
          kind: "practice",
          prompt: "Six chords in G major",
          detail: "Build a chord on each note of the major scale. I, IV and V are major. ii, iii and vi are minor. In G that is G, Am, Bm, C, D and Em. Play each as a barre chord from these roots.",
          bpm: 72,
          marks: at([[0, 3], [0, 5], [0, 7], [1, 3], [1, 5], [1, 7]]).map((s, i) => ({ ...s, label: NUMERALS[i], root: i === 0 })),
          frets: [2, 8],
          sound: sequence([43, 45, 47, 48, 50, 52], 0.4),
        },
        ...([["G", 4], ["G", 5], ["C", 3], ["C", 1], ["D", 5], ["A", 4], ["E", 1], ["F", 3]] as const).map(([k, d], i) => numberQ(mulberry32(170 + i), k, d)),
      ]),
      lesson("adv-key-2", "Move a progression", [
        {
          kind: "practice",
          prompt: "I, V, vi, IV in any key",
          detail: "Learn progressions as numbers. In G, I–V–vi–IV is G, D, Em, C. In A it is A, E, F#m, D. Play both, one bar per chord, then work out the same numbers in D.",
          bpm: 80,
          marks: [
            { string: 0, fret: 3, label: "I", root: true },
            { string: 1, fret: 5, label: "V" },
            { string: 1, fret: 7, label: "vi" },
            { string: 1, fret: 3, label: "IV" },
          ],
          frets: [2, 8],
          sound: [[43, 47, 50], [50, 54, 57], [52, 55, 59], [48, 52, 55]].map((midis, i) => ({ midis, at: i * 0.9 })),
        },
        ...([["G", 5], ["C", 4], ["D", 3], ["A", 1]] as const).map(([k, d], i) => numberQ(mulberry32(180 + i), k, d, true)),
        quiz("G, C, D is I–IV–V in G. What is it in A?", "A, D, E", ["A, D, F#m", "A, E, D", "A, C, E"], "Count up the A major scale: D is 4 and E is 5.", 185),
        quiz("Em, C, G, D is vi–IV–I–V in G. What is it in C?", "Am, F, C, G", ["Am, F, G, C", "Dm, F, C, G", "Em, F, C, G"], "In C major, vi is Am, IV is F, I is C and V is G.", 186),
        quiz("Which chord is the relative minor of D major?", "Bm", ["Em", "F#m", "Dm"], "The relative minor starts on the 6th note of the major scale, three frets below the major root.", 187),
        quiz("A song in E minor uses the same notes as which major key?", "G major", ["E major", "C major", "D major"], "E is the 6th note of G major, so the two keys share their notes.", 188),
      ]),
    ],
  },
  {
    id: "adv-triads",
    title: "Triads and inversions",
    subtitle: "Small chords anywhere on the neck",
    accent: "#1cb0f6",
    lessons: [triadLesson("adv-tri-1", "Triads on the top strings", 3, 111), triadLesson("adv-tri-2", "Triads on the middle strings", 2, 112)],
  },
  {
    id: "adv-tones",
    title: "Targeting chord tones",
    subtitle: "Make solos follow the changes",
    accent: "#ce82ff",
    lessons: [
      chordToneLesson("adv-tone-1", "Major and minor targets", ["major", "minor"], 121,
        card("Land on the 3rd", "This is an A minor arpeggio in fifth position. Improvise in A minor pentatonic and end every phrase on C, the b3.", 70,
          scaleSpots(A, [0, 3, 7], 4, 8), A)),
      chordToneLesson("adv-tone-2", "Seventh chord targets", ["dom7", "maj7", "min7"], 122,
        card("Guide tones in A7", "The 3rd (C#) and b7 (G) define A7. When chords change, move to the nearest 3rd or 7th of the next chord.", 70,
          scaleSpots(A, [0, 4, 7, 10], 4, 8), A)),
    ],
  },
  {
    id: "adv-pent",
    title: "Beyond box 1",
    subtitle: "Pentatonic boxes 3, 4 and 5",
    accent: "#ff9600",
    lessons: [
      boxLesson("adv-pent-3", "Box 3", 3, "Box 3 starts on the 4th degree. Stretch for the b3 on the B string, and notice the roots on the A and G strings.", 131),
      boxLesson("adv-pent-4", "Box 4", 4, "Box 4 starts on the 5th. The same shape is box 1 of C major pentatonic, so it is a good place to blend major and minor sounds.", 132),
      boxLesson("adv-pent-5", "Box 5", 5, "Box 5 starts on the b7 and leads straight back into box 1. Slide from its top notes into box 1.", 133),
    ],
  },
  {
    id: "adv-modes",
    title: "Modes for rock",
    subtitle: "Dorian and Mixolydian in practice",
    accent: "#ff4b4b",
    lessons: [
      modeLesson("adv-mode-1", "Dorian", "dorian", "A", 9,
        "Minor pentatonic plus the 2 and the major 6. Vamp between Am and D, then bring out F#, the 6, over the D chord.",
        "Minor with a major 6th|Major with a flat 7th|Minor with a flat 2nd|Major with a sharp 4th", 141),
      modeLesson("adv-mode-2", "Mixolydian", "mixolydian", "G", 10,
        "A major scale with a b7. Vamp between G and F, and aim for F, the b7, as the F chord arrives.",
        "Major with a flat 7th|Minor with a major 6th|Major with a sharp 4th|Minor with a flat 5th", 142),
    ],
  },
  {
    id: "adv-ear",
    title: "Ear training",
    subtitle: "Hear intervals and chord qualities",
    accent: "#2ec4b6",
    lessons: [
      earLesson("adv-ear-1", "Hear the core intervals", 151, intervalEar([3, 4, 7, 12], 10)),
      earLesson("adv-ear-2", "Hear wider intervals", 152, intervalEar([2, 5, 9, 10, 11], 10)),
      earLesson("adv-ear-3", "Hear chord qualities", 153, chordEar(["major", "minor", "sus4", "dom7"], 10)),
    ],
  },
  {
    id: "adv-lead",
    title: "Lead technique",
    subtitle: "Bends, vibrato, legato and rhythm",
    accent: "#f4a261",
    lessons: [
      lesson("adv-lead-1", "Bends in tune", [
        card("Whole-step bend to E", "Play fret 9 on the G string to hear the target E. Then bend fret 7 up until it matches. Use three fingers and turn from the wrist.", 60, at([[3, 7], [3, 9]]), A, intervalSound(62, 2)),
        card("Half-step bend to C", "Play fret 13 on the B string, then bend fret 12 up a half step to match it. Hold the bent note for two full beats.", 60, at([[4, 12], [4, 13]]), A, intervalSound(71, 1)),
        card("Unison bend", "Hold fret 5 on the high E and bend fret 8 on the B string up to the same A. Stop pushing when the wobble between the notes disappears.", 60, at([[4, 8], [5, 5]]), A, intervalSound(67, 2)),
        quiz("You bend fret 8 of the B string up a whole step. Which note should it reach?", "A", ["G#", "Bb", "G"], "Fret 8 is G. A whole step is two frets, so the target is A.", 161),
        quiz("What is the most reliable way to check a bend?", "Play the target fret first", ["Bend as far as you can", "Pick harder", "Watch your fingers"], "Hearing the target pitch first gives your ear something to match.", 162),
      ]),
      lesson("adv-lead-2", "Vibrato and legato", [
        card("Vibrato in time", "Hold fret 7 on the G string. Push and release once per click, then twice per click. Return to the original pitch on every cycle.", 60, at([[3, 7]]), A),
        card("Legato triplets", "Pick only the first note on each string. Hammer on going up and pull off coming down, three notes per click. Keep every note equally loud.", 60, at([[2, 4], [2, 5], [2, 7], [3, 4], [3, 5], [3, 7], [4, 5], [4, 7], [4, 8]]), G, sequence([54, 55, 57, 59, 60, 62, 64, 66, 67], 0.25)),
        quiz("On guitar, vibrato on a fretted note moves the pitch…", "Up and back to pitch", ["Down and back to pitch", "Only downward", "A full octave"], "Pushing the string sideways raises the pitch, and releasing it returns to the fretted note.", 163),
        quiz("Your pull-offs sound weak. What usually helps?", "Flick slightly sideways", ["Lift straight off", "Press harder with the thumb", "Use a thicker pick"], "A small sideways pluck from the fretting finger keeps the string ringing.", 164),
      ]),
      lesson("adv-lead-3", "Rhythm and muting", [
        card("Sixteenth-note strumming", "Keep your hand moving down-up in sixteenths. Accent beats 2 and 4, and let some strokes miss the strings without stopping the motion.", 70, at([[0, 5], [1, 7], [2, 7], [3, 5], [4, 5], [5, 5]]), A, chordSound([45, 52, 57, 60, 64, 69])),
        card("String skipping", "Alternate between the low E and D strings, then A and G. Mute the string in between with the underside of your fretting fingers.", 70, at([[0, 5], [2, 7], [1, 5], [3, 5]]), A, sequence([45, 57, 50, 60], 0.4)),
        quiz("In steady sixteenth-note strumming, the 'and' of each beat is…", "A downstroke", ["An upstroke", "Always silent", "Either one"], "Counting 1 e & a, the 1 and the & fall on downstrokes.", 165),
        quiz("What keeps skipped strings quiet?", "Muting with both hands", ["Picking harder", "Raising the gain", "Playing near the bridge"], "The picking palm covers lower strings and the fretting fingers damp the rest.", 166),
      ]),
    ],
  },
  {
    id: "adv-solo",
    title: "Phrasing and improvising",
    subtitle: "Turn scale shapes into solos",
    accent: "#ffd23f",
    lessons: [
      lesson("adv-solo-1", "Call and response", [
        card("Ask, then answer", "Play a short phrase in A minor and leave a full bar of silence. Then answer it with the same rhythm but end on a different note. Space makes a phrase memorable.", 76,
          at([[3, 5], [3, 7], [4, 5], [4, 8]]), A, sequence([60, 62, 64, 67, 64], 0.4)),
        card("Add the blue note", "The b5 (Eb) turns minor pentatonic into the blues scale. Pass through it between the 4th and 5th. Holding it for long sounds sour.", 70,
          at([[1, 5], [1, 6], [1, 7], [2, 5], [2, 7], [3, 5], [3, 7], [3, 8], [4, 5]]), A, sequence([50, 51, 52, 55, 57, 60, 62, 63, 64], 0.3)),
        quiz("Which note does the blues scale add to minor pentatonic?", "b5", ["2", "6", "7"], "The b5, or blue note, sits between the 4th and the 5th.", 191),
        quiz("What is the blue note in E minor?", "Bb", ["A", "B", "Db"], "B is the 5th of E. Lower it one half step to get Bb.", 192),
        quiz("Over an Am chord, which note sounds most at rest?", "A", ["D", "B", "F"], "The root of the chord underneath is the most settled place to land.", 193),
        quiz("The band moves to a C chord. Which note is its 3rd, a strong target?", "E", ["D", "A", "G"], "E is the 3rd of C major. Targeting the 3rd outlines the chord clearly.", 194),
      ]),
      lesson("adv-solo-2", "Solo with limits", [
        card("Three notes only", "Improvise for one minute using only C, D and E on the G and B strings. With few notes to choose from, you have to vary rhythm, bends and space.", 80, at([[3, 5], [3, 7], [4, 5]]), A),
        {
          kind: "practice",
          prompt: "Follow the chords",
          detail: "Loop Am, F and G on a backing track, two bars each. On beat 1 of every chord, land on its root or 3rd. The board shows those target notes around the 5th fret.",
          bpm: 80,
          marks: at([[2, 7], [3, 4], [3, 5], [4, 6], [4, 8], [5, 5], [5, 7], [5, 8]]).map((s) => ({ ...s, label: KEY_NAMES[pitchClass(midiAt(s.string, s.fret))] })),
          frets: [3, 9],
          sound: [[45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62]].map((midis, i) => ({ midis, at: i * 1.2 })),
        },
        quiz("Over the F chord, which pair is root and 3rd?", "F and A", ["F and C", "A and C", "F and G"], "F major is F A C. A belongs to both F major and A minor pentatonic.", 195),
        quiz("Over the G chord, which note is the 3rd?", "B", ["D", "C", "A"], "G major is G B D. B is outside A minor pentatonic, so adding it highlights the change.", 196),
        { kind: "find-fret", prompt: "Land on C, the 3rd of Am, on the G string.", string: 3, fretMin: 3, fretMax: 10, pitchClasses: [0], noStats: true, explain: "C is the minor 3rd of A and gives the chord its color." },
        { kind: "find-fret", prompt: "Land on B, the 3rd of G, on the high E string.", string: 5, fretMin: 3, fretMax: 10, pitchClasses: [11], noStats: true, explain: "Fret 7 on the high E string puts the 3rd of G right inside box 1." },
      ]),
    ],
  },
];

// ---------- free practice ----------

export type DrillId = "intervals" | "numbers" | "chord-tones" | "triads" | "ear-intervals" | "ear-chords";

export const DRILLS: { id: DrillId; title: string; detail: string; ear?: boolean }[] = [
  { id: "intervals", title: "Intervals", detail: "Name, find and spell intervals from any root." },
  { id: "numbers", title: "Number system", detail: "Name the chords in any major key by number." },
  { id: "chord-tones", title: "Chord tones", detail: "Find the 3rd, 5th and 7th of any chord." },
  { id: "triads", title: "Triads", detail: "Read triads and inversions on the top strings." },
  { id: "ear-intervals", title: "Intervals by ear", detail: "Identify the distance between two notes.", ear: true },
  { id: "ear-chords", title: "Chords by ear", detail: "Tell major, minor, sus and 7th chords apart.", ear: true },
];

export function buildDrill(id: DrillId, seed: number, count = 10): Lesson {
  const rand = mulberry32(seed);
  const key = deck(KEYS, rand);
  const interval = deck(COMMON_INTERVALS, rand);
  const quality = deck(["major", "minor", "dom7", "maj7", "min7"], rand);
  let exercises: Exercise[];
  if (id === "intervals") {
    const builders = [nameIntervalQ, findIntervalQ, spellIntervalQ];
    exercises = range(count).map((i) => builders[i % 3](rand, key(), interval()));
  } else if (id === "numbers") {
    const degree = deck([1, 2, 3, 4, 5], rand);
    exercises = range(count).map((i) => numberQ(rand, key(), degree(), i % 2 === 1));
  } else if (id === "chord-tones") {
    exercises = range(count).map((i) => (i % 2 ? findChordToneQ : chordToneQ)(rand, key(), quality()));
  } else if (id === "triads") {
    exercises = range(count).map((i) => triadQ(rand, key(), i % 2 ? "minor" : "major", i % 3 === 2 ? "inversion" : "name"));
  } else if (id === "ear-intervals") {
    exercises = intervalEar(COMMON_INTERVALS, count)(rand);
  } else {
    exercises = chordEar(["major", "minor", "sus4", "dom7", "maj7", "min7"], count)(rand);
  }
  return { id: `drill-${id}`, title: DRILLS.find((d) => d.id === id)?.title ?? "Drill", exercises, mode: "drill" };
}
