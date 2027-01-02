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
  const slash = raw.indexOf("/");
  const head = slash < 0 ? raw : raw.slice(0, slash);
  const dest: Dest = (NAV as readonly string[]).includes(head) || head === "metronome" ? (head as Dest) : "explore";
  let param: string | null = null;
  if (slash >= 0 && dest === head) {
    try {
      param = decodeURIComponent(raw.slice(slash + 1)) || null;
    } catch {
      param = null;
    }
  }
  return { dest, param };
}

export function hrefFor(dest: Dest, param?: string): string {
  return param ? `#/${dest}/${encodeURIComponent(param)}` : `#/${dest}`;
}
