import { BUILTIN_STORES, DEFAULT_FAVOURITES } from "./stores";
import { normalizeProteins } from "./protein";
import { DEFAULT_PREFS, type AppStore, type Preferences, type SavedStore } from "./types";

const KEY = "cook-by-eight-v1";

export function emptyStore(): AppStore {
  return {
    prefs: null,
    lastPrefs: {
      ...DEFAULT_PREFS,
      cuisines: [...DEFAULT_PREFS.cuisines],
      proteins: [...DEFAULT_PREFS.proteins],
      cookingDays: [...DEFAULT_PREFS.cookingDays],
      workDays: [...DEFAULT_PREFS.workDays],
      dislikes: [],
    },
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
  };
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

export function migrateStore(parsed: Partial<AppStore> & { store?: string }): AppStore {
  const base = emptyStore();
  const legacyStore = parsed.store === "foodbasics" || parsed.store === "loblaws" ? parsed.store : parsed.defaultStoreId ?? parsed.store ?? "loblaws";
  const custom = Array.isArray(parsed.stores) ? parsed.stores.filter((s): s is SavedStore => Boolean(s?.id && s?.name)) : [];
  const favourites = Array.isArray(parsed.favouriteStoreIds) && parsed.favouriteStoreIds.length > 0
    ? parsed.favouriteStoreIds
    : [...DEFAULT_FAVOURITES];
  if (!favourites.includes(legacyStore) && BUILTIN_STORES.some((s) => s.id === legacyStore)) favourites.unshift(legacyStore);
  return {
    ...base,
    ...parsed,
    lastPrefs: clonePrefs({ ...base.lastPrefs, ...(parsed.lastPrefs ?? {}), proteins: normalizeProteins(parsed.lastPrefs?.proteins) }),
    prefs: parsed.prefs ? clonePrefs({ ...base.lastPrefs, ...parsed.prefs, proteins: normalizeProteins(parsed.prefs.proteins) }) : null,
    plan: Array.isArray(parsed.plan) ? parsed.plan : [],
    groceryChecked: parsed.groceryChecked ?? {},
    pantryHave: parsed.pantryHave ?? {},
    store: legacyStore,
    stores: custom,
    favouriteStoreIds: favourites,
    defaultStoreId: parsed.defaultStoreId ?? legacyStore,
    shopView: parsed.shopView === "list" ? "list" : "aisles",
    onboarded: Boolean(parsed.onboarded || (parsed.plan && parsed.plan.length > 0) || parsed.prefs),
    theme: parsed.theme ?? "dark",
    textSize: parsed.textSize ?? "medium",
  };
}

export function loadStore(): AppStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    return migrateStore(JSON.parse(raw) as Partial<AppStore>);
  } catch {
    return emptyStore();
  }
}

export function saveStore(store: AppStore): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function rememberPrefs(store: AppStore, prefs: Preferences): AppStore {
  return { ...store, prefs: clonePrefs(prefs), lastPrefs: clonePrefs(prefs), onboarded: true };
}
