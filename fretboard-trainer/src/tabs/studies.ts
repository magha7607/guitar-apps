/** Original practice pieces written for this app. None of them transcribe a song. */

export type StudyNote = { s: number; f: number; at: number };
export type Study = {
  id: string;
  title: string;
  style: string;
  skill: string;
  bpm: number;
  goal: number;
  tip: string;
  notes: StudyNote[];
};

/** "s:f" or "s:f+s:f" per step; "-" rests. Strings run 0 (low E) to 5. */
function seq(text: string, step: number): StudyNote[] {
  return text.trim().split(/\s+/).flatMap((token, i) =>
    token === "-" ? [] : token.split("+").map((pair) => {
      const [s, f] = pair.split(":").map(Number);
      return { s, f, at: i * step };
    }),
  );
}

export const STUDIES: Study[] = [
  {
    id: "picked-arpeggio",
    title: "Ringing arpeggios",
    style: "Hard-rock ballad",
    skill: "String skipping",
    bpm: 70,
    goal: 120,
    tip: "Hold each chord shape down for the whole bar and let every note ring. Keep the pick strokes small.",
    notes: seq("1:3 3:0 4:1 5:3 4:1 3:0 4:1 3:0  0:3 3:0 4:3 5:3 4:3 3:0 4:3 3:0  1:0 3:2 4:1 5:0 4:1 3:2 4:1 3:2  2:3 3:2 4:1 5:0 4:1 3:2 4:1 3:2", 0.5),
  },
  {
    id: "pedal-riff",
    title: "Low E pedal riff",
    style: "Sunset Strip rock",
    skill: "Palm muting",
    bpm: 80,
    goal: 130,
    tip: "Palm mute the open E and let the higher notes pop. Use downstrokes until the tempo forces alternate picking.",
    notes: seq("0:0 0:0 1:2 0:0 0:0 1:3 0:0 1:2  0:0 0:0 1:2 0:0 2:2 2:0 1:3 1:2  0:0 0:0 1:2 0:0 0:0 1:3 0:0 1:2  1:3+2:5 - 1:2+2:4 - 0:3+1:5 - 0:0 -", 0.5),
  },
  {
    id: "octave-climb",
    title: "Octave climb",
    style: "Arena rock",
    skill: "Octave shapes",
    bpm: 70,
    goal: 110,
    tip: "Fret with index and ring fingers. The underside of the index mutes the string in between.",
    notes: seq("0:5+2:7 - 0:5+2:7 0:8+2:10 - 0:8+2:10 0:7+2:9 -  1:5+3:7 - 1:5+3:7 1:7+3:9 - 1:8+3:10 - -", 0.5),
  },
  {
    id: "triplet-run",
    title: "Triplet descent",
    style: "Blues-rock lead",
    skill: "Triplets",
    bpm: 60,
    goal: 110,
    tip: "Three notes per click in A minor. Accent the first of each group and keep alternate picking strict.",
    notes: seq("5:8 5:5 4:8  5:5 4:8 4:5  4:8 4:5 3:7  4:5 3:7 3:5  3:7 3:5 2:7  3:5 2:7 2:5  2:7 2:5 1:7  2:7 - -", 1 / 3),
  },
  {
    id: "double-stops",
    title: "Soulful double stops",
    style: "Grunge ballad",
    skill: "Double stops",
    bpm: 60,
    goal: 90,
    tip: "Catch both strings with one light stroke, or use pick and middle finger together. Leave space between phrases.",
    notes: seq("3:9+4:9 - 3:9+4:10 - 3:11+4:12 - - 3:9+4:10  3:9+4:9 - - 4:9+5:9 - 4:9+5:11 - -  2:9+3:9 - 2:9+3:11 - 3:9+4:9 - 2:11+3:11 -  2:9+3:9 - - - - - - -", 0.5),
  },
  {
    id: "legato-box",
    title: "Legato box",
    style: "Grunge lead",
    skill: "Hammer-ons and pull-offs",
    bpm: 70,
    goal: 120,
    tip: "Pick only the first note on each string. Hammer up and pull off down, matching the volume of the picked note.",
    notes: seq("0:7 0:10 1:7 1:9 2:7 2:9 3:7 3:9  4:7 4:10 5:7 5:10 5:7 4:10 4:7 3:9  3:7 2:9 2:7 1:9 1:7 0:10 0:7 -", 0.5),
  },
  {
    id: "power-shift",
    title: "Power chord shifts",
    style: "90s alt rock",
    skill: "Position shifts",
    bpm: 80,
    goal: 130,
    tip: "Release pressure just before each shift but keep the fingers touching the strings. Look at the target fret early.",
    notes: seq("0:5+1:7+2:7 0:5+1:7+2:7 0:5+1:7+2:7 0:8+1:10+2:10 - 0:8+1:10+2:10 0:10+1:12+2:12 -  1:5+2:7+3:7 1:5+2:7+3:7 1:5+2:7+3:7 1:3+2:5+3:5 - 1:3+2:5+3:5 0:3+1:5+2:5 -", 0.5),
  },
];

export function studyLength(study: Study): number {
  return Math.ceil(Math.max(...study.notes.map((n) => n.at)) + 0.01);
}

/** Renders a study as ASCII tab, one bar group per line block. */
export function studyTab(study: Study, beatsPerLine = 8): string {
  const labels = ["e", "B", "G", "D", "A", "E"];
  const slots = [...new Set(study.notes.map((n) => Math.round(n.at * 12)))].sort((a, b) => a - b);
  const blocks: string[] = [];
  for (let start = 0; start < studyLength(study); start += beatsPerLine) {
    const rows = labels.map((l) => `${l}|-`);
    for (const slot of slots) {
      if (slot < start * 12 || slot >= (start + beatsPerLine) * 12) continue;
      const here = study.notes.filter((n) => Math.round(n.at * 12) === slot);
      const width = Math.max(...here.map((n) => String(n.f).length)) + 1;
      rows.forEach((_, r) => {
        const note = here.find((n) => 5 - n.s === r);
        rows[r] += (note ? String(note.f) : "").padEnd(width, "-");
      });
    }
    blocks.push(rows.map((r) => `${r}|`).join("\n"));
  }
  return blocks.join("\n\n");
}

/** Reads single-line ASCII tab (high e first) into timed notes. */
export function parseTab(lines: string[], beatsPerColumn = 0.25): StudyNote[] {
  const out: StudyNote[] = [];
  lines.forEach((line, row) => {
    const body = line.slice(line.indexOf("|") + 1);
    for (const m of body.matchAll(/\d+/g)) out.push({ s: 5 - row, f: Number(m[0]), at: (m.index ?? 0) * beatsPerColumn });
  });
  return out.sort((a, b) => a.at - b.at || a.s - b.s);
}
