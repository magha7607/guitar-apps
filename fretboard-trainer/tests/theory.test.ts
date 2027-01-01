import { describe, expect, it } from "vitest";
import {
  SHARPS,
  FLATS,
  NATURAL,
  allPositions,
  boundsOf,
  findFretCorrect,
  freqOf,
  noteLabel,
  occurrencesOf,
  pcOf,
  pickQuestion,
  spotsOnString,
} from "../src/music/theory";

const EXPECTED: string[][] = [
  ["E", "F", "F#", "G", "G#", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G"],
  ["A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "C"],
  ["D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F"],
  ["G", "G#", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#"],
  ["B", "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "C", "C#", "D"],
  ["E", "F", "F#", "G", "G#", "A", "A#", "B", "C", "C#", "D", "D#", "E", "F", "F#", "G"],
];

describe("96-position fretboard map", () => {
  it("covers every string and fret 0 through 15", () => {
    const positions = allPositions();
    expect(positions).toHaveLength(96);
    for (let s = 0; s < 6; s++) {
      for (let f = 0; f <= 15; f++) {
        expect(SHARPS[pcOf(s, f)]).toBe(EXPECTED[s][f]);
      }
    }
  });

  it("keeps enharmonic spelling rules", () => {
    expect(noteLabel(1, "sharps")).toBe("C#");
    expect(noteLabel(1, "both")).toBe("C#/Db");
    expect(noteLabel(0, "both")).toBe("C");
    expect(NATURAL[4]).toBe(true);
    expect(FLATS[1]).toBe("Db");
  });

  it("uses equal temperament from A4 = 440", () => {
    expect(freqOf(5, 5)).toBeCloseTo(440, 5); // high E fret 5 = A4
    expect(freqOf(0, 0)).toBeCloseTo(82.4069, 3);
  });
});

describe("training rules", () => {
  it("accepts every same-pitch fret on the named string", () => {
    const q = { s: 1, f: 3 }; // A string C
    expect(spotsOnString(q)).toEqual([3, 15]);
    expect(findFretCorrect(q, 1, 3)).toBe(true);
    expect(findFretCorrect(q, 1, 15)).toBe(true);
    expect(findFretCorrect(q, 1, 4)).toBe(false);
    expect(findFretCorrect(q, 0, 8)).toBe(false);
  });

  it("filters questions to enabled strings and fret range", () => {
    const strings = [true, true, false, false, false, false];
    for (let i = 0; i < 40; i++) {
      const q = pickQuestion(strings, "0-5", null);
      expect(q.s === 0 || q.s === 1).toBe(true);
      expect(q.f).toBeGreaterThanOrEqual(0);
      expect(q.f).toBeLessThanOrEqual(5);
    }
    expect(boundsOf("7-12")).toEqual([7, 12]);
  });

  it("finds every C from frets 0 to 12", () => {
    const cs = occurrencesOf(0, 0, 12);
    expect(cs).toEqual([
      { s: 0, f: 8 },
      { s: 1, f: 3 },
      { s: 2, f: 10 },
      { s: 3, f: 5 },
      { s: 4, f: 1 },
      { s: 5, f: 8 },
    ]);
  });
});
