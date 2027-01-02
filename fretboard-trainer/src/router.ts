export const NAV = ["explore", "train", "practice", "tuner", "scales", "chords", "circle", "tabs", "progress"] as const;
export type Dest = (typeof NAV)[number] | "metronome";

export const NAV_LABEL: Record<Dest, string> = {
  explore: "Explore",
  train: "Train",
  practice: "Practice",
  tuner: "Tuner",
  scales: "Scales",
  chords: "Chords",
  circle: "Circle",
  tabs: "Tabs",
  progress: "Progress",
  metronome: "Metronome",
};

export type Route = { dest: Dest; param: string | null };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const cut = raw.indexOf("/");
  const head = cut < 0 ? raw : raw.slice(0, cut);
  const known = (NAV as readonly string[]).includes(head) || head === "metronome";
  if (!known) return { dest: "explore", param: null };
  let param: string | null = cut < 0 ? null : raw.slice(cut + 1) || null;
  if (param) {
    try {
      param = decodeURIComponent(param);
    } catch {
      param = null;
    }
  }
  return { dest: head as Dest, param };
}

export function hrefFor(dest: Dest, param?: string | null): string {
  return param ? `#/${dest}/${encodeURIComponent(param)}` : `#/${dest}`;
}

/** Destinations kept in the phone tab bar. The rest sit in the More sheet. */
export const TAB_NAV = ["explore", "train", "practice", "tuner"] as const;
export const MORE_NAV: { dest: Dest; hint: string }[] = [
  { dest: "scales", hint: "Pentatonic boxes and licks" },
  { dest: "chords", hint: "Shapes and power chords" },
  { dest: "circle", hint: "Keys and progressions" },
  { dest: "tabs", hint: "Strums, studies, songs" },
  { dest: "progress", hint: "Streaks and weak spots" },
  { dest: "metronome", hint: "Tempo and speed trainer" },
];
