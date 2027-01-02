import { recipeById } from "../data/recipes";
import { migrateGroceryKey } from "./grocery";
import { BUILTIN_STORES, DEFAULT_FAVOURITES } from "./stores";
import { normalizeProteins } from "./protein";
import { isValidISODate, isValidTime, weekdayOf } from "./time";
import {
  CUISINES,
  DEFAULT_PREFS,
  MAX_SERVINGS,
  STORE_VERSION,
  type AppStore,
  type CookedEntry,
  type Cuisine,
  type DayPlan,
  type Preferences,
  type SavedStore,
  type TextSize,
  type ThemePref,
} from "./types";

export const STORAGE_KEY = "cook-by-eight-v1";
export const BACKUP_KEY = "cook-by-eight-v1-backup";

const CUISINE_IDS = new Set<string>(CUISINES.map((c) => c.id));
const THEMES: ThemePref[] = ["light", "dark", "system"];
const SIZES: TextSize[] = ["small", "medium", "large", "xlarge"];

type Loose = Record<string, unknown>;

function isObject(value: unknown): value is Loose {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function isWeekday(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6;
}

function weekdays(value: unknown, fallback: number[]): number[] {
  return Array.isArray(value) ? [...new Set(value.filter(isWeekday))] : [...fallback];
}

function servings(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.min(16, Math.round(value)) : fallback;
}

function time(value: unknown, fallback: string): string {
  return isValidTime(value) ? value : fallback;
}

function clonePrefs(prefs: Preferences): Preferences {
  return {
    ...prefs,
    cuisines: [...prefs.cuisines],
    proteins: normalizeProteins(prefs.proteins),
    cookingDays: [...prefs.cookingDays],
    workDays: [...prefs.workDays],
    dislikes: [...prefs.dislikes],
  };
}

export function emptyStore(): AppStore {
  return {
    version: STORE_VERSION,
    prefs: null,
    lastPrefs: clonePrefs(DEFAULT_PREFS),
    plan: [],
    history: [],
    groceryChecked: {},
    pantryHave: {},
    store: "loblaws",
    stores: [],
    favouriteStoreIds: [...DEFAULT_FAVOURITES],
    defaultStoreId: "loblaws",
    shopView: "aisles",
    onboarded: false,
    theme: "dark",
    textSize: "medium",
  };
}

function migratePrefs(raw: unknown, legacy: boolean): Preferences {
  const p = isObject(raw) ? raw : {};
  const d = DEFAULT_PREFS;
  const scope = p.scope === "today" ? "today" : "week";
  let cookingDays = weekdays(p.cookingDays, d.cookingDays);
  // Earlier versions overwrote the week's cooking days when planning "just today".
  if (cookingDays.length === 0 || (legacy && scope === "today" && cookingDays.length === 1)) cookingDays = [...d.cookingDays];
  return {
    ...p,
    scope,
    cuisines: Array.isArray(p.cuisines) ? (strings(p.cuisines).filter((c) => CUISINE_IDS.has(c)) as Cuisine[]) : [...d.cuisines],
    proteins: normalizeProteins(p.proteins),
    servings: Math.min(MAX_SERVINGS, servings(p.servings, d.servings)),
    cookingDays,
    dislikes: strings(p.dislikes),
    workHomeTime: time(p.workHomeTime, d.workHomeTime),
    offHomeTime: time(p.offHomeTime, d.offHomeTime),
    workDays: weekdays(p.workDays, d.workDays),
    shopDay: isWeekday(p.shopDay) ? p.shopDay : d.shopDay,
    shopTime: time(p.shopTime, d.shopTime),
    dinnerTime: time(p.dinnerTime, d.dinnerTime),
  };
}

function migratePlan(raw: unknown, fallbackServings: number): DayPlan[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const plan: DayPlan[] = [];
  for (const d of raw) {
    if (!isObject(d) || !isValidISODate(d.date) || typeof d.recipeId !== "string" || seen.has(d.date)) continue;
    seen.add(d.date);
    plan.push({
      ...d,
      date: d.date,
      weekday: weekdayOf(d.date),
      recipeId: d.recipeId,
      locked: Boolean(d.locked),
      cooked: Boolean(d.cooked),
      servings: servings(d.servings, fallbackServings),
    });
  }
  return plan.sort((a, b) => a.date.localeCompare(b.date));
}

function migrateFlags(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!isObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const next = migrateGroceryKey(key);
    out[next] = Boolean(out[next] || value);
  }
  return out;
}

