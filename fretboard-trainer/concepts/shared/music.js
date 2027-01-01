/* Musical constants preserved from the current trainer. */
window.FT = window.FT || {};

FT.OPEN_MIDI = [40, 45, 50, 55, 59, 64];
FT.STRING_NAMES = ["Low E", "A", "D", "G", "B", "High E"];
FT.STRING_SHORT = ["E", "A", "D", "G", "B", "e"];
FT.SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
FT.FLATS = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
FT.NATURAL = [true, false, true, false, true, true, false, true, false, true, false, true];
FT.FRETS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
FT.MARKERS = [3, 5, 7, 9, 15];
FT.STRING_WIDTH = [5.4, 4.5, 3.7, 2.9, 2.05, 1.35];

FT.pcOf = function (s, f) {
  return (FT.OPEN_MIDI[s] + f) % 12;
};

FT.noteLabel = function (pc, spelling) {
  if (FT.NATURAL[pc]) return FT.SHARPS[pc];
  if (spelling === "flats") return FT.FLATS[pc];
  if (spelling === "both") return FT.SHARPS[pc] + "/" + FT.FLATS[pc];
  return FT.SHARPS[pc];
};

FT.freqOf = function (s, f) {
  return 440 * Math.pow(2, (FT.OPEN_MIDI[s] + f - 69) / 12);
};
