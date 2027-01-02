import { DEFAULT_PREFS, type AppStore, type Preferences } from "./types";

const KEY = "cook-by-eight-v1";

export function emptyStore(): AppStore {
  return {
    prefs: null,
    lastPrefs: { ...DEFAULT_PREFS, cuisines: [...DEFAULT_PREFS.cuisines], cookingDays: [...DEFAULT_PREFS.cookingDays], workDays: [...DEFAULT_PREFS.workDays], dislikes: [] },
    plan: [],
    groceryChecked: {},
    pantryHave: {},
    store: "loblaws",
    theme: "system",
    textSize: "medium",
  };
}

function clonePrefs(prefs: Preferences): Preferences {
  return {
    ...prefs,
    cuisines: [...prefs.cuisines],
    cookingDays: [...prefs.cookingDays],
    workDays: [...prefs.workDays],
    dislikes: [...prefs.dislikes],
  };
}

export function loadStore(): AppStore {
  const base = emptyStore();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AppStore>;
    return {
      ...base,
      ...parsed,
      lastPrefs: clonePrefs({ ...base.lastPrefs, ...(parsed.lastPrefs ?? {}) }),
      prefs: parsed.prefs ? clonePrefs({ ...base.lastPrefs, ...parsed.prefs }) : null,
      plan: Array.isArray(parsed.plan) ? parsed.plan : [],
      groceryChecked: parsed.groceryChecked ?? {},
      pantryHave: parsed.pantryHave ?? {},
    };
  } catch {
    return base;
  }
}

export function saveStore(store: AppStore): void {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function rememberPrefs(store: AppStore, prefs: Preferences): AppStore {
  return { ...store, prefs: clonePrefs(prefs), lastPrefs: clonePrefs(prefs) };
}
