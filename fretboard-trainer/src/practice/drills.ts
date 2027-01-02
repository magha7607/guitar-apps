import { OPEN_MIDI } from "../music/theory";
import { tuningById, type TuningId } from "../music/tunings";

/**
 * Original exercises written for this app. They borrow general techniques and feels
 * from two rock styles and do not transcribe any song.
 */

export type DrillStyle = "hard-rock" | "alt-rock";
export type Technique = "bend" | "bend-release" | "half-bend" | "hammer" | "pull" | "slide" | "vibrato" | "mute";

export type DrillEvent = {
  /** Start, in beats from the top. */
  at: number;
  /** Length in beats. */
  len: number;
  /** [string, fret] pairs. String 0 is the lowest. */
  notes: [number, number][];
  tech?: Technique;
};

export type Drill = {
  id: string;
  title: string;
  style: DrillStyle;
  skill: string;
  key: string;
  tuning: TuningId;
  bars: number;
  startBpm: number;
  goalBpm: number;
  /** Let notes ring into each other. */
  ring?: boolean;
  summary: string;
  tips: string[];
  events: DrillEvent[];
};

export const STYLES: { id: DrillStyle; label: string; blurb: string }[] = [
  { id: "hard-rock", label: "Guns N' Roses style", blurb: "Late-80s hard rock, tuned a half step down: wide bends, bluesy pentatonic runs, and ringing arpeggios." },
  { id: "alt-rock", label: "Pearl Jam style", blurb: "Early-90s Seattle rock: drop D grooves, decorated chords, octave melodies, and loose, fiery lead lines." },
];

const TECH: Record<string, Technique> = { b: "bend", br: "bend-release", c: "half-bend", h: "hammer", p: "pull", s: "slide", v: "vibrato", m: "mute" };

/**
 * Compact notation. Each token is `string:fret[tech][*beats]`, with string 6 as the low string.
 * Join notes with `+` for a chord, use `r` for a rest, and `|` between bars.
 */
export function parseLine(line: string, step = 0.5): DrillEvent[] {
  const events: DrillEvent[] = [];
  let at = 0;
  for (const token of line.split(/\s+/)) {
    if (!token || token === "|") continue;
    const [body, length] = token.split("*");
    const len = length ? Number(length) : step;
    if (!(len > 0)) throw new Error(`Bad length in "${token}"`);
    if (body !== "r") {
      const match = body.match(/^(.*?\d)([a-z]*)$/);
      if (!match) throw new Error(`Bad token "${token}"`);
      const tech = match[2] ? TECH[match[2]] : undefined;
      if (match[2] && !tech) throw new Error(`Bad technique in "${token}"`);
      const notes = match[1].split("+").map((pair): [number, number] => {
        const [string, fret] = pair.split(":").map(Number);
        if (!(string >= 1 && string <= 6) || !Number.isInteger(fret) || fret < 0 || fret > 15) throw new Error(`Bad note in "${token}"`);
        return [6 - string, fret];
      });
      events.push(tech ? { at, len, notes, tech } : { at, len, notes });
    }
    at += len;
  }
  return events;
}

const rep = (text: string, times: number) => Array(times).fill(text).join(" ");
const power6 = (f: number) => `6:${f}+5:${f + 2}+4:${f + 2}`;
const power5 = (f: number) => `5:${f}+4:${f + 2}+3:${f + 2}`;
const drop = (f: number) => `6:${f}+5:${f}+4:${f}`;

