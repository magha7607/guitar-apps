import { describe, expect, it } from "vitest";
import { CHORDS, CHORD_TYPES, chordForName, chordProblems, chordToneName, soundingMidis } from "../src/music/chords";
import { CIRCLE, PROGRESSIONS, chordFor, diatonicChords, keysFor, notePc, realize, scaleBoxFrets, scalePcs, soloFor, soloTab, transposeSolo } from "../src/music/circle";
import { ascendingNotes, degreeName, fullNeckNotes, keyById, keysFor as scaleKeys, licksFor, positionsFor, renderTab, roundTrip, type ScaleKind } from "../src/music/pentatonic";
import { isTuningId } from "../src/music/tunings";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM, meterBeats, songChords, tuningIdFor } from "../src/tabs/content";

describe("chords", () => {
  it("has unique ids and at least one chord per filter", () => {
    expect(new Set(CHORDS.map((c) => c.id)).size).toBe(CHORDS.length);
    for (const type of CHORD_TYPES) if (type.id !== "all") expect(CHORDS.some((c) => c.type === type.id), type.id).toBe(true);
  });

  it("builds a playable, complete shape for every chord the circle can ask for", () => {
    const names = new Set<string>();
    for (const key of CIRCLE) diatonicChords(key.major).forEach((c) => names.add(c.name));
    for (const p of PROGRESSIONS) for (const key of keysFor(p.mode)) realize(p, key).forEach((c) => names.add(c.name));
    for (const name of names) {
      const chord = chordForName(name);
      expect(chord, name).not.toBeNull();
      expect(chordProblems(chord!), name).toEqual([]);
      const heard = soundingMidis(chord!).map((m) => m % 12);
      expect(heard[0], name).toBe(chord!.tones[0]);
      expect(heard, name).toContain(chord!.tones[1]);
    }
  });

  it("spells chord tones by interval", () => {
    const spell = (name: string) => { const c = chordForName(name)!; return c.tones.map((pc) => chordToneName(c, pc)).join(" "); };
    expect(spell("C7")).toBe("C E G Bb");
    expect(spell("E")).toBe("E G# B");
    expect(spell("Bb")).toBe("Bb D F");
    expect(spell("F#m")).toBe("F# A C#");
  });
});

describe("rock progressions", () => {
  it("resolves borrowed chords", () => {
    expect(chordFor("D", "major", "bVII")).toBe("C");
    expect(chordFor("A", "major", "bIII")).toBe("C");
    expect(chordFor("E", "major", "bVI")).toBe("C");
    expect(chordFor("Db", "major", "bIII")).toBe("E");
    expect(chordFor("Em", "minor", "III")).toBe("G");
    expect(chordFor("Em", "minor", "iv")).toBe("Am");
  });

  it("keeps every solo in its scale and on the neck in every key", () => {
    for (const p of PROGRESSIONS) {
      const solo = soloFor(p.id);
      expect(solo.progressionId).toBe(p.id);
      expect(PATTERNS.some((pat) => pat.id === p.pattern)).toBe(true);
      for (const key of keysFor(p.mode)) {
        const notes = transposeSolo(solo, p.defaultKey, key, p.mode);
        const allowed = scalePcs(key, solo.scale);
        const box = scaleBoxFrets(notes);
        for (const n of notes) {
          expect(allowed, `${p.id} in ${key}`).toContain(notePc(n));
          expect(box).toContain(n.f);
        }
        expect(new Set(soloTab({ ...solo, notes }).map((row) => row.length)).size).toBe(1);
      }
    }
  });
});

describe("scales", () => {
  const kinds: ScaleKind[] = ["minor", "major", "blues"];
  it("gives open strings no finger and never repeats a pitch in a box", () => {
    for (const kind of kinds) for (const key of scaleKeys(kind)) for (const pos of positionsFor(key, kind)) {
      expect(new Set(pos.notes.map((n) => n.midi)).size).toBe(pos.notes.length);
      for (const n of pos.notes) {
        if (n.f === 0) expect(n.finger).toBe(0);
        else expect(n.finger).toBeGreaterThanOrEqual(1);
        expect(degreeName(n.pc, key.rootPc)).not.toBe("");
      }
      for (const lick of licksFor(pos)) {
        expect(lick.events.every((e) => !e.tech || e.f > 0)).toBe(true);
        expect(new Set(renderTab(lick.events).split("\n").map((r) => r.length)).size).toBe(1);
      }
    }
  });

  it("bends up to a note in the scale", () => {
    for (const kind of kinds) for (const key of scaleKeys(kind)) for (const pos of positionsFor(key, kind)) {
      const allowed = pos.notes.map((n) => n.pc);
      for (const e of licksFor(pos).flatMap((lick) => lick.events)) {
        if (e.tech !== "bend") continue;
        const from = pos.notes.find((n) => n.s === e.s && n.f === e.f)!;
        expect(allowed).toContain((from.pc + e.bend!) % 12);
      }
    }
    const box1 = licksFor(positionsFor(keyById("minor", "A"), "minor")[0])[2];
    expect(box1.events.find((e) => e.tech === "bend")).toEqual({ s: 4, f: 8, tech: "bend", bend: 2 });
  });

  it("walks up and back down", () => {
    const line = ascendingNotes(positionsFor(keyById("minor", "A"), "minor")[0]);
    const loop = roundTrip(line);
    expect(loop).toHaveLength(line.length * 2 - 2);
    expect(loop[loop.length - 1]).toBe(line[1]);
  });

  it("maps the whole neck", () => {
    const notes = fullNeckNotes(keyById("minor", "A"), "minor");
    expect(notes.filter((n) => n.s === 0).map((n) => n.f)).toEqual([0, 3, 5, 8, 10, 12, 15]);
    expect(degreeName(0, 9)).toBe("b3");
  });
});

describe("tabs", () => {
  it("links every study note to a tuner preset", () => {
    expect(tuningIdFor("Often half step down")).toBe("half-step");
    expect(tuningIdFor("Drop D")).toBe("drop-d");
    expect(tuningIdFor("Open G")).toBe("open-g");
    expect(tuningIdFor("Standard")).toBe("standard");
    for (const song of [...PEARL_JAM, ...GUNS_N_ROSES]) expect(isTuningId(tuningIdFor(song.tuning))).toBe(true);
  });

  it("finds a diagram for every campfire chord", () => {
    expect(songChords(CAMPFIRE[0])).toEqual(["Am", "C", "D", "F", "E"]);
    for (const song of CAMPFIRE) for (const name of songChords(song)) expect(chordForName(name), `${song.title}: ${name}`).not.toBeNull();
  });

  it("fits each strumming pattern to its meter", () => {
    for (const p of PATTERNS) expect(p.strokes.length).toBe(meterBeats(p.meter) * (p.meter === "6/8" ? 1 : 2));
  });
});
