import type { RangeId, Spelling } from "../music/theory";

const KEY = "fretboard-trainer.studio.v1";

export type ThemePref = "system" | "dark" | "light";
export type TextSizePref = "small" | "default" | "large" | "xlarge";
export type OrientationPref = "auto" | "horizontal" | "vertical";

export const TEXT_SIZES: { id: TextSizePref; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "default", label: "Default" },
  { id: "large", label: "Large" },
  { id: "xlarge", label: "Extra large" },
];

export type SessionRecord = {
  id: string;
  at: number;
  mode: "quiz" | "reverse" | "practice";
  asked: number;
  right: number;
  bestStreak: number;
  seconds: number;
};

export type Prefs = {
  theme: ThemePref;
  textSize: TextSizePref;
  spelling: Spelling;
  sound: boolean;
  haptics: boolean;
  orientation: OrientationPref;
  showNotes: "all" | "natural" | "none";
  strings: boolean[];
  range: RangeId;
  dailyGoalMin: number;
  metroBpm: number;
  metroMeter: number;
  metroAccent: boolean;
  metroVolume: number;
  noteVolume: number;
};

export type Store = {
  prefs: Prefs;
  sessions: SessionRecord[];
  mastery: number[]; // 96 cells: correct counts packed as asked*1000+right? keep two arrays
  asked: number[];
  right: number[];
  misses: number[];
  bestStreak: number;
  bestAccuracy: number;
  totalSeconds: number;
  days: Record<string, number>;
  lastPractice: { dest: string; trainMode: "quiz" | "reverse" } | null;
};

export const defaultPrefs: Prefs = {
  theme: "system",
  textSize: "default",
  spelling: "sharps",
  sound: true,
  haptics: true,
  orientation: "auto",
  showNotes: "all",
  strings: [true, true, true, true, true, true],
  range: "0-15",
  dailyGoalMin: 20,
  metroBpm: 70,
  metroMeter: 4,
  metroAccent: true,
  metroVolume: 0.7,
  noteVolume: 0.9,
};

function emptyStore(): Store {
  return {
    prefs: { ...defaultPrefs, strings: [...defaultPrefs.strings] },
    sessions: [],
    mastery: Array(96).fill(0),
    asked: Array(96).fill(0),
    right: Array(96).fill(0),
    misses: Array(96).fill(0),
    bestStreak: 0,
    bestAccuracy: 0,
    totalSeconds: 0,
    days: {},
    lastPractice: null,
  };
}

export function normalizeTextSize(value: unknown): TextSizePref {
  return TEXT_SIZES.some((item) => item.id === value) ? (value as TextSizePref) : "default";
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<Store>;
    const base = emptyStore();
    return {
      ...base,
      ...parsed,
      prefs: {
        ...base.prefs,
        ...(parsed.prefs || {}),
        strings: parsed.prefs?.strings?.slice() || base.prefs.strings,
        textSize: normalizeTextSize(parsed.prefs?.textSize),
      },
      asked: parsed.asked?.length === 96 ? parsed.asked : base.asked,
      right: parsed.right?.length === 96 ? parsed.right : base.right,
      misses: parsed.misses?.length === 96 ? parsed.misses : base.misses,
      sessions: parsed.sessions || [],
      days: parsed.days || {},
    };
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: Store) {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function cellIndex(s: number, f: number) {
  return s * 16 + f;
}

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function masteryPercent(store: Store): number {
  let known = 0;
  for (let i = 0; i < 96; i++) {
    if (store.asked[i] >= 2 && store.right[i] / store.asked[i] >= 0.8) known++;
  }
  return Math.round((known / 96) * 100);
}

export function weakestCells(store: Store, limit = 3): { s: number; f: number; acc: number }[] {
  const rows = [];
  for (let s = 0; s < 6; s++) {
    for (let f = 0; f <= 15; f++) {
      const i = cellIndex(s, f);
      if (store.asked[i] < 1) continue;
      const acc = store.right[i] / store.asked[i];
      if (acc >= 1) continue;
      rows.push({ s, f, acc });
    }
  }
  rows.sort((a, b) => a.acc - b.acc || store.misses[cellIndex(b.s, b.f)] - store.misses[cellIndex(a.s, a.f)]);
  return rows.slice(0, limit);
}

export function currentStreakDays(store: Store): number {
  let streak = 0;
  const d = new Date();
  for (;;) {
    const key = todayKey(d);
    if ((store.days[key] || 0) <= 0) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
