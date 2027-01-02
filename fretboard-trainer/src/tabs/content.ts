export type Stroke = "D" | "U" | "·";

export type StrumPattern = {
  id: string;
  name: string;
  meter: string;
  counts: string[];
  strokes: Stroke[];
  note: string;
};

export type SongLine = { chords: string; lyric: string };

export type CampfireSong = {
  id: string;
  title: string;
  origin: string;
  patternId: string;
  lines: SongLine[];
  intro: string[];
};

export type BandSong = {
  title: string;
  key: string;
  tuning: string;
  chords: string;
  feel: string;
  difficulty: string;
  tip: string;
  songsterr: string;
  ultimate: string;
};

function searchLinks(artist: string, title: string) {
  const query = `${artist} ${title}`;
  return {
    songsterr: `https://www.songsterr.com/?pattern=${encodeURIComponent(query)}`,
    ultimate: `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(query)}`,
  };
}

export const PATTERNS: StrumPattern[] = [
  {
    id: "campfire",
    name: "Campfire",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "·", "D", "·", "U", "U", "D", "U"],
    note: "Down, down, up, up, down, up. The first pattern most campfire songs use.",
  },
  {
    id: "folk",
    name: "Down, down-up",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "·", "D", "U", "·", "U", "D", "U"],
    note: "Down, down-up, up-down-up. Count every eighth until the hand stops thinking.",
  },
  {
    id: "straight",
    name: "All downs",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "·", "D", "·", "D", "·", "D", "·"],
    note: "Four downstrokes, one on each beat. Use this when a song feels rushed.",
  },
  {
    id: "eighths",
    name: "Straight eighths",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "U", "D", "U", "D", "U", "D", "U"],
    note: "Alternate down and up on every eighth. Keep the wrist loose.",
  },
  {
    id: "ballad",
    name: "Ballad",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "·", "D", "U", "D", "·", "D", "U"],
    note: "A slower pattern for songs that need space between the chord changes.",
  },
  {
    id: "island",
    name: "Island",
    meter: "4/4",
    counts: ["1", "&", "2", "&", "3", "&", "4", "&"],
    strokes: ["D", "·", "·", "U", "·", "U", "D", "U"],
    note: "Leave the downstroke on beat 2 silent, then catch the off-beats.",
  },
  {
    id: "waltz",
    name: "Waltz",
    meter: "3/4",
    counts: ["1", "&", "2", "&", "3", "&"],
    strokes: ["D", "·", "D", "U", "D", "U"],
    note: "Three beats. Set the metronome to 3/4 before you play along.",
  },
  {
    id: "six",
    name: "Slow 6",
    meter: "6/8",
    counts: ["1", "2", "3", "4", "5", "6"],
    strokes: ["D", "·", "·", "D", "U", "·"],
    note: "For songs that sway. Set the metronome to 6/8.",
  },
];