export const DRILLS: Drill[] = [
  {
    id: "hr-arpeggio",
    title: "Ringing string-skip arpeggio",
    style: "hard-rock",
    skill: "String skipping",
    key: "A minor shape",
    tuning: "half-step",
    bars: 2,
    startBpm: 70,
    goalBpm: 120,
    ring: true,
    summary: "Hold one small chord shape and pick across it, jumping over a string on the way up. The same picking hand motion carries over both chords.",
    tips: ["Fret the whole shape before the first note and keep every finger down.", "Use small pick strokes. The jump from the D string to the B string is where timing slips.", "Roll the barre slightly so neighbouring notes ring instead of choking."],
    events: parseLine("4:7 2:5 3:5 1:5 2:5 1:8 2:5 3:5 | 4:10 2:8 3:9 1:8 2:8 3:9 1:8 2:8"),
  },
  {
    id: "hr-bends",
    title: "Singing whole-step bends",
    style: "hard-rock",
    skill: "Bending in tune",
    key: "E minor shape",
    tuning: "half-step",
    bars: 4,
    startBpm: 60,
    goalBpm: 92,
    summary: "Long, vocal bends that reach the target pitch and stay there. The first two bends land on the fretted note that follows, so you can check your pitch.",
    tips: ["Push with the ring finger and back it up with the middle and index fingers.", "Turn the wrist like a doorknob. The fingers alone will drift flat.", "Before you start, play the target note two frets higher so your ear knows where to stop."],
    events: parseLine("3:14b*1.5 2:12 2:15*1 1:12*1 | 2:15b*2 1:12*1 2:15*1 | 3:14br*1.5 3:12 4:14*1 3:12*1 | 2:15br*1 2:12 3:14 4:14v*2"),
  },
  {
    id: "hr-chug",
    title: "Palm-muted pedal riff",
    style: "hard-rock",
    skill: "Palm muting",
    key: "E shape",
    tuning: "half-step",
    bars: 2,
    startBpm: 80,
    goalBpm: 132,
    summary: "Muted eighth notes on the open low string, broken up by power chords that ring out. The contrast between tight and loud is the whole point.",
    tips: ["Rest the edge of your picking hand right where the strings leave the bridge.", "Pick every muted note down. Lift the palm for the chords.", "Keep the fretting hand hovering over the next shape during the muted notes."],
    events: parseLine(`${rep("6:0m", 3)} ${power6(3)}*1 ${rep("6:0m", 2)} ${power6(5)} | ${rep("6:0m", 3)} ${power5(3)}*1 ${power5(5)} ${power6(5)}*1`),
  },
  {
    id: "hr-legato",
    title: "Descending legato cascade",
    style: "hard-rock",
    skill: "Pull-offs",
    key: "A minor shape",
    tuning: "half-step",
    bars: 2,
    startBpm: 66,
    goalBpm: 116,
    summary: "A falling pentatonic run in groups of four. Pick the first note on each string and pull off to the second.",
    tips: ["Flick the pulling finger slightly toward the floor so the lower note speaks.", "Have the lower finger planted before you pull off.", "Match the volume of picked and pulled notes before adding speed."],
    events: parseLine("1:8 1:5p 2:8 2:5p 2:8 2:5p 3:7 3:5p | 3:7 3:5p 4:7 4:5p 5:7 5:5p 4:7v*1"),
  },
  {
    id: "hr-doublestops",
    title: "Swaggering double stops",
    style: "hard-rock",
    skill: "Double stops",
    key: "A shape",
    tuning: "half-step",
    bars: 2,
    startBpm: 72,
    goalBpm: 112,
    summary: "Two-note stabs with a blues curl in between. This is the bridge between rhythm and lead in loose, blues-based hard rock.",
    tips: ["Flatten the index finger across the G and B strings.", "Curl the note on fret 5 of the G string up a half step at most.", "Leave the rests silent. Choke the strings with both hands."],
    events: parseLine("3:5+2:5*1 r 3:5c 3:7+2:8*1 r 3:7+2:8 | 3:5+2:5 3:7+2:8 3:5+2:5 r 4:7 3:5c 4:7v*1"),
  },
  {
    id: "hr-climb",
    title: "Box-to-box climb",
    style: "hard-rock",
    skill: "Shifting position",
    key: "E minor shape",
    tuning: "half-step",
    bars: 2,
    startBpm: 66,
    goalBpm: 112,
    summary: "Escape the first pentatonic box by sliding up the G string into the next one, then finish on a high root.",
    tips: ["Slide with the ring finger and let the whole hand travel with it.", "Keep light pressure during the slide so the pitch connects.", "Look at the landing fret one beat early."],
    events: parseLine("5:7 5:10 4:7 4:9 3:7 3:9 3:12s*1 | 2:12 2:15 1:12 1:15 1:12 2:15 1:12v*1"),
  },
  {
    id: "ar-dropd",
    title: "Drop D syncopated groove",
    style: "alt-rock",
    skill: "Syncopation",
    key: "D",
    tuning: "drop-d",
    bars: 2,
    startBpm: 70,
    goalBpm: 104,
    summary: "One-finger power chords in drop D, pushed onto the off-beats. Count the eighth notes out loud until the pushes feel natural.",
    tips: ["Barre the three low strings with one flat finger.", "Keep the picking hand moving in constant eighths, even through the rests.", "Mute the top three strings with the underside of the fretting finger."],
    events: parseLine(`${drop(0)} ${drop(0)} r ${drop(3)}*1 ${drop(5)} r ${drop(0)} | r ${drop(0)} ${drop(0)} ${drop(7)}*1 ${drop(5)} ${drop(3)}*1`),
  },
  {
    id: "ar-embellish",
    title: "Hammer-on chord fills",
    style: "alt-rock",
    skill: "Chord embellishment",
    key: "G major",
    tuning: "standard",
    bars: 4,
    startBpm: 56,
    goalBpm: 84,
    ring: true,
    summary: "Hold a partial chord and decorate it with hammer-ons and pull-offs. The loose, soulful rhythm style heard all over 90s rock ballads.",
    tips: ["Keep the chord shape under your hand and move only one finger at a time.", "Let the bass note ring under each fill.", "Play slightly behind the beat. Rushing kills the feel."],
    events: parseLine("6:3*1 3:2 3:4h 2:3*1 3:4 3:2p | 5:3*1 3:4 3:5h 2:5*1 3:5 3:4p | 5:5*1 2:5 2:7h 3:7*1 2:7 2:5p | 6:3*1 3:4+2:3*1 2:5 2:3p 3:4*1"),
  },
  {
    id: "ar-octaves",
    title: "Sliding octave melody",
    style: "alt-rock",
    skill: "Octaves",
    key: "E minor",
    tuning: "standard",
    bars: 2,
    startBpm: 72,
    goalBpm: 116,
    summary: "A melody played in octaves, skipping the muted string in the middle. It cuts through a full band without any extra gain.",
    tips: ["Index finger on the low note, ring or pinky on the high one.", "The underside of the index finger mutes the string in between.", "Strum through all three strings. Only two should sound."],
    events: parseLine("5:7+3:9*1 5:7+3:9 5:10+3:12s*1 5:12+3:14 5:10+3:12*1 | 6:7+4:9*1 6:8+4:10 6:10+4:12s*1 6:8+4:10 6:7+4:9*1"),
  },
  {
    id: "ar-drone",
    title: "Open-string drone riff",
    style: "alt-rock",
    skill: "Open drones",
    key: "E minor",
    tuning: "standard",
    bars: 2,
    startBpm: 76,
    goalBpm: 120,
    ring: true,
    summary: "A moving line on the G string against the open B and high E. The open strings act as a drone and make one guitar sound like two.",
    tips: ["Arch the fretting fingers so the open strings stay clear.", "Use alternate picking and keep the drone notes a little softer.", "Try the same idea with your own melody once this one is clean."],
    events: parseLine("3:9 2:0 1:0 3:9 2:0 1:0 3:7 2:0 | 3:7 2:0 1:0 3:5 2:0 1:0 3:4 2:0"),
  },
  {
    id: "ar-triplets",
    title: "Repeating triplet burn",
    style: "alt-rock",
    skill: "Fast repetition",
    key: "A minor",
    tuning: "standard",
    bars: 2,
    startBpm: 60,
    goalBpm: 108,
    summary: "A three-note cell looped in triplets, the kind of raw, repeated figure that builds tension near the end of a solo.",
    tips: ["Accent the first note of each triplet.", "Pick down, pull off, then pick the next string. Find one motion and keep it.", "Stay relaxed. Tension in the forearm is the signal to slow down."],
    events: parseLine(`${rep("1:8 1:5p 2:8", 4)} | ${rep("2:8 2:5p 3:7", 2)} 3:7b*2`, 1 / 3),
  },
  {
    id: "ar-anthem",
    title: "Anthem chord drive",
    style: "alt-rock",
    skill: "Rhythm stamina",
    key: "E",
    tuning: "standard",
    bars: 4,
    startBpm: 84,
    goalBpm: 136,
    summary: "Driving eighth notes through a four-chord rock progression. Builds the right-arm stamina a full chorus needs.",
    tips: ["Down-pick at moderate tempos and switch to alternate picking when it gets fast.", "Release pressure between chords without lifting off the strings.", "Accent beats 2 and 4 to lock in with an imaginary snare."],
    events: parseLine([power5(7), power6(3), power5(5), power6(5)].map((c) => `${rep(c, 6)} ${c}*1`).join(" | ")),
  },
];

