import { describe, expect, it } from "vitest";
import { CHORDS, chordForName, chordProblems, chordsInText, soundingMidis } from "../src/music/chords";
import { CIRCLE, PROGRESSIONS, SOLOS, chordFor, diatonicChords, isChordStart, keysFor, notePc, realize, scalePcs, soloFor, soloTab, transposeSolo } from "../src/music/circle";
import { degreeOf, fullNeck, keyById, keysFor as scaleKeys, licksFor, positionsFor, scalePcs as pcs, upAndDown, type ScaleKind } from "../src/music/pentatonic";
import { OPEN_MIDI, RANGE_IDS, SHARPS, boundsOf, pcOf } from "../src/music/theory";
import { PlayedNoteGate, focusWindow, intervalCorrect, pcFromKey, pickIntervalQuestion, soundingLabel, soundingPc, stringName } from "../src/music/training";
import { isTuningId } from "../src/music/tunings";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM } from "../src/tabs/content";
import { STUDIES, parseTab, studyTab } from "../src/tabs/studies";
import { seeded } from "./signals";

const shape = (notes: { s: number; f: number }[]) => [0, 1, 2, 3, 4, 5].map((s) => notes.filter((n) => n.s === s).map((n) => n.f));

describe("pentatonic boxes", () => {
  it("matches the standard A minor boxes", () => {
    const boxes = positionsFor(keyById("minor", "A"), "minor");
    expect(shape(boxes[0].notes)).toEqual([[5, 8], [5, 7], [5, 7], [5, 7], [5, 8], [5, 8]]);
    expect(shape(boxes[1].notes)).toEqual([[8, 10], [7, 10], [7, 10], [7, 9], [8, 10], [8, 10]]);
    expect(shape(boxes[4].notes)).toEqual([[3, 5], [3, 5], [2, 5], [2, 5], [3, 5], [3, 5]]);
    expect(shape(positionsFor(keyById("major", "C"), "major")[0].notes)).toEqual(shape(boxes[0].notes));
  });

  it("builds playable, strictly ascending boxes in every key", () => {
    for (const kind of ["minor", "major", "blues"] as ScaleKind[]) {
      for (const key of scaleKeys(kind)) {
        const allowed = pcs(key.rootPc, kind);
        for (const box of positionsFor(key, kind)) {
          const label = `${key.id} ${kind} ${box.id}`;
          const frets = box.notes.map((n) => n.f);
          expect(Math.min(...frets), label).toBeGreaterThanOrEqual(0);
          expect(Math.max(...frets), label).toBeLessThanOrEqual(15);
          expect(Math.max(...frets) - Math.min(...frets), label).toBeLessThanOrEqual(5);
          box.notes.forEach((n, i) => {
            expect(allowed, label).toContain(n.pc);
            if (i) expect(n.midi, label).toBeGreaterThan(box.notes[i - 1].midi);
            expect(n.f === 0 ? n.finger === 0 : n.finger >= 1 && n.finger <= 4, label).toBe(true);
          });
          if (kind === "blues") expect(box.notes.some((n) => n.blue), label).toBe(true);
          for (const lick of licksFor(box)) for (const e of lick.events) expect(allowed, `${label} ${lick.id}`).toContain(pcOf(e.s, e.f));
        }
      }
    }
  });

  it("maps the whole neck, degrees, and loops", () => {
    const key = keyById("minor", "A");
    expect(fullNeck(key, "minor").notes.every((n) => [9, 0, 2, 4, 7].includes(n.pc))).toBe(true);
    expect(degreeOf(0, 9)).toBe("b3");
    const loop = upAndDown(positionsFor(key, "minor")[0]);
    expect(loop).toHaveLength(23);
    expect(loop[0]).toEqual(loop[22]);
  });
});

describe("generated chords", () => {
  it("builds a valid voicing with the root in the bass for every root", () => {
    SHARPS.forEach((root, pc) => {
      for (const q of ["", "m", "7", "dim", "5"]) {
        const chord = chordForName(root + q);
        expect(chord, root + q).not.toBeNull();
        expect(chordProblems(chord!), root + q).toEqual([]);
        expect(Math.min(...soundingMidis(chord!)) % 12, root + q).toBe(pc);
      }
    });
  });

  it("has unique library ids and rejects nonsense", () => {
    expect(new Set(CHORDS.map((c) => c.id)).size).toBe(CHORDS.length);
    expect(chordForName("H7")).toBeNull();
    expect(chordForName("")).toBeNull();
  });

  it("finds chord names in text", () => {
    expect(chordsInText("G, D, Am, C shapes")).toEqual(["G", "D", "Am", "C"]);
    expect(chordsInText("E5 C5, E5 and F#m")).toEqual(["E5", "C5", "F#m"]);
    expect(chordsInText("Every Bend")).toEqual([]);
  });
});

