export const MIN_BPM = 40;
export const MAX_BPM = 220;

export function clampBpm(bpm: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(bpm)));
}

export const SUBDIVISIONS = [
  { value: 1, label: "Quarters" },
  { value: 2, label: "Eighths" },
  { value: 3, label: "Triplets" },
  { value: 4, label: "Sixteenths" },
];

export type TempoDrill = { id: string; name: string; detail: string; start: number; goal: number; subdivision: number };

export const TEMPO_DRILLS: TempoDrill[] = [
  { id: "alt-picking", name: "Alternate picking", detail: "Three notes per string through a major scale, strict down-up.", start: 80, goal: 140, subdivision: 4 },
  { id: "pent-seq", name: "Pentatonic fours", detail: "Play a pentatonic box in groups of four: 1-2-3-4, 2-3-4-5.", start: 80, goal: 130, subdivision: 4 },
  { id: "legato", name: "Legato triplets", detail: "Pick once per string and hammer on or pull off the rest.", start: 70, goal: 120, subdivision: 3 },
  { id: "string-skip", name: "String skipping", detail: "Alternate notes two strings apart and keep the middle string quiet.", start: 70, goal: 120, subdivision: 2 },
  { id: "chord-changes", name: "Barre chord changes", detail: "Switch between two barre shapes every two beats.", start: 70, goal: 130, subdivision: 2 },
  { id: "strum", name: "Sixteenth strumming", detail: "Keep the hand moving and accent beats 2 and 4.", start: 70, goal: 110, subdivision: 4 },
];

export type Ladder = { step: number; everyBars: number; target: number };

/** Tempo for a given bar of a tempo ladder. */
export function ladderBpm(start: number, bar: number, ladder: Ladder): number {
  if (ladder.target <= start) return start;
  return Math.min(ladder.target, start + Math.floor(bar / ladder.everyBars) * ladder.step);
}

/** Average tempo from tap timestamps in ms, or null with too few taps. */
export function tapTempo(taps: number[]): number | null {
  const recent = taps.slice(-6);
  if (recent.length < 2) return null;
  const avg = (recent[recent.length - 1] - recent[0]) / (recent.length - 1);
  return avg > 0 ? clampBpm(60000 / avg) : null;
}