export function drillById(id: string | null | undefined): Drill | undefined {
  return DRILLS.find((drill) => drill.id === id);
}

export function drillMidi(drill: Drill, s: number, f: number): number {
  return (tuningById(drill.tuning).strings[s]?.midi ?? OPEN_MIDI[s]) + f;
}

export function bendSemitones(tech?: Technique): number {
  if (tech === "bend" || tech === "bend-release") return 2;
  if (tech === "half-bend") return 1;
  return 0;
}

export const TECH_LEGEND: Record<Technique, { mark: string; label: string }> = {
  bend: { mark: "7b9", label: "bend up a whole step" },
  "bend-release": { mark: "7b9r7", label: "bend and release" },
  "half-bend": { mark: "7b8", label: "bend up a half step" },
  hammer: { mark: "h7", label: "hammer-on" },
  pull: { mark: "p5", label: "pull-off" },
  slide: { mark: "/7", label: "slide" },
  vibrato: { mark: "7~", label: "vibrato" },
  mute: { mark: "PM", label: "palm mute" },
};

export function tabCell(fret: number, tech?: Technique): string {
  switch (tech) {
    case "bend": return `${fret}b${fret + 2}`;
    case "bend-release": return `${fret}b${fret + 2}r${fret}`;
    case "half-bend": return `${fret}b${fret + 1}`;
    case "hammer": return `h${fret}`;
    case "pull": return `p${fret}`;
    case "slide": return `/${fret}`;
    case "vibrato": return `${fret}~`;
    default: return String(fret);
  }
}

