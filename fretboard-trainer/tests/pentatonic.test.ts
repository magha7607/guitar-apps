import { describe, expect, it } from "vitest";
import {
  MAJOR_KEYS,
  MINOR_KEYS,
  positionsFor,
  relativeMajor,
  relativeMinor,
  scalePcs,
  type ScaleKind,
} from "../src/music/pentatonic";

describe("pentatonic scale math", () => {
  it("treats A minor pentatonic and C major pentatonic as the same notes", () => {
    expect(scalePcs(9, "minor").slice().sort((a, b) => a - b)).toEqual(scalePcs(0, "major").slice().sort((a, b) => a - b));
    expect(relativeMajor(MINOR_KEYS[0]).id).toBe("C");
    expect(relativeMinor(MAJOR_KEYS.find((key) => key.id === "G")!).id).toBe("E");
  });

  it("builds five positions in every minor key with the right notes and roots", () => {
    for (const key of MINOR_KEYS) {
      const positions = positionsFor(key, "minor");
      expect(positions, key.id).toHaveLength(5);
      const allowed = new Set(scalePcs(key.rootPc, "minor"));
      for (const position of positions) {
        expect(position.notes.length, `${key.id} ${position.name}`).toBeGreaterThanOrEqual(10);
        expect(position.notes.some((note) => note.root), `${key.id} ${position.name} root`).toBe(true);
        for (const note of position.notes) {
          expect(allowed.has(note.pc), `${key.id} ${note.s}:${note.f}`).toBe(true);
          expect(note.root).toBe(note.pc === key.rootPc);
          expect(note.finger).toBeGreaterThanOrEqual(note.f === 0 ? 0 : 1);
          expect(note.finger).toBeLessThanOrEqual(4);
          expect(note.f).toBeGreaterThanOrEqual(0);
          expect(note.f).toBeLessThanOrEqual(15);
        }
        expect(new Set(position.notes.map((note) => note.s)).size, `${key.id} strings`).toBe(6);
      }
    }
  });

  it("builds five positions in every major key with the right notes and roots", () => {
    for (const key of MAJOR_KEYS) {
      const positions = positionsFor(key, "major");
      expect(positions).toHaveLength(5);
      const allowed = new Set(scalePcs(key.rootPc, "major"));
      for (const position of positions) {
        expect(position.notes.some((note) => note.root), `${key.id} ${position.name}`).toBe(true);
        for (const note of position.notes) {
          expect(allowed.has(note.pc), `${key.id} ${note.s}:${note.f}`).toBe(true);
          expect(note.root).toBe(note.pc === key.rootPc);
        }
      }
    }
  });

  it("places A minor position 1 on the familiar fifth-fret box", () => {
    const position = positionsFor(MINOR_KEYS[0], "minor")[0];
    const frets = position.notes.map((note) => `${note.s}:${note.f}`).sort();
    expect(frets).toEqual(["0:5", "0:8", "1:5", "1:7", "2:5", "2:7", "3:5", "3:7", "4:5", "4:8", "5:5", "5:8"].sort());
    expect(position.notes.filter((note) => note.root).map((note) => `${note.s}:${note.f}`).sort()).toEqual(["0:5", "2:7", "5:5"]);
  });

  it("adds the blue note to the blues scale", () => {
    const kind: ScaleKind = "blues";
    const positions = positionsFor(MINOR_KEYS[0], kind);
    const blue = (9 + 6) % 12;
    expect(blue).toBe(3);
    expect(positions.some((position) => position.notes.some((note) => note.pc === blue))).toBe(true);
    for (const position of positions) {
      for (const note of position.notes) {
        expect(scalePcs(9, "blues"), `${position.name} ${note.s}:${note.f} pc ${note.pc}`).toContain(note.pc);
      }
    }
  });
});
