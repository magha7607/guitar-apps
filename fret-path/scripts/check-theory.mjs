const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiAt(string, fret, offset = 0) {
  return OPEN_MIDI[string] + fret + offset;
}
function noteName(midi) {
  return SHARP[((midi % 12) + 12) % 12];
}
function freq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}

assert(Math.abs(freq(midiAt(0, 0)) - 82.41) < 0.01, "low E is 82.41 Hz");
assert(noteName(midiAt(0, 0)) === "E", "open low E");
assert(noteName(midiAt(0, 1)) === "F", "low E fret 1");
assert(noteName(midiAt(0, 3)) === "G", "low E fret 3");
assert(noteName(midiAt(0, 5)) === "A", "low E fret 5");
assert(noteName(midiAt(0, 12)) === "E", "low E fret 12");
assert(noteName(midiAt(1, 0)) === "A", "open A");
assert(noteName(midiAt(1, 2)) === "B", "A fret 2");
assert(noteName(midiAt(1, 3)) === "C", "A fret 3");
assert(noteName(midiAt(2, 0)) === "D", "open D");
assert(noteName(midiAt(3, 0)) === "G", "open G");
assert(noteName(midiAt(4, 0)) === "B", "open B");
assert(noteName(midiAt(4, 1)) === "C", "B fret 1 is C, the G-to-B shift");
assert(noteName(midiAt(5, 0)) === "E", "open high E");
assert(noteName(midiAt(2, 12, -1)) === "C#", "Sweet Child D-string fret 12 sounds C# a half step down");
assert(noteName(midiAt(4, 15, -1)) === "C#", "Sweet Child B-string fret 15 sounds C# a half step down");
assert(noteName(midiAt(3, 14, -1)) === "G#", "Sweet Child G-string fret 14 sounds G# a half step down");
assert(noteName(midiAt(3, 4, -1)) === "A#", "Jungle G-string fret 4 sounds Bb a half step down");
assert(noteName(midiAt(4, 0, -1)) === "A#", "Jungle open B sounds Bb a half step down");
assert(noteName(midiAt(1, 7)) === "E", "Alive slide on the A string lands on E");
assert(noteName(midiAt(2, 7)) === "A", "Alive D string fret 7");
assert(noteName(midiAt(2, 9)) === "B", "Alive hammer-on to the 9th fret");
assert(noteName(midiAt(1, 9)) === "F#", "Yellow Ledbetter A string fret 9");
assert(noteName(midiAt(1, 11)) === "G#", "Yellow Ledbetter hammer to fret 11");
assert(noteName(midiAt(2, 6)) === "G#", "Black E voicing, D string fret 6 is G#");
assert(noteName(midiAt(3, 4)) === "B", "Black E voicing, G string fret 4 is B");
assert(noteName(midiAt(2, 7)) === "A", "Black Aadd9, D string fret 7 is A");
assert(noteName(midiAt(3, 6)) === "C#", "Black Aadd9, G string fret 6 is C#");
assert(noteName(midiAt(0, 3)) === "G", "G5 root");
assert(noteName(midiAt(1, 5)) === "D", "G5 fifth");
assert(noteName(midiAt(1, 3)) === "C", "C5 root");
assert(noteName(midiAt(2, 5)) === "G", "C5 fifth");

console.log("theory checks passed");
