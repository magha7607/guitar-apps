import { describe, expect, it } from "vitest";
import {
  CIRCLE,
  PROGRESSIONS,
  SOLOS,
  chordFor,
  diatonicChords,
  notePc,
  realize,
  scalePcs,
  signatureNotes,
  soloFor,
  transposeSolo,
} from "../src/music/circle";

const SIGNATURES: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, Db: -5, Ab: -4, Eb: -3, Bb: -2, F: -1,
};

const DIATONIC: Record<string, string[]> = {
  C: ["C", "Dm", "Em", "F", "G", "Am", "Bdim"],
  G: ["G", "Am", "Bm", "C", "D", "Em", "F#dim"],
  D: ["D", "Em", "F#m", "G", "A", "Bm", "C#dim"],
  A: ["A", "Bm", "C#m", "D", "E", "F#m", "G#dim"],
  E: ["E", "F#m", "G#m", "A", "B", "C#m", "D#dim"],
  B: ["B", "C#m", "D#m", "E", "F#", "G#m", "A#dim"],
  "F#": ["F#", "G#m", "A#m", "B", "C#", "D#m", "E#dim"],
  Db: ["Db", "Ebm", "Fm", "Gb", "Ab", "Bbm", "Cdim"],
  Ab: ["Ab", "Bbm", "Cm", "Db", "Eb", "Fm", "Gdim"],
  Eb: ["Eb", "Fm", "Gm", "Ab", "Bb", "Cm", "Ddim"],
  Bb: ["Bb", "Cm", "Dm", "Eb", "F", "Gm", "Adim"],
  F: ["F", "Gm", "Am", "Bb", "C", "Dm", "Edim"],
};

describe("circle of fifths", () => {
  it("gives the correct key signature for all 12 keys", () => {
    expect(CIRCLE).toHaveLength(12);
    for (const key of CIRCLE) {
      expect(key.accidentals, key.major).toBe(SIGNATURES[key.major]);
      expect(signatureNotes(key)).toHaveLength(Math.abs(key.accidentals));
    }
    expect(signatureNotes(CIRCLE.find((key) => key.major === "G")!)).toEqual(["F#"]);
    expect(signatureNotes(CIRCLE.find((key) => key.major === "F")!)).toEqual(["Bb"]);
    expect(signatureNotes(CIRCLE.find((key) => key.major === "F#")!)).toEqual(["F#", "C#", "G#", "D#", "A#", "E#"]);
  });

  it("spells the diatonic chords of every major key", () => {
    for (const [key, names] of Object.entries(DIATONIC)) {
      expect(diatonicChords(key).map((chord) => chord.name), key).toEqual(names);
      expect(diatonicChords(key).map((chord) => chord.roman)).toEqual(["I", "ii", "iii", "IV", "V", "vi", "vii°"]);
    }
  });

  it("transposes each progression into the requested key", () => {
    const pop = PROGRESSIONS.find((item) => item.id === "pop")!;
    expect(realize(pop, "G").map((step) => step.name)).toEqual(["G", "D", "Em", "C"]);
    expect(realize(pop, "C").map((step) => step.name)).toEqual(["C", "G", "Am", "F"]);
    expect(realize(pop, "D").map((step) => step.name)).toEqual(["D", "A", "Bm", "G"]);
    const blues = PROGRESSIONS.find((item) => item.id === "blues")!;
    expect(realize(blues, "A").map((step) => step.name)).toEqual(["A7", "A7", "A7", "A7", "D7", "D7", "A7", "A7", "E7", "D7", "A7", "E7"]);
    const andalusian = PROGRESSIONS.find((item) => item.id === "andalusian")!;
    expect(realize(andalusian, "Am").map((step) => step.name)).toEqual(["Am", "G", "F", "E"]);
    expect(realize(andalusian, "Em").map((step) => step.name)).toEqual(["Em", "D", "C", "B"]);
    expect(chordFor("Am", "minor", "V")).toBe("E");
  });

  it("keeps every solo note inside its scale, including after transposition", () => {
    expect(SOLOS).toHaveLength(PROGRESSIONS.length);
    for (const progression of PROGRESSIONS) {
      const solo = soloFor(progression.id);
      const allowed = new Set(scalePcs(progression.defaultKey, solo.scale));
      expect(solo.notes.length).toBeGreaterThanOrEqual(8);
      for (const note of solo.notes) {
        expect(note.s).toBeGreaterThanOrEqual(0);
        expect(note.s).toBeLessThanOrEqual(5);
        expect(note.f).toBeGreaterThanOrEqual(0);
        expect(note.f).toBeLessThanOrEqual(15);
        expect(allowed.has(notePc(note)), `${progression.id} ${note.s}:${note.f}`).toBe(true);
      }
      const other = progression.mode === "major" ? "A" : "Em";
      if (progression.id === "blues") {
        expect(scalePcs("E", "blues")).toEqual([4, 7, 9, 10, 11, 2]);
      }
      const moved = transposeSolo(solo, progression.defaultKey, other, progression.mode);
      const movedScale = new Set(scalePcs(other, solo.scale));
      for (const note of moved) expect(movedScale.has(notePc(note)), `${progression.id} transposed`).toBe(true);
    }
  });
});
