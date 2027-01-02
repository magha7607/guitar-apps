import { RANGE_IDS, type RangeId, type Spelling } from "../music/theory";

/** The key stays the same so an older cached copy of the app can still read progress. */
export const STORE_KEY = "fretboard-trainer.studio.v1";
export const BACKUP_KEY = "fretboard-trainer.studio.unreadable";
export const STORE_VERSION = 2;

export type ThemePref = "system" | "dark" | "light";
export type TextSizePref = "small" | "default" | "large" | "xlarge";
export type OrientationPref = "auto" | "horizontal" | "vertical";

export const TEXT_SIZES: { id: TextSizePref; label: string }[] = [
  { id: "small", label: "Small" },
  { id: "default", label: "Default" },
  { id: "large", label: "Large" },
  { id: "xlarge", label: "Extra large" },
];

export type TrainMode = "quiz" | "reverse" | "interval" | "play";
export const TRAIN_MODES: { id: TrainMode; label: string }[] = [
  { id: "quiz", label: "Name the note" },
  { id: "reverse", label: "Find the fret" },
  { id: "interval", label: "Intervals" },
  { id: "play", label: "Play it" },
];

export function modeLabel(mode: SessionRecord["mode"]): string {
  return TRAIN_MODES.find((m) => m.id === mode)?.label ?? "Practice";
}

export type SongStatus = "learning" | "learned";

export type SessionRecord = {
  id: string;
  at: number;
  mode: TrainMode | "practice";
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
  /** Explore and Train show the notes sounding in half-step-down tuning. */
  halfStepDown: boolean;
  autoAdvance: boolean;
  metroSubdivision: number;
  trainerOn: boolean;
  trainerStep: number;
  trainerBars: number;
  trainerTarget: number;
};

export type Store = {
  version?: number;
  songs?: Record<string, SongStatus>;
  /** Best clean tempo per tab or drill id. */
  tempos?: Record<string, number>;
  prefs: Prefs;
  sessions: SessionRecord[];
  mastery: number[]; // Unused legacy field, kept so older copies can read the data.
  asked: number[];
  right: number[];
  misses: number[];
  bestStreak: number;
  bestAccuracy: number;
  totalSeconds: number;
  days: Record<string, number>;
  lastPractice: { dest: string; trainMode: TrainMode; lesson?: string } | null;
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
  halfStepDown: false,
  autoAdvance: false,
  metroSubdivision: 1,
  trainerOn: false,
  trainerStep: 5,
  trainerBars: 4,
  trainerTarget: 120,
};

export function emptyStore(): Store {
  return {
    version: STORE_VERSION,
    songs: {},
    tempos: {},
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

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, lo = 0, hi = Number.MAX_SAFE_INTEGER) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const oneOf = <T,>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);
const MODE_IDS = TRAIN_MODES.map((m) => m.id);

function cells(v: unknown): number[] {
  return Array.isArray(v) && v.length === 96 ? v.map((n) => num(n, 0)) : Array(96).fill(0);
}

function migratePrefs(raw: unknown): Prefs {
  const p = isBag(raw) ? raw : {};
  const d = defaultPrefs;
  const strings = Array.isArray(p.strings) && p.strings.length === 6 ? p.strings.map((v) => v !== false) : d.strings.slice();
  return {
    ...p,
    theme: oneOf<ThemePref>(p.theme, ["system", "dark", "light"], d.theme),
    textSize: normalizeTextSize(p.textSize),
    spelling: oneOf<Spelling>(p.spelling, ["sharps", "both"], d.spelling),
    sound: bool(p.sound, d.sound),
    haptics: bool(p.haptics, d.haptics),
    orientation: oneOf<OrientationPref>(p.orientation, ["auto", "horizontal", "vertical"], d.orientation),
    showNotes: oneOf<Prefs["showNotes"]>(p.showNotes, ["all", "natural", "none"], d.showNotes),
    strings: strings.some(Boolean) ? strings : d.strings.slice(),
    range: oneOf(p.range, RANGE_IDS, d.range),
    dailyGoalMin: num(p.dailyGoalMin, d.dailyGoalMin, 1, 600),
    metroBpm: Math.round(num(p.metroBpm, d.metroBpm, 40, 240)),
    metroMeter: oneOf(p.metroMeter, [2, 3, 4, 5, 6, 7], d.metroMeter),
    metroAccent: bool(p.metroAccent, d.metroAccent),
    metroVolume: num(p.metroVolume, d.metroVolume, 0, 1),
    noteVolume: num(p.noteVolume, d.noteVolume, 0, 1),
    halfStepDown: bool(p.halfStepDown, d.halfStepDown),
    autoAdvance: bool(p.autoAdvance, d.autoAdvance),
    metroSubdivision: oneOf(p.metroSubdivision, [1, 2, 3, 4], d.metroSubdivision),
    trainerOn: bool(p.trainerOn, d.trainerOn),
    trainerStep: Math.round(num(p.trainerStep, d.trainerStep, 1, 20)),
    trainerBars: Math.round(num(p.trainerBars, d.trainerBars, 1, 32)),
    trainerTarget: Math.round(num(p.trainerTarget, d.trainerTarget, 40, 240)),
  };
}

function numberMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (isBag(v)) for (const [k, n] of Object.entries(v)) if (typeof n === "number" && Number.isFinite(n) && n >= 0) out[k] = n;
  return out;
}

/** Upgrades any saved shape to the current one. Valid data and unknown fields are kept. */
export function migrateStore(raw: unknown): Store {
  if (!isBag(raw)) return emptyStore();
  const sessions: SessionRecord[] = (Array.isArray(raw.sessions) ? raw.sessions : []).filter(isBag).map((s, i) => ({
    ...s,
    id: typeof s.id === "string" ? s.id : String(s.id ?? `legacy-${i}`),
    at: num(s.at, 0),
    mode: oneOf<SessionRecord["mode"]>(s.mode, [...MODE_IDS, "practice"], "quiz"),
    asked: num(s.asked, 0),
    right: num(s.right, 0),
    bestStreak: num(s.bestStreak, 0),
    seconds: num(s.seconds, 0),
  }));
  const songs: Record<string, SongStatus> = {};
  if (isBag(raw.songs)) for (const [k, v] of Object.entries(raw.songs)) if (v === "learning" || v === "learned") songs[k] = v;
  const last = isBag(raw.lastPractice) && typeof raw.lastPractice.dest === "string" ? raw.lastPractice : null;
  return {
    ...raw,
    version: Math.max(STORE_VERSION, num(raw.version, 1)),
    prefs: migratePrefs(raw.prefs),
    sessions,
    mastery: cells(raw.mastery),
    asked: cells(raw.asked),
    right: cells(raw.right),
    misses: cells(raw.misses),
    bestStreak: num(raw.bestStreak, 0),
    bestAccuracy: num(raw.bestAccuracy, 0, 0, 1),
    totalSeconds: num(raw.totalSeconds, 0),
    days: numberMap(raw.days),
    songs,
    tempos: numberMap(raw.tempos),
    lastPractice: last
      ? {
          dest: last.dest as string,
          trainMode: oneOf(last.trainMode, MODE_IDS, "quiz"),
          ...(typeof last.lesson === "string" ? { lesson: last.lesson } : {}),
        }
      : null,
  };
}

export function loadStore(): Store {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed: unknown = JSON.parse(raw);
    if (!isBag(parsed)) throw new Error("unexpected shape");
    return migrateStore(parsed);
  } catch {
    // Keep unreadable data aside so the next save cannot destroy it.
    try {
      if (raw) localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      // Storage is unavailable.
    }
    return emptyStore();
  }
}

/** Returns false when the browser refuses to save, for example in private mode. */
export function saveStore(store: Store): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function withPrefs(store: Store, patch: Partial<Prefs>): Store {
  return { ...store, prefs: { ...store.prefs, ...patch } };
}

export function recordAnswer(store: Store, idx: number, correct: boolean, streak: number, mode: TrainMode): Store {
  const asked = store.asked.slice();
  const right = store.right.slice();
  const misses = store.misses.slice();
  asked[idx] += 1;
  if (correct) {
    right[idx] += 1;
    // A correct answer eases the extra weight a missed spot carries.
    if (misses[idx] > 0) misses[idx] -= 1;
  } else misses[idx] += 1;
  return {
    ...store,
    asked,
    right,
    misses,
    bestStreak: Math.max(store.bestStreak, streak),
    lastPractice: { ...store.lastPractice, dest: "train", trainMode: mode },
  };
}

export function recordSession(store: Store, session: SessionRecord): Store {
  if (session.asked <= 0) return store;
  return {
    ...store,
    bestAccuracy: Math.max(store.bestAccuracy, session.right / session.asked),
    sessions: [session, ...store.sessions].slice(0, 40),
  };
}

export function addPracticeTime(store: Store, seconds: number, day = todayKey()): Store {
  return { ...store, totalSeconds: store.totalSeconds + seconds, days: { ...store.days, [day]: (store.days[day] || 0) + seconds } };
}

export function exportStore(store: Store): string {
  return JSON.stringify({ app: "fretboard-trainer", exportedAt: new Date().toISOString(), store }, null, 2);
}

/** Parses a backup file. Returns null when it is not Fretboard Trainer progress. */
export function importStore(text: string): Store | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isBag(parsed)) return null;
    const body = parsed.app === "fretboard-trainer" ? parsed.store : parsed;
    if (!isBag(body) || !Array.isArray(body.asked) || body.asked.length !== 96 || !Array.isArray(body.right)) return null;
    return migrateStore(body);
  } catch {
    return null;
  }
}

/** Minutes practiced on each of the last `count` days, oldest first. */
export function recentDays(store: Store, count = 7, now = new Date()): { key: string; date: Date; minutes: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (count - 1 - i));
    const key = todayKey(date);
    return { key, date, minutes: Math.round((store.days[key] || 0) / 60) };
  });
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

/** Consecutive practice days. A streak survives until the end of the day after the last session. */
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
