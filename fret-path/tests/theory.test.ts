import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KEY_NAMES, QUALITIES, diatonicChords, SCALES, chordTones, degreeOf, fretWindow, intervalSpot, pentatonicBox, qualityById, scaleById, scaleSpots, spell, triadVoicing,
} from "../src/lib/harmony";
import { deck, mulberry32, withDistractors } from "../src/lib/random";
import { ladderBpm, tapTempo, clampBpm } from "../src/lib/tempo";
import { E_MINOR_PENT_BOX2, listStrings, midiAt, octaveShape, parseNoteKey, pitchClass } from "../src/lib/theory";

test("octave shapes are exactly twelve half steps from every string", () => {
  for (let s = 0; s < 4; s++) {
    for (let f = 0; f <= 12; f++) {
      const o = octaveShape(s, f);
      assert.ok(o);
      assert.equal(midiAt(o.string, o.fret) - midiAt(s, f), 12, `string ${s} fret ${f}`);
    }
  }
  assert.equal(octaveShape(4, 3), null);
});

test("note keys and string lists", () => {
  assert.deepEqual(parseNoteKey("3:12"), { string: 3, fret: 12 });
  for (const bad of ["6:1", "1:99", "x", "1:2:3", "__proto__"]) assert.equal(parseNoteKey(bad), null);
  assert.equal(listStrings([0]), "the Low E string");
  assert.equal(listStrings([1, 2, 3]), "the A, D and G strings");
});

test("spelling follows interval letters", () => {
  assert.deepEqual(chordTones("F", "major"), ["F", "A", "C"]);
  assert.deepEqual(chordTones("Bb", "major"), ["Bb", "D", "F"]);
  assert.deepEqual(chordTones("C", "minor"), ["C", "Eb", "G"]);
  assert.deepEqual(chordTones("E", "maj7"), ["E", "G#", "B", "D#"]);
  assert.equal(spell("A", 9), "F#");
  assert.equal(spell("G", 10), "F");
  assert.equal(degreeOf(9, 60), "b3");
});

test("interval spots land on the right pitch", () => {
  for (const string of [0, 1, 2]) for (let fret = 1; fret <= 12; fret++) for (let i = 1; i <= 12; i++) {
    const t = intervalSpot({ string, fret }, i);
    assert.ok(t, `${string}:${fret}+${i}`);
    assert.equal(midiAt(t.string, t.fret) - midiAt(string, fret), i);
  }
});

test("triad voicings are close, ascending and in the right inversion", () => {
  for (let pc = 0; pc < 12; pc++) for (const q of ["major", "minor"]) for (const low of [2, 3]) for (const inv of [0, 1, 2]) {
    const midis = triadVoicing(pc, q, low, inv).map((s) => midiAt(s.string, s.fret));
    const steps = qualityById(q).steps;
    assert.deepEqual(midis.map((m) => pitchClass(m - pc)), [0, 1, 2].map((i) => steps[(i + inv) % 3]));
    assert.ok(midis[0] < midis[1] && midis[1] < midis[2] && midis[2] - midis[0] < 12);
  }
});

test("pentatonic boxes contain only scale tones and ascend", () => {
  const steps = scaleById("minor-pent").steps;
  for (let pc = 0; pc < 12; pc++) for (let box = 1; box <= 5; box++) {
    const spots = pentatonicBox(pc, box);
    const midis = spots.map((s) => midiAt(s.string, s.fret));
    spots.forEach((s) => assert.ok(s.fret >= 0 && s.fret <= 15));
    midis.forEach((m, i) => {
      assert.ok(steps.includes(pitchClass(m - pc)));
      if (i > 0) assert.ok(m > midis[i - 1]);
    });
  }
  assert.deepEqual(pentatonicBox(4, 2), E_MINOR_PENT_BOX2);
});

test("scale data and fret windows are sane", () => {
  for (const s of [...SCALES, ...QUALITIES]) assert.equal(s.steps[0], 0);
  assert.equal(KEY_NAMES.length, 12);
  assert.equal(scaleSpots(0, [0], 0, 12).length, 6);
  for (const f of [0, 1, 7, 14, 15]) {
    const [a, b] = fretWindow([{ string: 0, fret: f }]);
    assert.ok(a >= 0 && a <= f && b >= f && b - a >= 4);
  }
});

test("random helpers", () => {
  const next = deck([1, 2, 3], mulberry32(5));
  const drawn = Array.from({ length: 30 }, next);
  drawn.forEach((d, i) => i > 0 && assert.notEqual(d, drawn[i - 1]));
  const c = withDistractors("a", ["a", "b", "b", "c", "d", "e"], mulberry32(1));
  assert.equal(new Set(c).size, 4);
  assert.ok(c.includes("a"));
});

test("tempo ladder and tap tempo", () => {
  const ladder = { step: 5, everyBars: 4, target: 92 };
  assert.equal(ladderBpm(80, 3, ladder), 80);
  assert.equal(ladderBpm(80, 4, ladder), 85);
  assert.equal(ladderBpm(80, 100, ladder), 92);
  assert.equal(tapTempo([0]), null);
  assert.equal(tapTempo([0, 500, 1000]), 120);
  assert.equal(clampBpm(999), 220);
});

test("diatonic chords", () => {
  assert.deepEqual(diatonicChords("G"), ["G", "Am", "Bm", "C", "D", "Em"]);
  assert.deepEqual(diatonicChords("A"), ["A", "Bm", "C#m", "D", "E", "F#m"]);
  assert.deepEqual(diatonicChords("F"), ["F", "Gm", "Am", "Bb", "C", "Dm"]);
  assert.deepEqual(diatonicChords("E"), ["E", "F#m", "G#m", "A", "B", "C#m"]);
});