export type TabColumn = { index: number; cells: string[]; muted: boolean; bar: boolean; count: string };

/** Where a note falls in the bar, as a player would count it. */
export function countLabel(at: number): string {
  const beat = Math.floor(at + 1e-6);
  const part = at - beat;
  if (part < 0.01) return String((beat % 4) + 1);
  if (Math.abs(part - 0.5) < 0.01) return "&";
  if (Math.abs(part - 1 / 3) < 0.01) return "trip";
  if (Math.abs(part - 2 / 3) < 0.01) return "let";
  return Math.abs(part - 0.25) < 0.01 ? "e" : "a";
}

/** Columns of tab, one per event, with bar markers. Cells run from the high string down. */
export function drillColumns(drill: Drill): TabColumn[] {
  let lastBar = 0;
  const gap = (beats: number) => "-".repeat(Math.max(0, Math.min(4, Math.round(beats * 4))));
  return drill.events.map((event, index) => {
    const bar = Math.floor(event.at / 4 + 1e-6);
    const cells = ["-", "-", "-", "-", "-", "-"];
    for (const [s, f] of event.notes) cells[5 - s] = tabCell(f, event.tech);
    const count = countLabel(event.at);
    const width = Math.max(count.length, ...cells.map((c) => c.length));
    const opens = index === 0 || bar !== lastBar;
    // Space out long notes and rests so the rhythm is readable.
    const lead = opens ? gap(event.at - bar * 4) : "";
    const until = Math.min(drill.events[index + 1]?.at ?? Infinity, (bar + 1) * 4);
    const tail = gap(until - event.at - 0.5);
    const col = {
      index,
      cells: cells.map((c) => `${lead}-${c.padEnd(width, "-")}-${tail}`),
      count: `${" ".repeat(lead.length + 1)}${count.padEnd(width + 1 + tail.length)}`,
      muted: event.tech === "mute",
      bar: bar !== lastBar,
    };
    lastBar = bar;
    return col;
  });
}

export function drillStringLabels(drill: Drill): string[] {
  return tuningById(drill.tuning).strings.map((s) => s.label.replace(/\d/, "")).reverse();
}

export function drillFrets(drill: Drill): number[] {
  const frets = drill.events.flatMap((e) => e.notes.map(([, f]) => f));
  const fretted = frets.filter((f) => f > 0);
  let lo = fretted.length ? Math.min(...fretted) : 1;
  let hi = Math.max(lo, ...fretted);
  while (hi - lo < 4) {
    if (hi < 15) hi++;
    if (hi - lo < 4 && lo > 1) lo--;
  }
  if (lo <= 2) lo = 1;
  const out = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return frets.includes(0) ? [0, ...out] : out;
}

/** Next tempo on the ladder after a clean pass. */
export function nextTempo(bpm: number, goal: number): number {
  return bpm >= goal ? bpm : Math.min(goal, bpm + 4);
}
