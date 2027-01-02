import { RANGE_IDS, type RangeId, type Spelling } from "../music/theory";

/** The key stays the same across schema versions so older builds can still read it. */
export const STORAGE_KEY = "fretboard-trainer.studio.v1";
/** Unreadable data is copied here before anything overwrites it. */
export const BACKUP_KEY = "fretboard-trainer.studio.backup";
export const SCHEMA_VERSION = 2;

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

export type DrillRecord = {
  /** Fastest tempo played cleanly, in BPM. */
  bestBpm: number;
  passes: number;
  lastAt: number;
};

export type Store = {
  version?: number;
  /** Rock drill results by drill id. Added in schema 2. */
  drills?: Record<string, DrillRecord>;
  prefs: Prefs;
  sessions: SessionRecord[];
  mastery: number[]; // Legacy field, kept so saved data round-trips unchanged.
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

export function emptyStore(): Store {
  return {
    version: SCHEMA_VERSION,
    drills: {},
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const num = (value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

function cells(value: unknown): number[] {
  const list = Array.isArray(value) ? value : [];
  return Array.from({ length: 96 }, (_, i) => num(list[i], 0));
}

function migratePrefs(raw: unknown): Prefs {
  const p = isRecord(raw) ? raw : {};
  const d = defaultPrefs;
  const strings = Array.isArray(p.strings) && p.strings.length === 6 ? p.strings.map((v) => v === true) : [...d.strings];
  return {
    ...p,
    theme: oneOf(p.theme, ["system", "dark", "light"] as const, d.theme),
    textSize: normalizeTextSize(p.textSize),
    spelling: oneOf(p.spelling, ["sharps", "both"] as const, d.spelling),
    sound: bool(p.sound, d.sound),
    haptics: bool(p.haptics, d.haptics),
    orientation: oneOf(p.orientation, ["auto", "horizontal", "vertical"] as const, d.orientation),
    showNotes: oneOf(p.showNotes, ["all", "natural", "none"] as const, d.showNotes),
    strings: strings.some(Boolean) ? strings : [...d.strings],
    range: oneOf(p.range, RANGE_IDS, d.range),
    dailyGoalMin: num(p.dailyGoalMin, d.dailyGoalMin, 1, 600),
    metroBpm: Math.round(num(p.metroBpm, d.metroBpm, 40, 200)),
    metroMeter: Math.round(num(p.metroMeter, d.metroMeter, 2, 6)),
    metroAccent: bool(p.metroAccent, d.metroAccent),
    metroVolume: num(p.metroVolume, d.metroVolume, 0, 1),
    noteVolume: num(p.noteVolume, d.noteVolume, 0, 1),
  };
}

function migrateSessions(raw: unknown): SessionRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((r, i) => {
    const at = num(r.at, 0);
    return {
      ...r,
      id: typeof r.id === "string" ? r.id : `${at}-${i}`,
      at,
      mode: oneOf(r.mode, ["quiz", "reverse", "practice"] as const, "quiz"),
      asked: num(r.asked, 0),
      right: num(r.right, 0),
      bestStreak: num(r.bestStreak, 0),
      seconds: num(r.seconds, 0),
    };
  });
}

function migrateDrills(raw: unknown): Record<string, DrillRecord> {
  const out: Record<string, DrillRecord> = {};
  if (!isRecord(raw)) return out;
  for (const [id, r] of Object.entries(raw)) {
    if (isRecord(r)) out[id] = { bestBpm: num(r.bestBpm, 0), passes: num(r.passes, 0), lastAt: num(r.lastAt, 0) };
  }
  return out;
}

/** Upgrades any saved shape to the current schema. Valid values and unknown fields pass through untouched. */
export function migrateStore(raw: unknown): Store {
  if (!isRecord(raw)) return emptyStore();
  const days: Record<string, number> = {};
  if (isRecord(raw.days)) for (const [day, secs] of Object.entries(raw.days)) days[day] = num(secs, 0);
  const last = isRecord(raw.lastPractice) && typeof raw.lastPractice.dest === "string"
    ? { ...raw.lastPractice, dest: raw.lastPractice.dest, trainMode: oneOf(raw.lastPractice.trainMode, ["quiz", "reverse"] as const, "quiz") }
    : null;
  return {
    ...raw,
    version: Math.max(SCHEMA_VERSION, num(raw.version, 1)),
    drills: migrateDrills(raw.drills),
    prefs: migratePrefs(raw.prefs),
    sessions: migrateSessions(raw.sessions),
    mastery: cells(raw.mastery),
    asked: cells(raw.asked),
    right: cells(raw.right),
    misses: cells(raw.misses),
    bestStreak: num(raw.bestStreak, 0),
    bestAccuracy: num(raw.bestAccuracy, 0, 0, 1),
    totalSeconds: num(raw.totalSeconds, 0),
    days,
    lastPractice: last,
  };
}

export function parseStore(raw: string): Store | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? migrateStore(parsed) : null;
  } catch {
    return null;
  }
}

export function loadStore(): Store {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return emptyStore();
  }
  if (!raw) return emptyStore();
  const store = parseStore(raw);
  if (store) return store;
  try {
    localStorage.setItem(BACKUP_KEY, raw);
  } catch {
    // Nothing more can be done without storage.
  }
  return emptyStore();
}

export function saveStore(store: Store): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function exportStore(store: Store): string {
  return JSON.stringify({ app: "fretboard-trainer", exportedAt: new Date().toISOString(), data: store }, null, 2);
}

/** Reads a backup file. Returns null when the file is not Fretboard Trainer progress. */
export function importStore(text: string): Store | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || parsed.app !== "fretboard-trainer" || !isRecord(parsed.data)) return null;
    if (!Array.isArray(parsed.data.asked) || parsed.data.asked.length !== 96) return null;
    return migrateStore(parsed.data);
  } catch {
    return null;
  }
}

export function recordAnswer(store: Store, s: number, f: number, correct: boolean, streak: number, mode: "quiz" | "reverse"): Store {
  const idx = cellIndex(s, f);
  const asked = store.asked.slice();
  const right = store.right.slice();
  const misses = store.misses.slice();
  asked[idx] += 1;
  if (correct) right[idx] += 1;
  else misses[idx] += 1;
  return {
    ...store,
    asked,
    right,
    misses,
    bestStreak: Math.max(store.bestStreak, correct ? streak : 0),
    lastPractice: { dest: "train", trainMode: mode },
  };
}

export function recordSession(store: Store, session: SessionRecord): Store {
  if (session.asked === 0) return store;
  return {
    ...store,
    bestAccuracy: Math.max(store.bestAccuracy, session.right / session.asked),
    sessions: [session, ...store.sessions].slice(0, 40),
  };
}

export function recordDrill(store: Store, id: string, bpm: number, at = Date.now()): Store {
  const prev = store.drills?.[id] ?? { bestBpm: 0, passes: 0, lastAt: 0 };
  return { ...store, drills: { ...store.drills, [id]: { bestBpm: Math.max(prev.bestBpm, bpm), passes: prev.passes + 1, lastAt: at } } };
}

export function addPracticeTime(store: Store, seconds: number, day = todayKey()): Store {
  return { ...store, totalSeconds: store.totalSeconds + seconds, days: { ...store.days, [day]: (store.days[day] || 0) + seconds } };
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

/** Consecutive practice days. A streak survives until the end of the day after the last practice. */
export function currentStreakDays(store: Store, now = new Date()): number {
  let streak = 0;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if ((store.days[todayKey(d)] || 0) <= 0) d.setDate(d.getDate() - 1);
  while ((store.days[todayKey(d)] || 0) > 0) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
