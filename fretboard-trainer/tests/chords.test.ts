import { describe, expect, it } from "vitest";
import { CHORDS, chordProblems, soundingMidis } from "../src/music/chords";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM } from "../src/tabs/content";

describe("chord library", () => {
  it("covers the requested chord families", () => {
    const names = CHORDS.map((chord) => chord.name);
    for (const name of ["C", "A", "G", "E", "D", "Am", "Em", "Dm", "E7", "A7", "D7", "G7", "Asus2", "Asus4", "Dsus4", "E5", "F", "Bb"]) {
      expect(names).toContain(name);
    }
    expect(CHORDS.some((chord) => chord.name === "G barre")).toBe(true);
    expect(CHORDS.some((chord) => chord.name === "C barre")).toBe(true);
  });

  it("keeps every chord on six strings with legal fingers, frets, and tones", () => {
    for (const chord of CHORDS) {
      expect(chordProblems(chord), chord.name).toEqual([]);
      expect(soundingMidis(chord).length).toBeGreaterThan(2);
      expect(chord.fingering.length).toBeGreaterThan(20);
      expect(chord.mistakes.length).toBeGreaterThan(12);
      expect(chord.strings).toHaveLength(6);
      for (const string of chord.strings) {
        if (string.finger != null) expect([1, 2, 3, 4, "T"]).toContain(string.finger);
        if (string.fret != null) {
          expect(string.fret).toBeGreaterThanOrEqual(0);
          expect(string.fret).toBeLessThanOrEqual(15);
        }
      }
    }
  });

  it("marks barre chords with a barre and a starting fret", () => {
    const f = CHORDS.find((chord) => chord.id === "f");
    const bb = CHORDS.find((chord) => chord.id === "bb");
    expect(f?.barres[0]).toMatchObject({ fret: 1, from: 0, to: 5, finger: 1 });
    expect(bb?.startFret).toBe(1);
    expect(CHORDS.find((chord) => chord.id === "a-barre")?.startFret).toBe(5);
    expect(CHORDS.find((chord) => chord.id === "f-thumb")?.strings[0].finger).toBe("T");
  });
});

describe("tabs library", () => {
  it("keeps strumming patterns aligned to their counts", () => {
    for (const pattern of PATTERNS) {
      expect(pattern.strokes).toHaveLength(pattern.counts.length);
    }
    expect(PATTERNS.find((pattern) => pattern.id === "campfire")?.strokes).toEqual(["D", "·", "D", "·", "U", "U", "D", "U"]);
  });

  it("includes the requested public-domain campfire songs with lyrics and a short tab", () => {
    const titles = CAMPFIRE.map((song) => song.title);
    for (const title of ["House of the Rising Sun", "Amazing Grace", "Oh! Susanna", "Home on the Range", "Scarborough Fair", "Down in the Valley", "Red River Valley", "Swing Low, Sweet Chariot", "Will the Circle Be Unbroken", "Shenandoah"]) {
      expect(titles).toContain(title);
    }
    for (const song of CAMPFIRE) {
      expect(song.lines.length).toBeGreaterThan(2);
      expect(song.intro).toHaveLength(6);
      expect(PATTERNS.some((pattern) => pattern.id === song.patternId)).toBe(true);
    }
  });

  it("keeps the band lists to study notes and licensed-tab search links", () => {
    expect(PEARL_JAM).toHaveLength(10);
    expect(GUNS_N_ROSES).toHaveLength(10);
    for (const song of [...PEARL_JAM, ...GUNS_N_ROSES]) {
      expect(song).not.toHaveProperty("lyric");
      expect(song).not.toHaveProperty("tab");
      expect(song.songsterr).toContain("songsterr.com");
      expect(song.ultimate).toContain("ultimate-guitar.com");
      expect(song.tip.length).toBeGreaterThan(12);
    }
    expect(GUNS_N_ROSES.some((song) => song.tuning.toLowerCase().includes("half step"))).toBe(true);
  });
});