describe("rock progressions", () => {
  it("spells borrowed chords", () => {
    expect(["I", "bVII", "IV"].map((r) => chordFor("D", "major", r))).toEqual(["D", "C", "G"]);
    expect(["I", "bIII", "IV"].map((r) => chordFor("A", "major", r))).toEqual(["A", "C", "D"]);
    expect(["i", "VI", "III", "VII"].map((r) => chordFor("Em", "minor", r))).toEqual(["Em", "C", "G", "D"]);
  });

  it("has a voicing for every chord in every key", () => {
    for (const k of CIRCLE) for (const c of diatonicChords(k.major)) expect(chordForName(c.name), c.name).not.toBeNull();
    for (const p of PROGRESSIONS) {
      expect(PATTERNS.some((x) => x.id === p.pattern), p.id).toBe(true);
      expect(SOLOS.some((s) => s.progressionId === p.id), p.id).toBe(true);
      for (const key of keysFor(p.mode)) for (const c of realize(p, key)) expect(chordForName(c.name), `${p.id} ${key} ${c.name}`).not.toBeNull();
    }
  });

  it("keeps transposed solos in scale and on the neck", () => {
    for (const p of PROGRESSIONS) {
      const solo = soloFor(p.id);
      for (const key of keysFor(p.mode)) {
        const allowed = scalePcs(key, solo.scale);
        for (const n of transposeSolo(solo, p.defaultKey, key, p.mode)) {
          expect(allowed, `${p.id} ${key}`).toContain(notePc(n));
          expect(n.f >= 0 && n.f <= 15, `${p.id} ${key} fret ${n.f}`).toBe(true);
        }
      }
      expect(new Set(soloTab(solo).map((l) => l.length)).size).toBe(1);
    }
  });

  it("finds chord starts across multi-bar chords", () => {
    const steps = [{ bars: 2 }, { bars: 1 }];
    expect([0, 4, 8, 12].map((b) => isChordStart(steps, b))).toEqual([true, false, true, true]);
  });
});

describe("tabs content", () => {
  it("links every band song to a real tuning, scale, and chords", () => {
    for (const song of [...PEARL_JAM, ...GUNS_N_ROSES]) {
      expect(isTuningId(song.tuningId), song.title).toBe(true);
      expect(scaleKeys(song.scale.kind).some((k) => k.id === song.scale.key), song.title).toBe(true);
      expect(chordsInText(song.chords).length, song.title).toBeGreaterThan(1);
      expect(["Beginner", "Intermediate", "Advanced"]).toContain(song.difficulty);
    }
  });

  it("keeps patterns and campfire songs consistent", () => {
    for (const p of PATTERNS) expect(p.strokes.length, p.id).toBe(p.counts.length);
    for (const song of CAMPFIRE) {
      expect(PATTERNS.some((p) => p.id === song.patternId), song.id).toBe(true);
      expect(parseTab(song.intro).length, song.id).toBeGreaterThan(0);
    }
  });

  it("renders studies as aligned tab that reads back", () => {
    for (const study of STUDIES) {
      expect(study.goal).toBeGreaterThan(study.bpm);
      let count = 0;
      for (const block of studyTab(study).split("\n\n")) {
        const lines = block.split("\n");
        expect(new Set(lines.map((l) => l.length)).size).toBe(1);
        count += parseTab(lines).length;
      }
      expect(count, study.id).toBe(study.notes.length);
    }
  });

  it("keeps the octave study in true octaves", () => {
    const notes = STUDIES.find((s) => s.id === "octave-climb")!.notes;
    for (let i = 0; i < notes.length; i += 2) expect(OPEN_MIDI[notes[i + 1].s] + notes[i + 1].f - OPEN_MIDI[notes[i].s] - notes[i].f).toBe(12);
  });
});

describe("training helpers", () => {
  it("names notes in half-step-down tuning", () => {
    expect(soundingLabel(soundingPc(0, 0, -1), "sharps", -1)).toBe("Eb");
    expect(soundingLabel(soundingPc(1, 3, -1), "sharps", -1)).toBe("B");
    expect(stringName(1, -1)).toBe("Ab");
  });

  it("always offers a reachable interval answer", () => {
    const rand = seeded(4);
    for (const range of RANGE_IDS) {
      for (const strings of [Array(6).fill(true), [false, false, false, false, false, true]]) {
        let q = null as ReturnType<typeof pickIntervalQuestion> | null;
        for (let i = 0; i < 40; i++) {
          q = pickIntervalQuestion(strings, range, q, rand);
          expect(q.answers.length).toBeGreaterThan(0);
          for (const a of q.answers) expect(intervalCorrect(q, a.s, a.f)).toBe(true);
          expect(intervalCorrect(q, q.root.s, q.root.f)).toBe(false);
        }
      }
    }
  });

  it("keeps the focus window inside the range", () => {
    for (const range of RANGE_IDS) {
      const [lo, hi] = boundsOf(range);
      for (let f = lo; f <= hi; f++) {
        for (let o = 0; o < 6; o++) {
          const w = focusWindow(f, lo, hi, 6, o);
          expect(w).toContain(f);
          expect(w[0] >= lo && w[w.length - 1] <= hi).toBe(true);
        }
      }
    }
  });

  it("maps letter keys", () => {
    expect(pcFromKey("c", false)).toBe(0);
    expect(pcFromKey("F", true)).toBe(6);
    expect(pcFromKey("Enter", false)).toBeNull();
    expect(pcFromKey("x", false)).toBeNull();
  });

  it("accepts one steady played note per question", () => {
    const gate = new PlayedNoteGate(200);
    gate.arm();
    expect(gate.push(45, 0)).toBeNull();
    expect(gate.push(45.1, 100)).toBeNull();
    expect(gate.push(45, 250)).toBe(45);
    expect(gate.push(45, 600)).toBeNull();
    gate.arm();
    expect(gate.push(45, 700)).toBeNull();
    expect(gate.push(45, 1200)).toBeNull();
    gate.push(47, 1300);
    expect(gate.push(47, 1550)).toBe(47);
  });
});
