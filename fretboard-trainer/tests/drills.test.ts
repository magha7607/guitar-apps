import { describe, expect, it } from "vitest";
import { MAX_BPM, MIN_BPM } from "../src/audio/metronome";
import { isTuningId } from "../src/music/tunings";
import { DRILLS, STYLES, TECH_LEGEND, bendSemitones, countLabel, drillById, drillColumns, drillFrets, drillMidi, drillStringLabels, nextTempo, parseLine, tabCell } from "../src/practice/drills";

describe("drill notation", () => {
  it("parses notes, chords, rests, techniques, and lengths", () => {
    expect(parseLine("6:0 r 3:7+2:8b*1.5 | 1:5p")).toEqual([
      { at: 0, len: 0.5, notes: [[0, 0]] },
      { at: 1, len: 1.5, notes: [[3, 7], [4, 8]], tech: "bend" },
      { at: 2.5, len: 0.5, notes: [[5, 5]], tech: "pull" },
    ]);
  });

  it("rejects malformed tokens", () => {
    for (const bad of ["7:1", "1:16", "1:3z", "1:3*0", "x"]) expect(() => parseLine(bad)).toThrow();
  });

  it("writes standard tab marks", () => {
    expect(tabCell(7, "bend")).toBe(TECH_LEGEND.bend.mark);
    expect(tabCell(7, "bend-release")).toBe(TECH_LEGEND["bend-release"].mark);
    expect(tabCell(5, "pull")).toBe(TECH_LEGEND.pull.mark);
    expect(bendSemitones("bend")).toBe(2);
    expect(bendSemitones("hammer")).toBe(0);
  });
});

describe("rock drills", () => {
  it("offers several drills in each style with unique ids", () => {
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length);
    for (const style of STYLES) expect(DRILLS.filter((d) => d.style === style.id).length).toBeGreaterThanOrEqual(5);
    expect(drillById("missing")).toBeUndefined();
  });

  for (const drill of DRILLS) {
    it(`${drill.title} is playable and fills its bars`, () => {
      expect(isTuningId(drill.tuning)).toBe(true);
      expect(drill.startBpm).toBeGreaterThanOrEqual(MIN_BPM);
      expect(drill.goalBpm).toBeGreaterThan(drill.startBpm);
      expect(drill.goalBpm).toBeLessThanOrEqual(MAX_BPM);
      expect(drill.tips.length).toBeGreaterThan(1);
      const last = drill.events[drill.events.length - 1];
      expect(last.at + last.len).toBeCloseTo(drill.bars * 4, 5);

      drill.events.forEach((e, i) => {
        const strings = e.notes.map(([s]) => s);
        expect(new Set(strings).size).toBe(strings.length);
        const fretted = e.notes.map(([, f]) => f).filter((f) => f > 0);
        if (fretted.length) expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(4);
        if (bendSemitones(e.tech)) expect(e.notes.every(([, f]) => f > 0)).toBe(true);
        if (e.tech === "hammer" || e.tech === "pull" || e.tech === "slide") {
          const prev = drill.events[i - 1];
          expect(prev, "legato needs a previous note").toBeDefined();
          const [s, f] = e.notes[0];
          const from = prev.notes.find(([ps]) => ps === s)?.[1];
          expect(from, "legato stays on the same string").toBeDefined();
          if (e.tech === "hammer") expect(f).toBeGreaterThan(from!);
          if (e.tech === "pull") expect(f).toBeLessThan(from!);
        }
      });

      const columns = drillColumns(drill);
      expect(columns).toHaveLength(drill.events.length);
      expect(columns.filter((c) => c.bar)).toHaveLength(drill.bars - 1);
      for (const c of columns) expect(new Set([...c.cells, c.count].map((cell) => cell.length)).size).toBe(1);
      const frets = drillFrets(drill);
      for (const e of drill.events) for (const [, f] of e.notes) expect(frets).toContain(f);
      expect(frets.every((f) => f >= 0 && f <= 15)).toBe(true);
    });
  }

  it("shows counts and leaves room for rests", () => {
    expect([0, 0.5, 5, 1 / 3, 2 / 3].map(countLabel)).toEqual(["1", "&", "2", "trip", "let"]);
    const cols = drillColumns(drillById("ar-dropd")!);
    expect(cols[1].cells[0].length).toBeGreaterThan(cols[0].cells[0].length);
    const second = cols.find((c) => c.bar)!;
    expect(second.count.trim()).toBe("&");
    expect(second.cells[5].startsWith("---")).toBe(true);
  });

  it("sounds in the drill's own tuning", () => {
    expect(drillMidi(drillById("hr-chug")!, 0, 0)).toBe(39);
    expect(drillMidi(drillById("ar-dropd")!, 0, 0)).toBe(38);
    expect(drillStringLabels(drillById("ar-dropd")!)).toEqual(["E", "B", "G", "D", "A", "D"]);
  });

  it("plays true octaves and power chords", () => {
    for (const e of drillById("ar-octaves")!.events) {
      const d = drillById("ar-octaves")!;
      expect(drillMidi(d, ...e.notes[1]) - drillMidi(d, ...e.notes[0])).toBe(12);
    }
    for (const id of ["hr-chug", "ar-dropd", "ar-anthem"]) {
      const d = drillById(id)!;
      for (const e of d.events.filter((ev) => ev.notes.length === 3)) {
        const [a, b, c] = e.notes.map(([s, f]) => drillMidi(d, s, f));
        expect([b - a, c - a]).toEqual([7, 12]);
      }
    }
  });

  it("climbs the tempo ladder and stops at the goal", () => {
    expect(nextTempo(70, 100)).toBe(74);
    expect(nextTempo(98, 100)).toBe(100);
    expect(nextTempo(110, 100)).toBe(110);
  });
});