function migrateHistory(raw: unknown, plan: DayPlan[]): CookedEntry[] {
  const entries: CookedEntry[] = Array.isArray(raw)
    ? raw.filter((h): h is CookedEntry => isObject(h) && typeof h.recipeId === "string" && isValidISODate(h.date))
    : [];
  const dates = new Set(entries.map((h) => h.date));
  for (const d of plan) {
    if (d.cooked && !dates.has(d.date) && recipeById(d.recipeId)) entries.push({ recipeId: d.recipeId, date: d.date });
  }
  return entries.sort((a, b) => a.date.localeCompare(b.date)).slice(-60);
}

export function migrateStore(input: Partial<AppStore> & { store?: string }): AppStore {
  const base = emptyStore();
  if (!isObject(input)) return base;
  const parsed = input as Loose;
  const legacy = parsed.version !== STORE_VERSION;

  const custom: SavedStore[] = Array.isArray(parsed.stores)
    ? parsed.stores.filter((s): s is SavedStore => isObject(s) && typeof s.id === "string" && Boolean(s.id) && typeof s.name === "string" && Boolean(s.name))
    : [];
  const known = new Set([...BUILTIN_STORES, ...custom].map((s) => s.id));
  const pick = (v: unknown) => (typeof v === "string" && known.has(v) ? v : undefined);
  const store = pick(parsed.store) ?? pick(parsed.defaultStoreId) ?? "loblaws";
  const defaultStoreId = pick(parsed.defaultStoreId) ?? store;

  const favourites = Array.isArray(parsed.favouriteStoreIds) ? [...new Set(strings(parsed.favouriteStoreIds))] : [...DEFAULT_FAVOURITES];
  if (!Array.isArray(parsed.favouriteStoreIds) && !favourites.includes(store)) favourites.unshift(store);

  const lastPrefs = migratePrefs(parsed.lastPrefs ?? parsed.prefs, legacy);
  const prefs = isObject(parsed.prefs) ? migratePrefs(parsed.prefs, legacy) : null;
  const plan = migratePlan(parsed.plan, (prefs ?? lastPrefs).servings);

  return {
    ...base,
    ...parsed,
    version: STORE_VERSION,
    lastPrefs,
    prefs,
    plan,
    history: migrateHistory(parsed.history, plan),
    groceryChecked: migrateFlags(parsed.groceryChecked),
    pantryHave: migrateFlags(parsed.pantryHave),
    store,
    stores: custom,
    favouriteStoreIds: favourites,
    defaultStoreId,
    shopView: parsed.shopView === "list" ? "list" : "aisles",
    onboarded: Boolean(parsed.onboarded || plan.length > 0 || prefs),
    theme: THEMES.includes(parsed.theme as ThemePref) ? (parsed.theme as ThemePref) : "dark",
    textSize: SIZES.includes(parsed.textSize as TextSize) ? (parsed.textSize as TextSize) : "medium",
  };
}

function backUp(raw: string) {
  try {
    if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, raw);
  } catch {
    /* storage full or blocked */
  }
}

export function loadStore(): AppStore {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<AppStore>;
    // Keep one untouched copy of pre-migration data.
    if (!isObject(parsed) || parsed.version !== STORE_VERSION) backUp(raw);
    return migrateStore(parsed);
  } catch {
    if (raw) backUp(raw);
    return emptyStore();
  }
}

/** Returns false when the browser refuses to save (private mode, full storage). */
export function saveStore(store: AppStore): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function rememberPrefs(store: AppStore, prefs: Preferences): AppStore {
  return { ...store, prefs: clonePrefs(prefs), lastPrefs: clonePrefs(prefs), onboarded: true };
}
