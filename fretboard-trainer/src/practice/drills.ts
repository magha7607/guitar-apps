import { OPEN_MIDI, pcOf } from "../music/theory";
import { ROUTINE } from "./content";

export type Spot = { s: number; f: number; role: string };

/** Root, fifth, and octave for a power chord rooted on the low E or A string. */
export function powerChord(pc: number, s: 0 | 1): Spot[] {
  const f = (pc - OPEN_MIDI[s] + 120) % 12;
  return [
    { s, f, role: "R" },
    { s: s + 1, f: f + 2, role: "5" },
    { s: s + 2, f: f + 2, role: "8" },
  ];
}

export const BENDS = [
  { id: "a-g", label: "A minor, G string", s: 3, f: 7, steps: 2 },
  { id: "a-b", label: "A minor, B string", s: 4, f: 13, steps: 2 },
  { id: "e-b", label: "E minor, B string", s: 4, f: 8, steps: 2 },
  { id: "d-g", label: "D minor, G string", s: 3, f: 12, steps: 2 },
  { id: "e-half", label: "Half-step bend", s: 4, f: 12, steps: 1 },
] as const;

/** Close-voiced triads on the G, B, and high E strings between frets 0 and 15. */
export function triads(pc: number, minor: boolean): Spot[][] {
  const tones = [pc, (pc + (minor ? 3 : 4)) % 12, (pc + 7) % 12];
  const roles = ["R", minor ? "b3" : "3", "5"];
  const out: Spot[][] = [];
  for (let f = 0; f <= 15; f++) {
    const start = tones.indexOf(pcOf(3, f));
    if (start < 0) continue;
    const shape: Spot[] = [{ s: 3, f, role: roles[start] }];
    let midi = OPEN_MIDI[3] + f;
    for (let i = 1; i < 3; i++) {
      const t = (start + i) % 3;
      midi += ((tones[t] - midi) % 12 + 12) % 12 || 12;
      shape.push({ s: 3 + i, f: midi - OPEN_MIDI[3 + i], role: roles[t] });
    }
    const frets = shape.map((n) => n.f);
    if (Math.min(...frets) >= 0 && Math.max(...frets) <= 15 && Math.max(...frets) - Math.min(...frets) <= 4) out.push(shape);
  }
  return out;
}

export const ROUTINE_SECONDS = ROUTINE.reduce((sum, r) => sum + r.minutes * 60, 0);

/** Which routine block is active after `elapsed` seconds. */
export function routineAt(elapsed: number): { index: number; remaining: number; done: boolean } {
  let end = 0;
  for (let i = 0; i < ROUTINE.length; i++) {
    end += ROUTINE[i].minutes * 60;
    if (elapsed < end) return { index: i, remaining: Math.ceil(end - elapsed), done: false };
  }
  return { index: ROUTINE.length - 1, remaining: 0, done: true };
}

export function blockStart(index: number): number {
  return ROUTINE.slice(0, index).reduce((sum, r) => sum + r.minutes * 60, 0);
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
