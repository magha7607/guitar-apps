// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recipeById } from "../src/data/recipes";
import { buildIcs, cookingEvent, escapeIcs, eventsForPlan, foldLine, googleCalendarUrl } from "../src/lib/ics";
import { BACKUP_KEY, STORAGE_KEY, emptyStore, loadStore, migrateStore, saveStore } from "../src/lib/storage";
import { BUILTIN_STORES, hasStoreSearch, normalizeTemplate, storeSearchUrl } from "../src/lib/stores";
import { DEFAULT_PREFS, STORE_VERSION, type AppStore } from "../src/lib/types";

const legacy = {
  prefs: { ...DEFAULT_PREFS, servings: 3, dislikes: ["okra"] },
  lastPrefs: { ...DEFAULT_PREFS, servings: 3, dislikes: ["okra"] },
  plan: [
    { date: "2027-01-04", weekday: 1, recipeId: "masoor-daal", locked: true, cooked: true, servings: 3, batchCook: true },
    { date: "2027-01-05", weekday: 2, recipeId: "masoor-daal", locked: false, cooked: false, servings: 3, leftoverFrom: "2027-01-04" },
  ],
  groceryChecked: { "yellow onion|large": true },
  pantryHave: { "cumin|tsp": true, "salt|tsp": true },
  store: "custom-1",
  stores: [{ id: "custom-1", name: "Corner shop", address: "1 Main St", custom: true }],
  favouriteStoreIds: ["custom-1", "metro"],
  defaultStoreId: "metro",
  shopView: "list",
  onboarded: true,
  theme: "light",
  textSize: "xlarge",
} as unknown as AppStore;

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

describe("storage migration to v2", () => {
  it("keeps everything from a full legacy save", () => {
    const s = migrateStore(legacy);
    expect(s.version).toBe(STORE_VERSION);
    expect(s.prefs).toEqual(legacy.prefs);
    expect(s.lastPrefs).toEqual(legacy.lastPrefs);
    expect(s.plan).toEqual(legacy.plan);
    expect(s).toMatchObject({ store: "custom-1", defaultStoreId: "metro", stores: legacy.stores, favouriteStoreIds: legacy.favouriteStoreIds, shopView: "list", theme: "light", textSize: "xlarge", onboarded: true });
    expect(s.groceryChecked).toEqual({ "yellow onion|medium": true });
    expect(s.pantryHave).toEqual({ "ground cumin|tsp": true, "salt|tsp": true });
    expect(s.history).toEqual([{ recipeId: "masoor-daal", date: "2027-01-04" }]);
  });

  it("is stable when run again", () => {
    const once = migrateStore(legacy);
    expect(migrateStore(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  it("restores cooking days wiped by the old one-day flow", () => {
    const prefs = { ...DEFAULT_PREFS, scope: "today" as const, cookingDays: [3] };
    expect(migrateStore({ lastPrefs: prefs }).lastPrefs.cookingDays).toHaveLength(7);
    expect(migrateStore({ version: STORE_VERSION, lastPrefs: prefs }).lastPrefs.cookingDays).toEqual([3]);
  });

  it("respects an empty favourites list", () => {
    expect(migrateStore({ favouriteStoreIds: [] }).favouriteStoreIds).toEqual([]);
  });

  it("repairs damaged values", () => {
    const s = migrateStore({ lastPrefs: { dinnerTime: "", servings: -2, cookingDays: [], cuisines: ["nope"] }, plan: [null, { date: "x" }], theme: "neon", store: "gone" } as unknown as AppStore);
    expect(s.lastPrefs).toMatchObject({ dinnerTime: "20:00", servings: 2, cuisines: [] });
    expect(s.lastPrefs.cookingDays).toHaveLength(7);
    expect(s).toMatchObject({ plan: [], theme: "dark", store: "loblaws" });
  });

  it("backs up legacy and unreadable data before overwriting", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));
    saveStore(loadStore());
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!)).toEqual(legacy);
    localStorage.clear();
    localStorage.setItem(STORAGE_KEY, "{oops");
    expect(loadStore()).toEqual(emptyStore());
    expect(localStorage.getItem(BACKUP_KEY)).toBe("{oops");
  });

  it("reports a failed save", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    expect(saveStore(emptyStore())).toBe(false);
  });
});

describe("store links", () => {
  it("gives every built-in store a working https link", () => {
    for (const s of BUILTIN_STORES) {
      const url = new URL(storeSearchUrl(s, "salt & pepper"));
      expect(url.protocol).toBe("https:");
      expect(decodeURIComponent(url.href)).toContain("salt & pepper");
      if (s.searchTemplate) expect(hasStoreSearch(s)).toBe(true);
    }
  });

  it("accepts only web addresses for custom stores", () => {
    expect(normalizeTemplate("javascript:alert(1)")).toBeNull();
    expect(normalizeTemplate("example.com/s?q={q}")).toBe("https://example.com/s?q={q}");
    expect(storeSearchUrl({ id: "c", name: "C", searchTemplate: "javascript:alert(1)" }, "rice")).toContain("google.com");
  });
});

describe("calendar export", () => {
  it("escapes and folds safely", () => {
    expect(escapeIcs("a\r\nb;c")).toBe("a\\nb\\;c");
    for (const line of foldLine("é".repeat(100)).split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("skips cooked, past, and leftover nights", () => {
    const plan = [...legacy.plan, { date: "2027-01-06", weekday: 3, recipeId: "rajma", locked: false, cooked: false, servings: 2 }];
    const events = eventsForPlan(plan, DEFAULT_PREFS, "2027-01-04", [], BUILTIN_STORES[0]!, { "2027-01-06": "19:30" });
    expect(events).toHaveLength(2);
    const ics = buildIcs(events);
    expect(ics).toContain("DTSTART;TZID=America/Toronto:20270106T193000");
    expect(ics).toContain("TRIGGER:-PT10M");
    expect(ics).not.toMatch(/[^\r]\n/);
  });

  it("includes ingredients and caps long Google links", () => {
    const e = cookingEvent(legacy.plan[0]!, recipeById("masoor-daal")!, "19:30");
    expect(e.description).toContain("Serves 6 (double batch)");
    expect(e.description).not.toMatch(/[{}]/);
    const url = new URL(googleCalendarUrl({ ...e, description: "line\n".repeat(2000) }));
    expect(url.searchParams.get("details")!.length).toBeLessThan(2000);
  });
});
