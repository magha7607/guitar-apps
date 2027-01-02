import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./load.mjs";

const t = load("src/lib/theory.ts");
const { pluckTuning } = load("src/lib/audio.ts");

test("fretboard pitches match standard tuning", () => {
  assert.ok(Math.abs(t.frequencyForMidi(t.midiAt(0, 0)) - 82.41) < 0.01);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => t.noteName(t.midiAt(s, 0))), ["E", "A", "D", "G", "B", "E"]);
  assert.equal(t.noteName(t.midiAt(2, 12, -1)), "C#");
  assert.equal(t.noteLabel(t.midiAt(0, 2), "both"), "F#/Gb");
  assert.ok(t.namesMatch("Gb", t.midiAt(0, 2)));
});

test("octave shapes are exactly twelve half steps from every string", () => {
  for (let s = 0; s < 4; s++) {
    for (let f = 0; f <= 12; f++) {
      const o = t.octaveShape(s, f);
      assert.equal(t.midiAt(o.string, o.fret) - t.midiAt(s, f), 12, `${s}:${f}`);
    }
  }
});

test("answer choices are distinct pitches in one spelling", () => {
  const rand = t.mulberry32(1);
  for (let midi = 40; midi < 80; midi++) {
    for (const style of ["sharp", "flat", "both"]) {
      const choices = t.choicesFor(midi, style, rand);
      assert.equal(choices.length, 4);
      assert.ok(choices.includes(t.noteLabel(midi, style)));
      assert.equal(new Set(choices.map((c) => t.pcOf(c.split("/")[0]))).size, 4);
      if (style === "sharp") assert.ok(choices.every((c) => !c.includes("b")));
      if (style === "flat") assert.ok(choices.every((c) => !c.includes("#")));
    }
    assert.ok(t.choicesFor(64, "sharp", rand, true).every((c) => c.length === 1));
  }
});

test("pentatonic boxes and triads are correct", () => {
  assert.deepEqual(t.pentatonicBox(4, 1), t.E_MINOR_PENT_BOX1_OPEN);
  assert.deepEqual(t.pentatonicBox(4, 2), t.E_MINOR_PENT_BOX2);
  assert.deepEqual(t.pentatonicBox(9, 1).slice(0, 2).map((n) => n.fret), [5, 8]);
  for (let box = 1; box <= 5; box++) {
    for (const n of t.pentatonicBox(9, box)) {
      assert.ok(t.MINOR_PENTATONIC.includes(t.pitchClass(t.midiAt(n.string, n.fret) - 9)));
      assert.ok(n.fret >= 0 && n.fret <= 17);
    }
  }
  const c = t.topTriads(0, "major").map((x) => x.notes.map((n) => n.fret).join("-"));
  assert.ok(c.includes("5-5-3") && c.includes("9-8-8") && c.includes("12-13-12"));
  assert.deepEqual(t.powerChord(0, 3).map((n) => t.noteName(t.midiAt(n.string, n.fret))), ["G", "D", "G"]);
});

test("major scales are spelled with one of each letter", () => {
  assert.equal(t.majorScaleNames("F").join(" "), "F G A Bb C D E");
  assert.equal(t.majorScaleNames("E").join(" "), "E F# G# A B C# D#");
  assert.equal(t.majorScaleNames("Bb").join(" "), "Bb C D Eb F G A");
});

test("labels and keys", () => {
  assert.equal(t.stringName(0), "low E string");
  assert.equal(t.listStrings([1, 0]), "the low E and A strings");
  assert.deepEqual(t.parseNoteKey("3:7"), { string: 3, fret: 7 });
  assert.equal(t.parseNoteKey("8:7"), null);
  assert.match(t.landmarkHint({ string: 0, fret: 8 }), /1 fret up from fret 7 \(B\)/);
});

test("plucked notes are tuned exactly", () => {
  for (const rate of [44100, 48000]) {
    for (let midi = 39; midi < 90; midi++) {
      const f = t.frequencyForMidi(midi);
      const p = pluckTuning(rate, f);
      assert.ok(Math.abs((rate / (p.period - 0.5)) * p.rate - f) < 1e-6);
    }
  }
});