export const CAMPFIRE: CampfireSong[] = [
  {
    id: "rising-sun",
    title: "House of the Rising Sun",
    origin: "Traditional",
    patternId: "six",
    lines: [
      { chords: "Am  C  D  F", lyric: "There is a house in New Orleans" },
      { chords: "Am  C  E  E", lyric: "They call the Rising Sun" },
      { chords: "Am  C  D  F", lyric: "And it's been the ruin of many a poor boy" },
      { chords: "Am  E  Am  E", lyric: "And God, I know I'm one" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|------2---------|",
      "D|--2-------2-----|",
      "A|3-----------3---|",
      "E|----------------|",
    ],
  },
  {
    id: "amazing-grace",
    title: "Amazing Grace",
    origin: "John Newton, 1779",
    patternId: "waltz",
    lines: [
      { chords: "G              G7", lyric: "Amazing grace, how sweet the sound" },
      { chords: "C           G", lyric: "That saved a wretch like me" },
      { chords: "G              Em", lyric: "I once was lost, but now am found" },
      { chords: "D           G", lyric: "Was blind, but now I see" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|------------0---|",
      "D|------0---------|",
      "A|--2-------------|",
      "E|3---------3-----|",
    ],
  },
  {
    id: "oh-susanna",
    title: "Oh! Susanna",
    origin: "Stephen Foster, 1848",
    patternId: "campfire",
    lines: [
      { chords: "G", lyric: "I came from Alabama with my banjo on my knee" },
      { chords: "D7                         G", lyric: "I'm going to Louisiana, my true love for to see" },
      { chords: "G                 C", lyric: "Oh! Susanna, oh don't you cry for me" },
      { chords: "G            D7        G", lyric: "I've come from Alabama with my banjo on my knee" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|0---0---2---0---|",
      "D|----------------|",
      "A|----------------|",
      "E|----------------|",
    ],
  },
  {
    id: "home-on-the-range",
    title: "Home on the Range",
    origin: "Traditional, published 1870s",
    patternId: "waltz",
    lines: [
      { chords: "G                 C", lyric: "Oh, give me a home where the buffalo roam" },
      { chords: "D7                G", lyric: "Where the deer and the antelope play" },
      { chords: "G                 C", lyric: "Where seldom is heard a discouraging word" },
      { chords: "D7                G", lyric: "And the skies are not cloudy all day" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|------------0---|",
      "D|------0---2-----|",
      "A|--2-------------|",
      "E|3---------------|",
    ],
  },
  {
    id: "scarborough",
    title: "Scarborough Fair",
    origin: "Traditional",
    patternId: "six",
    lines: [
      { chords: "Am              G", lyric: "Are you going to Scarborough Fair?" },
      { chords: "Am           Em  Am", lyric: "Parsley, sage, rosemary, and thyme" },
      { chords: "C              G", lyric: "Remember me to one who lives there" },
      { chords: "Am     Em    Am", lyric: "She once was a true love of mine" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|------2---------|",
      "D|--2-------2-----|",
      "A|0-----------0---|",
      "E|----------------|",
    ],
  },
  {
    id: "down-in-the-valley",
    title: "Down in the Valley",
    origin: "Traditional",
    patternId: "waltz",
    lines: [
      { chords: "D                G", lyric: "Down in the valley, the valley so low" },
      { chords: "A7               D", lyric: "Hang your head over, hear the wind blow" },
      { chords: "D                G", lyric: "Hear the wind blow, dear, hear the wind blow" },
      { chords: "A7               D", lyric: "Hang your head over, hear the wind blow" },
    ],
    intro: [
      "e|----------------|",
      "B|----------3-----|",
      "G|------2---------|",
      "D|--0-------------|",
      "A|----------------|",
      "E|----------------|",
    ],
  },
  {
    id: "red-river-valley",
    title: "Red River Valley",
    origin: "Traditional",
    patternId: "waltz",
    lines: [
      { chords: "G", lyric: "From this valley they say you are going" },
      { chords: "D7              G", lyric: "We will miss your bright eyes and sweet smile" },
      { chords: "G                 C", lyric: "For they say you are taking the sunshine" },
      { chords: "D7               G", lyric: "That has brightened our pathway a while" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|0---2---4---2---|",
      "D|----------------|",
      "A|----------------|",
      "E|----------------|",
    ],
  },
  {
    id: "swing-low",
    title: "Swing Low, Sweet Chariot",
    origin: "Traditional spiritual",
    patternId: "campfire",
    lines: [
      { chords: "D                 G", lyric: "Swing low, sweet chariot" },
      { chords: "D              A7", lyric: "Coming for to carry me home" },
      { chords: "D                 G", lyric: "Swing low, sweet chariot" },
      { chords: "D     A7       D", lyric: "Coming for to carry me home" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|------2---------|",
      "D|--0-------0-----|",
      "A|----------------|",
      "E|----------------|",
    ],
  },
  {
    id: "circle",
    title: "Will the Circle Be Unbroken",
    origin: "Habershon and Gabriel, 1907",
    patternId: "campfire",
    lines: [
      { chords: "G", lyric: "Will the circle be unbroken" },
      { chords: "C              G", lyric: "By and by, Lord, by and by" },
      { chords: "G                 D7", lyric: "There's a better home a-waiting" },
      { chords: "G     D7       G", lyric: "In the sky, Lord, in the sky" },
    ],
    intro: [
      "e|----------------|",
      "B|----------------|",
      "G|0---0---2---0---|",
      "D|----------------|",
      "A|----------------|",
      "E|3---------------|",
    ],
  },
  {
    id: "shenandoah",
    title: "Shenandoah",
    origin: "Traditional",
    patternId: "six",
    lines: [
      { chords: "C                 F", lyric: "Oh, Shenandoah, I long to hear you" },
      { chords: "C        G     C", lyric: "Away, you rolling river" },
      { chords: "C                 F", lyric: "Oh, Shenandoah, I long to hear you" },
      { chords: "C    G         C", lyric: "Away, I'm bound away" },
    ],
    intro: [
      "e|----------------|",
      "B|----------1-----|",
      "G|------0---------|",
      "D|--2-------------|",
      "A|3---------------|",
      "E|----------------|",
    ],
  },
];

function band(artist: string, song: Omit<BandSong, "songsterr" | "ultimate">): BandSong {
  return { ...song, ...searchLinks(artist, song.title) };
}

export const PEARL_JAM: BandSong[] = [
  band("Pearl Jam", { title: "Black", key: "E major", tuning: "Standard", chords: "E, A, C, Em", feel: "Slow 4/4 ballad", difficulty: "Intermediate", tip: "The verse stays quiet; save the louder strum for the chorus lift." }),
  band("Pearl Jam", { title: "Alive", key: "A major", tuning: "Standard", chords: "A, C, D, G", feel: "Driving eighth-note rock", difficulty: "Intermediate", tip: "The signature part is the opening guitar figure, not the vocal melody." }),
  band("Pearl Jam", { title: "Even Flow", key: "D", tuning: "Drop D", chords: "D5, F5, G5", feel: "Syncopated rock groove", difficulty: "Advanced", tip: "Learn the main riff slowly before adding the vocal rhythm." }),
  band("Pearl Jam", { title: "Yellow Ledbetter", key: "E major", tuning: "Standard", chords: "E, B, A", feel: "Relaxed 4/4", difficulty: "Intermediate", tip: "Hold the bass note with your thumb and decorate each chord with hammer-ons and double stops." }),
  band("Pearl Jam", { title: "Jeremy", key: "A", tuning: "Drop D", chords: "A, C, D, G", feel: "Mid-tempo rock", difficulty: "Intermediate", tip: "Keep the verse tight and dry so the chorus can open up." }),
  band("Pearl Jam", { title: "Better Man", key: "D major", tuning: "Standard", chords: "D, G, F, C", feel: "Campfire 4/4", difficulty: "Beginner", tip: "Start with a light, muted strum and let it build as the song opens up." }),
  band("Pearl Jam", { title: "Daughter", key: "G major", tuning: "Open G variant (D G D G C D)", chords: "G, A, C", feel: "Gentle 4/4", difficulty: "Beginner", tip: "Start from open G and raise the second string to C. Let the open strings ring." }),
  band("Pearl Jam", { title: "Elderly Woman Behind the Counter in a Small Town", key: "D major", tuning: "Standard", chords: "D, C, G, A", feel: "Acoustic 4/4", difficulty: "Beginner", tip: "A good first full song after D, C, G, and A are comfortable." }),
  band("Pearl Jam", { title: "Last Kiss", key: "G major", tuning: "Standard", chords: "G, Em, C, D", feel: "Doo-wop 4/4", difficulty: "Beginner", tip: "The progression is the old doo-wop loop; keep every change on beat 1." }),
  band("Pearl Jam", { title: "Just Breathe", key: "C major", tuning: "Standard", chords: "C, G, Am, F", feel: "Slow ballad", difficulty: "Beginner", tip: "Use the ballad pattern and leave space after each chord." }),
];

export const GUNS_N_ROSES: BandSong[] = [
  band("Guns N' Roses", { title: "Sweet Child O' Mine", key: "Concert Db; shapes in D", tuning: "Half step down", chords: "D, C, G shapes", feel: "Mid-tempo rock", difficulty: "Intermediate", tip: "The signature part is the opening picked figure, usually learned before the chords." }),
  band("Guns N' Roses", { title: "Patience", key: "C major shapes", tuning: "Often half step down", chords: "C, G, A, D shapes", feel: "Acoustic 4/4", difficulty: "Beginner", tip: "The whistle is the hook; keep the acoustic strum light and even." }),
  band("Guns N' Roses", { title: "Knockin' on Heaven's Door", key: "Concert Gb; shapes in G", tuning: "Half step down", chords: "G, D, Am, C shapes", feel: "Slow 4/4", difficulty: "Beginner", tip: "Hold each chord for the full bar; the band version is slower than it feels." }),
  band("Guns N' Roses", { title: "November Rain", key: "C major shapes", tuning: "Often half step down live", chords: "C, Dm, F, G shapes", feel: "Piano-led ballad", difficulty: "Intermediate", tip: "Guitar mostly supports the piano; learn the chorus chords before the solo." }),
  band("Guns N' Roses", { title: "Paradise City", key: "Concert Gb; shapes in G", tuning: "Half step down", chords: "G, C, F shapes", feel: "Anthem 4/4", difficulty: "Intermediate", tip: "The chorus is a shouted downstroke pattern; keep the changes square." }),
  band("Guns N' Roses", { title: "Welcome to the Jungle", key: "Concert Eb; shapes in E", tuning: "Half step down", chords: "E5, A5, G5 and related power shapes", feel: "Fast, aggressive rock", difficulty: "Advanced", tip: "Mute hard between the riff hits; the groove is as much silence as notes." }),
  band("Guns N' Roses", { title: "Don't Cry", key: "Concert Ab minor; shapes in Am", tuning: "Half step down", chords: "Am, Dm, G, C shapes", feel: "Mid-tempo ballad", difficulty: "Intermediate", tip: "The verse guitar is sparse; do not fill every beat." }),
  band("Guns N' Roses", { title: "Civil War", key: "Concert Eb minor; shapes in Em", tuning: "Half step down", chords: "Em, G, A, C shapes", feel: "Slow build into rock", difficulty: "Advanced", tip: "Start softer than the ending; the last chorus is the loud part." }),
  band("Guns N' Roses", { title: "Used to Love Her", key: "Concert Db; shapes in D", tuning: "Half step down", chords: "D, A, G shapes", feel: "Straight 4/4", difficulty: "Beginner", tip: "A short three-chord song; good practice for clean changes in half-step tuning." }),
  band("Guns N' Roses", { title: "Estranged", key: "Concert B; shapes in C", tuning: "Half step down", chords: "C, G, Am, F shapes", feel: "Long ballad", difficulty: "Advanced", tip: "Treat it as several sections; learn the opening chord loop before the later key changes." }),
];

/** Tuner preset that matches a study note's tuning text. */
export function tuningIdFor(text: string): "standard" | "half-step" | "drop-d" | "open-g" {
  const t = text.toLowerCase();
  if (t.includes("half step")) return "half-step";
  if (t.includes("drop d")) return "drop-d";
  if (t.includes("open g")) return "open-g";
  return "standard";
}

/** Distinct chord names used in a campfire song, in order of appearance. */
export function songChords(song: CampfireSong): string[] {
  return [...new Set(song.lines.flatMap((line) => line.chords.split(/\s+/).filter(Boolean)))];
}

export function meterBeats(meter: string): number {
  if (meter === "3/4") return 3;
  if (meter === "6/8") return 6;
  return 4;
}
