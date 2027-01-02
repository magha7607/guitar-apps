import { freqFromMidi } from "../audio/pitch";

export type TuningId =
  | "standard"
  | "half-step"
  | "d-standard"
  | "half-step-up"
  | "c-standard"
  | "drop-d"
  | "double-drop-d"
  | "drop-c"
  | "drop-b"
  | "open-d"
  | "open-g"
  | "open-e"
  | "open-c"
  | "dadgad";

export type TuningGroup = "Standard and lowered" | "Drop" | "Open";

export type Tuning = {
  id: TuningId;
  name: string;
  group: TuningGroup;
  detail: string;
  flats: boolean;
  strings: { label: string; midi: number }[];
};

function tuning(
  id: TuningId,
  name: string,
  group: TuningGroup,
  flats: boolean,
  notes: [string, number][],
): Tuning {
  return {
    id,
    name,
    group,
    flats,
    detail: notes.map(([label]) => label).join(" "),
    strings: notes.map(([label, midi]) => ({ label, midi })),
  };
}

export const TUNING_GROUPS: TuningGroup[] = ["Standard and lowered", "Drop", "Open"];

export const TUNINGS: Tuning[] = [
  tuning("standard", "Standard", "Standard and lowered", false, [["E2", 40], ["A2", 45], ["D3", 50], ["G3", 55], ["B3", 59], ["E4", 64]]),
  tuning("half-step", "Half step down", "Standard and lowered", true, [["Eb2", 39], ["Ab2", 44], ["Db3", 49], ["Gb3", 54], ["Bb3", 58], ["Eb4", 63]]),
  tuning("d-standard", "Full step down / D standard", "Standard and lowered", false, [["D2", 38], ["G2", 43], ["C3", 48], ["F3", 53], ["A3", 57], ["D4", 62]]),
  tuning("half-step-up", "Half step up", "Standard and lowered", true, [["F2", 41], ["Bb2", 46], ["Eb3", 51], ["Ab3", 56], ["C4", 60], ["F4", 65]]),
  tuning("c-standard", "C standard", "Standard and lowered", true, [["C2", 36], ["F2", 41], ["Bb2", 46], ["Eb3", 51], ["G3", 55], ["C4", 60]]),
  tuning("drop-d", "Drop D", "Drop", false, [["D2", 38], ["A2", 45], ["D3", 50], ["G3", 55], ["B3", 59], ["E4", 64]]),
  tuning("double-drop-d", "Double drop D", "Drop", false, [["D2", 38], ["A2", 45], ["D3", 50], ["G3", 55], ["B3", 59], ["D4", 62]]),
  tuning("drop-c", "Drop C", "Drop", false, [["C2", 36], ["G2", 43], ["C3", 48], ["F3", 53], ["A3", 57], ["D4", 62]]),
  tuning("drop-b", "Drop B", "Drop", false, [["B1", 35], ["F#2", 42], ["B2", 47], ["E3", 52], ["G#3", 56], ["C#4", 61]]),
  tuning("open-d", "Open D", "Open", false, [["D2", 38], ["A2", 45], ["D3", 50], ["F#3", 54], ["A3", 57], ["D4", 62]]),
  tuning("open-g", "Open G", "Open", false, [["D2", 38], ["G2", 43], ["D3", 50], ["G3", 55], ["B3", 59], ["D4", 62]]),
  tuning("open-e", "Open E", "Open", false, [["E2", 40], ["B2", 47], ["E3", 52], ["G#3", 56], ["B3", 59], ["E4", 64]]),
  tuning("open-c", "Open C", "Open", false, [["C2", 36], ["G2", 43], ["C3", 48], ["G3", 55], ["C4", 60], ["E4", 64]]),
  tuning("dadgad", "DADGAD", "Open", false, [["D2", 38], ["A2", 45], ["D3", 50], ["G3", 55], ["A3", 57], ["D4", 62]]),
];

export function tuningById(id: string): Tuning {
  return TUNINGS.find((item) => item.id === id) ?? TUNINGS[0];
}

export function stringFrequency(midi: number, a4: number): number {
  return freqFromMidi(midi, a4);
}

export function nearestString(frequency: number, tuning: Tuning, a4: number): number {
  let best = 0;
  let bestDistance = Infinity;
  tuning.strings.forEach((string, index) => {
    const distance = Math.abs(Math.log2(frequency / stringFrequency(string.midi, a4)));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

const KEY = "fretboard-trainer.tuner.v1";

export type TunerPrefs = {
  a4: number;
  tuning: TuningId;
};

export function loadTunerPrefs(): TunerPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { a4: 440, tuning: "standard" };
    const parsed = JSON.parse(raw) as Partial<TunerPrefs>;
    const a4 = typeof parsed.a4 === "number" && Number.isFinite(parsed.a4) ? Math.min(446, Math.max(432, Math.round(parsed.a4))) : 440;
    const tuning = TUNINGS.some((item) => item.id === parsed.tuning) ? parsed.tuning! : "standard";
    return { a4, tuning };
  } catch {
    return { a4: 440, tuning: "standard" };
  }
}

export function saveTunerPrefs(prefs: TunerPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Preferences last for this visit only when storage is blocked.
  }
}

export const TUNING_NOTES: Partial<Record<TuningId, string>> = {
  standard: "Used on most Pearl Jam records.",
  "half-step": "Eb standard, the tuning behind most Guns N' Roses songs. Every shape sounds one fret lower.",
  "drop-d": "One-finger power chords on the low strings. Used on Even Flow.",
  "open-g": "Strummed open, it's a G major chord. Used on Daughter.",
  "d-standard": "A heavier, looser feel, two frets below standard.",
};

export function isTuningId(id: unknown): id is TuningId {
  return TUNINGS.some((t) => t.id === id);
}
