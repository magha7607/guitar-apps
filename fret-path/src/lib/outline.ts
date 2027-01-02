import type { Unit } from "./exercises";

/**
 * Titles and ids of the intermediate path. The lessons themselves live in
 * intermediate.ts and load on demand, which keeps them out of the first page load.
 */
const unit = (id: string, title: string, subtitle: string, accent: string, lessons: [string, string][]): Unit => ({
  id, title, subtitle, accent, lessons: lessons.map(([lid, ltitle]) => ({ id: lid, title: ltitle, exercises: [] })),
});

export const INTERMEDIATE_UNITS: Unit[] = [
  unit("adv-intervals", "Intervals on the neck", "See shapes as distances from the root", "#58cc02", [
    ["adv-int-1", "3rds, 4ths and 5ths"],
    ["adv-int-2", "2nds, 6ths and 7ths"],
  ]),
  unit("adv-keys", "Chords in a key", "Use numbers to learn and move progressions", "#ff86c8", [
    ["adv-key-1", "The number system"],
    ["adv-key-2", "Move a progression"],
  ]),
  unit("adv-triads", "Triads and inversions", "Small chords anywhere on the neck", "#1cb0f6", [
    ["adv-tri-1", "Triads on the top strings"],
    ["adv-tri-2", "Triads on the middle strings"],
  ]),
  unit("adv-tones", "Targeting chord tones", "Make solos follow the changes", "#ce82ff", [
    ["adv-tone-1", "Major and minor targets"],
    ["adv-tone-2", "Seventh chord targets"],
  ]),
  unit("adv-pent", "Beyond box 1", "Pentatonic boxes 3, 4 and 5", "#ff9600", [
    ["adv-pent-3", "Box 3"],
    ["adv-pent-4", "Box 4"],
    ["adv-pent-5", "Box 5"],
  ]),
  unit("adv-modes", "Modes for rock", "Dorian and Mixolydian in practice", "#ff4b4b", [
    ["adv-mode-1", "Dorian"],
    ["adv-mode-2", "Mixolydian"],
  ]),
  unit("adv-ear", "Ear training", "Hear intervals and chord qualities", "#2ec4b6", [
    ["adv-ear-1", "Hear the core intervals"],
    ["adv-ear-2", "Hear wider intervals"],
    ["adv-ear-3", "Hear chord qualities"],
  ]),
  unit("adv-lead", "Lead technique", "Bends, vibrato, legato and rhythm", "#f4a261", [
    ["adv-lead-1", "Bends in tune"],
    ["adv-lead-2", "Vibrato and legato"],
    ["adv-lead-3", "Rhythm and muting"],
  ]),
  unit("adv-solo", "Phrasing and improvising", "Turn scale shapes into solos", "#ffd23f", [
    ["adv-solo-1", "Call and response"],
    ["adv-solo-2", "Solo with limits"],
  ]),
];
