import { recipeById } from "../data/recipes";
import { sideById } from "../data/sides";
import { migrateGroceryKey } from "./grocery";
import { BUILTIN_STORES, DEFAULT_FAVOURITES } from "./stores";
import { normalizeProteins } from "./protein";
import { isValidDate, normalizeTime, weekdayOf } from "./time";
import { CUISINES, DEFAULT_PREFS, type AppStore, type Cuisine, type DayPlan, type Preferences, type SavedStore, type TextSize, type ThemePref } from "./types";

const KEY = "cook-by-eight-v1";
const BACKUP_KEY = "cook-by-eight-v1-unreadable";

const THEMES: ThemePref[] = ["light", "dark", "system"];
const TEXT_SIZES: TextSize[] = ["small", "medium", "large", "xlarge"];

export function emptyStore(): AppStore {
  return {
    prefs: null,
    lastPrefs: clonePrefs(DEFAULT_PREFS),
    plan: [],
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
    recentRecipeIds: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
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

function servingsOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.min(16, Math.round(value)) : fallback;
}

function timeOr(value: unknown, fallback: string): string {
  return normalizeTime(value) ?? fallback;
}

function clonePrefs(prefs: Partial<Preferences>): Preferences {
  const d = DEFAULT_PREFS;
  const cookingDays = weekdays(prefs.cookingDays, d.cookingDays);
  return {
    ...prefs,
    scope: prefs.scope === "today" ? "today" : "week",
    cuisines: Array.isArray(prefs.cuisines)
      ? prefs.cuisines.filter((c): c is Cuisine => CUISINES.some((known) => known.id === c))
      : [...d.cuisines],
    proteins: normalizeProteins(prefs.proteins),
    servings: servingsOr(prefs.servings, d.servings),
    cookingDays: cookingDays.length > 0 ? cookingDays : [...d.cookingDays],
    workDays: weekdays(prefs.workDays, d.workDays),
    dislikes: strings(prefs.dislikes),
    workHomeTime: timeOr(prefs.workHomeTime, d.workHomeTime),
    offHomeTime: timeOr(prefs.offHomeTime, d.offHomeTime),
    dinnerTime: timeOr(prefs.dinnerTime, d.dinnerTime),
    shopTime: timeOr(prefs.shopTime, d.shopTime),
    shopDay: isWeekday(prefs.shopDay) ? prefs.shopDay : d.shopDay,
  };
}

function migratePlan(value: unknown, fallbackServings: number): DayPlan[] {
  if (!Array.isArray(value)) return [];
  const byDate = new Map<string, DayPlan>();
  for (const raw of value) {
    if (!isRecord(raw) || !isValidDate(raw.date) || typeof raw.recipeId !== "string" || !recipeById(raw.recipeId)) continue;
    const day = raw as unknown as DayPlan;
    const clean: DayPlan = {
      ...day,
      weekday: weekdayOf(day.date),
      locked: Boolean(day.locked),
      cooked: Boolean(day.cooked),
      servings: servingsOr(day.servings, fallbackServings),
    };
    if (clean.extraServings !== undefined && !(Number.isInteger(clean.extraServings) && clean.extraServings > 0 && clean.extraServings <= 16)) {
      delete clean.extraServings;
    }
    if (clean.sideId !== undefined && !sideById(clean.sideId)) delete clean.sideId;
    byDate.set(clean.date, clean);
  }
  const plan = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  // Older versions could leave a leftover night whose source was not doubled, or the reverse.
  return plan.map((day) => {
    if (day.leftoverFrom) {
      const source = byDate.get(day.leftoverFrom);
      if (source && !source.leftoverFrom && source.recipeId === day.recipeId) return day;
      const { leftoverFrom: _drop, ...rest } = day;
      return rest;
    }
    const feeds = plan.some((other) => other.leftoverFrom === day.date && other.recipeId === day.recipeId);
    return Boolean(day.batchCook) === feeds ? day : { ...day, batchCook: feeds };
  });
}

function migrateFlags(value: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!isRecord(value)) return out;
  for (const [key, flag] of Object.entries(value)) {
    const next = migrateGroceryKey(key);
    out[next] = Boolean(out[next] || flag);
  }
  return out;
}

function migrateCustomStores(value: unknown): SavedStore[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s): s is SavedStore => isRecord(s) && typeof s.id === "string" && Boolean(s.id) && typeof s.name === "string" && Boolean(s.name.trim()))
    .map((s) => ({
      ...s,
      address: typeof s.address === "string" ? s.address : undefined,
      searchTemplate: typeof s.searchTemplate === "string" ? s.searchTemplate : undefined,
    }));
}

export function migrateStore(input: Partial<AppStore> & { store?: string }): AppStore {
  const base = emptyStore();
  if (!isRecord(input)) return base;
  const parsed = input as Partial<AppStore>;
  const custom = migrateCustomStores(parsed.stores);
  const known = (id: unknown): id is string =>
    typeof id === "string" && (BUILTIN_STORES.some((s) => s.id === id) || custom.some((s) => s.id === id));
  const defaultStoreId = known(parsed.defaultStoreId) ? parsed.defaultStoreId : known(parsed.store) ? parsed.store : "loblaws";
  const store = known(parsed.store) ? parsed.store : defaultStoreId;
  const favourites = Array.isArray(parsed.favouriteStoreIds)
    ? [...new Set(strings(parsed.favouriteStoreIds).filter(known))]
    : [...DEFAULT_FAVOURITES];
  if (!Array.isArray(parsed.favouriteStoreIds) && !favourites.includes(store)) favourites.unshift(store);

  const legacy = !Array.isArray(parsed.recentRecipeIds);
  const readPrefs = (raw: Partial<Preferences>) => {
    const out = clonePrefs(raw);
    // Older versions overwrote the week's cooking days with one day when planning "just today".
    return legacy && out.scope === "today" && out.cookingDays.length === 1 ? { ...out, cookingDays: [...DEFAULT_PREFS.cookingDays] } : out;
  };
  const lastPrefs = readPrefs(isRecord(parsed.lastPrefs) ? parsed.lastPrefs : {});
  const prefs = isRecord(parsed.prefs) ? readPrefs(parsed.prefs) : null;
  const plan = migratePlan(parsed.plan, (prefs ?? lastPrefs).servings);
  return {
    ...base,
    ...parsed,
    lastPrefs,
    prefs,
    plan,
    groceryChecked: migrateFlags(parsed.groceryChecked),
    pantryHave: migrateFlags(parsed.pantryHave),
    store,
    stores: custom,
    favouriteStoreIds: favourites,
    defaultStoreId,
    shopView: parsed.shopView === "list" ? "list" : "aisles",
    onboarded: Boolean(parsed.onboarded || plan.length > 0 || prefs),
    theme: THEMES.includes(parsed.theme as ThemePref) ? parsed.theme! : "dark",
    textSize: TEXT_SIZES.includes(parsed.textSize as TextSize) ? parsed.textSize! : "medium",
    recentRecipeIds: strings(parsed.recentRecipeIds).filter((id) => recipeById(id)),
  };
}

export function loadStore(): AppStore {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    return migrateStore(JSON.parse(raw) as Partial<AppStore>);
  } catch {
    // Keep unreadable data aside before the next save replaces it.
    try {
      if (raw) localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* storage unavailable */
    }
    return emptyStore();
  }
}

export function saveStore(store: AppStore): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export const STORAGE_KEY = KEY;

export function rememberPrefs(store: AppStore, prefs: Preferences): AppStore {
  return { ...store, prefs: clonePrefs(prefs), lastPrefs: clonePrefs(prefs), onboarded: true };
}
