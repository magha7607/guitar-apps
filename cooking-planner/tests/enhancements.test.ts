import { afterEach, describe, expect, it, vi } from "vitest";
import { RECIPES, recipeById } from "../src/data/recipes";
import { formatTimer, scaleStep, secondsLeft, startTimer, stepMinutes, toggleTimer } from "../src/lib/cook";
import { aggregateGroceries, cookServings, formatGroceryItem, formatIngredient, groceryListText, migrateGroceryKey, roundKitchenQty } from "../src/lib/grocery";
import { easySide, weekSummary } from "../src/lib/health";
import { buildIcs, cookingEvent, escapeIcs, eventsForPlan, googleCalendarUrl } from "../src/lib/ics";
import { buildPlan } from "../src/lib/plan";
import { parseHash, routeHash } from "../src/lib/route";
import { emptyStore, loadStore, migrateStore, saveStore } from "../src/lib/storage";
import { BUILTIN_STORES, monogram, normalizeSearchTemplate, storeSearchUrl } from "../src/lib/stores";
import { DEFAULT_PREFS, type AppStore, type DayPlan } from "../src/lib/types";
import { youtubeSearchUrl } from "../src/lib/youtube";

const day = (recipeId: string, patch: Partial<DayPlan> = {}): DayPlan => ({ date: "2027-01-03", weekday: 0, recipeId, locked: false, cooked: false, servings: 2, ...patch });

afterEach(() => vi.unstubAllGlobals());

describe("quantities", () => {
  it("keeps partial cans in recipes and buys whole cans", () => {
    expect(roundKitchenQty(0.67, "can (540 ml)")).toBe(0.75);
    expect(roundKitchenQty(1.33, "can (540 ml)", "chickpeas", "grocery")).toBe(2);
  });

  it("never under-buys and avoids needless extra packs", () => {
    expect(roundKitchenQty(1.2, "clove", "garlic", "grocery")).toBe(2);
    expect(roundKitchenQty(1.1, "cup", "basmati rice", "grocery")).toBe(1.25);
    expect(roundKitchenQty(360, "g", "extra-firm tofu", "grocery")).toBe(350);
    expect(roundKitchenQty(400, "g", "extra-firm tofu", "grocery")).toBe(700);
    expect(roundKitchenQty(40, "g", "feta")).toBe(40);
    expect(roundKitchenQty(10, "g", "feta")).toBe(10);
  });

  it("writes natural labels", () => {
    expect(formatIngredient(1, "large", "eggs")).toBe("1 large egg");
    expect(formatIngredient(3.3, "large", "eggs")).toBe("3 large eggs");
    expect(formatIngredient(2, "whole", "bell pepper")).toBe("2 bell peppers");
    expect(formatIngredient(2, "whole", "bay leaf")).toBe("2 bay leaves");
    expect(formatIngredient(2, "whole", "avocado")).toBe("2 avocados");
    expect(formatIngredient(2, "cup", "tomato passata")).toBe("2 cups tomato passata");
    expect(formatIngredient(300, "g", "chicken breast")).toBe("300 g chicken breast");
    expect(formatIngredient(1 / 3, "cup", "plain yogurt")).toBe("1/3 cup plain yogurt");
  });

  it("merges one ingredient measured in different units", () => {
    const items = aggregateGroceries([day("masoor-daal"), day("egg-bhurji", { date: "2027-01-04" })]);
    expect(items.filter((i) => i.name === "canola oil")).toHaveLength(1);
    expect(items.filter((i) => i.name === "fresh cilantro")).toHaveLength(1);
    const all = aggregateGroceries(RECIPES.map((r) => day(r.id)));
    expect(new Set(all.map((i) => i.name)).size).toBe(all.length);
  });

  it("counts extra lunch portions and skips checked items when sharing", () => {
    const d = day("masoor-daal", { extraServings: 2 });
    expect(cookServings(d)).toBe(4);
    const items = aggregateGroceries([d]);
    expect(items.find((i) => i.name === "whole wheat roti")?.qty).toBe(4);
    const checked = Object.fromEntries(items.map((i) => [i.key, true]));
    expect(groceryListText(items, { checked })).toContain("Nothing left to buy.");
  });

  it("shows broth in cartons", () => {
    const broth = aggregateGroceries([day("chicken-rice-soup")]).find((i) => i.name === "chicken broth")!;
    expect(formatGroceryItem(broth)).toBe("1 carton (900 ml) chicken broth");
  });
});

describe("saved data", () => {
  it("round-trips a current save unchanged", () => {
    const store: AppStore = {
      ...emptyStore(),
      prefs: DEFAULT_PREFS,
      plan: buildPlan(DEFAULT_PREFS, "2027-01-03", "2027-01-03"),
      groceryChecked: { "garlic|clove": true },
      pantryHave: { "salt|tsp": true },
      stores: [{ id: "custom-1", name: "Corner shop", address: "1 Main St", custom: true }],
      favouriteStoreIds: [],
      store: "custom-1",
      defaultStoreId: "metro",
      onboarded: true,
      recentRecipeIds: ["rajma"],
    };
    expect(migrateStore(JSON.parse(JSON.stringify(store)))).toEqual(store);
  });

  it("carries pantry and grocery marks over to renamed ingredients", () => {
    const s = migrateStore({ pantryHave: { "cumin|tsp": true, "canola oil|tsp": true, "canola oil|tbsp": false }, groceryChecked: { "yellow onion|large": true } });
    expect(s.pantryHave).toEqual({ "ground cumin|tsp": true, "canola oil|tbsp": true });
    expect(s.groceryChecked["yellow onion|medium"]).toBe(true);
    expect(migrateGroceryKey("odd")).toBe("odd");
  });

  it("repairs damaged fields without dropping good ones", () => {
    const s = migrateStore({
      lastPrefs: { cuisines: null, dinnerTime: "", servings: "x", dislikes: ["okra"] },
      plan: [null, day("nope"), day("rajma", { date: "2027-01-04" })],
      theme: "neon",
      store: "gone",
      pantryHave: "bad",
    } as unknown as Partial<AppStore>);
    expect(s.lastPrefs.dinnerTime).toBe("20:00");
    expect(s.lastPrefs.dislikes).toEqual(["okra"]);
    expect(s.lastPrefs.cuisines).toEqual(DEFAULT_PREFS.cuisines);
    expect(s.plan.map((d) => d.weekday)).toEqual([1]);
    expect(s.theme).toBe("dark");
    expect(s.store).toBe("loblaws");
    expect(s.pantryHave).toEqual({});
    expect(migrateStore(null as unknown as AppStore)).toEqual(emptyStore());
  });

  it("repairs leftovers left unpaired by older versions", () => {
    const s = migrateStore({ plan: [day("rajma", { batchCook: false }), day("rajma", { date: "2027-01-04", leftoverFrom: "2027-01-03" })] });
    expect(s.plan[0]!.batchCook).toBe(true);
  });

  it("survives broken or unavailable storage", () => {
    const mem = new Map([["cook-by-eight-v1", "{oops"]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
    expect(loadStore()).toEqual(emptyStore());
    expect(mem.get("cook-by-eight-v1-unreadable")).toBe("{oops");
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } });
    expect(loadStore()).toEqual(emptyStore());
    expect(saveStore(emptyStore())).toBe(false);
  });
});

describe("stores and links", () => {
  it("builds an https link for every store", () => {
    for (const s of BUILTIN_STORES) {
      const url = new URL(storeSearchUrl(s, "mac & cheese"));
      expect(url.protocol).toBe("https:");
      expect(decodeURIComponent(url.href)).toContain("mac & cheese");
      expect(url.href).not.toContain("{q}");
    }
    expect(storeSearchUrl("freshco", "rice")).toBe("https://www.freshco.com/?query=rice&tab=products");
    expect(storeSearchUrl("iqbal", "rice")).toBe("https://iqbalfoods.ca/shop?query=rice");
    expect(storeSearchUrl("btrust", "rice")).toContain("google.com/search");
  });

  it("accepts only web links for custom stores", () => {
    expect(normalizeSearchTemplate("javascript:alert(1)")).toBeUndefined();
    expect(normalizeSearchTemplate("not a link")).toBeUndefined();
    expect(normalizeSearchTemplate("shop.ca/s?q={q}")).toBe("https://shop.ca/s?q={q}");
    expect(storeSearchUrl({ id: "c", name: "C", searchTemplate: "https://shop.ca/s?term=" }, "rice")).toBe("https://shop.ca/s?term=rice");
    expect(storeSearchUrl({ id: "c", name: "C", searchTemplate: "javascript:alert({q})" }, "rice")).toContain("google.com");
    expect(monogram("  ")).toBe("?");
  });

  it("cleans up video searches and parses routes", () => {
    expect(youtubeSearchUrl("Greek lentil soup (fakes)")).toContain("soup%20fakes%20recipe");
    expect(parseHash(routeHash("cook", "rajma", "2027-01-03"))).toEqual({ dest: "cook", recipeId: "rajma", date: "2027-01-03" });
    expect(parseHash("#/recipe/rajma").dest).toBe("recipes");
    expect(parseHash("#main").dest).toBe("tonight");
  });
});

describe("cook mode helpers", () => {
  it("reads step times", () => {
    expect(stepMinutes("Cover until whites set, 5–7 minutes.")).toBe(5);
    expect(stepMinutes("Rest 2 minutes, then bake 12 minutes.")).toBe(12);
    expect(stepMinutes("Add garlic for 30 seconds.")).toBeNull();
  });

  it("scales amounts inside steps", () => {
    expect(scaleStep("Add 4 cups water and 1/2 cup stock for 10 minutes.", 0.5)).toBe("Add 2 cups water and 1/4 cup stock for 10 minutes.");
    expect(scaleStep("Add 1 cup water.", 2)).toBe("Add 2 cups water.");
  });

  it("keeps time from the clock, including after a pause", () => {
    const t = startTimer(60, 0);
    expect(secondsLeft(t, 45_000)).toBe(15);
    const paused = toggleTimer(t, 45_000);
    expect(secondsLeft(paused, 999_000)).toBe(15);
    expect(secondsLeft(toggleTimer(paused, 100_000), 200_000)).toBe(0);
    expect(formatTimer(65)).toBe("1:05");
  });
});

describe("calendar", () => {
  const rajma = recipeById("rajma")!;
  const store = { id: "loblaws", name: "Loblaws" };

  it("escapes text and folds long lines within 75 bytes", () => {
    expect(escapeIcs("a;b,c\\d\r\ne")).toBe("a\\;b\\,c\\\\d\\ne");
    const ics = buildIcs([{ uid: "x", title: "T", start: new Date(2027, 0, 3, 19), durationMin: 30, description: "é—".repeat(100) }]);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("includes scaled ingredients and a reminder", () => {
    const e = cookingEvent(day("rajma", { batchCook: true }), rajma, "19:30");
    expect(e.description).toContain("Serves 4 (double batch)");
    expect(e.description).toContain("Ingredients:");
    expect(buildIcs([e])).toContain("TRIGGER:-PT10M");
  });

  it("exports only upcoming, uncooked meals and respects the pantry", () => {
    const plan = [day("rajma"), day("egg-bhurji", { date: "2027-01-04", cooked: true }), day("masoor-daal", { date: "2027-01-05" })];
    const items = aggregateGroceries(plan);
    const events = eventsForPlan(plan, DEFAULT_PREFS, "2027-01-04", items, store, {}, { "salt|tsp": true });
    expect(events.map((e) => e.title)).toEqual(["Grocery shop at Loblaws", "Cook: Masoor daal"]);
    expect(events[0]!.description).not.toContain("salt");
    expect(eventsForPlan(plan, DEFAULT_PREFS, "2027-02-01", items, store, {})).toEqual([]);
  });

  it("keeps Google Calendar links to a workable length", () => {
    const url = googleCalendarUrl({ uid: "x", title: "T", start: new Date(2027, 0, 3), durationMin: 60, description: "- item\n".repeat(2000) });
    expect(new URL(url).searchParams.get("details")!.length).toBeLessThan(1600);
  });
});

describe("healthy nudges", () => {
  it("suggests a side only when useful and allowed", () => {
    const keema = recipeById("keema-aloo")!;
    expect(easySide(keema)).toContain("cucumber");
    expect(easySide(keema, ["cucumbers"])).toContain("carrots");
    expect(easySide(recipeById("mixed-sabzi")!)).toBeNull();
    expect(easySide(recipeById("split-pea-soup")!)).toContain("cherry tomatoes");
    expect(easySide(recipeById("tofu-shawarma-bowl")!)).toContain("carrots");
  });

  it("summarises the week", () => {
    const s = weekSummary([day("rajma", { cooked: true, batchCook: true }), day("rajma", { date: "2027-01-04", leftoverFrom: "2027-01-03" })]);
    expect(s).toEqual({ meals: 2, cooked: 1, avgProteinG: recipeById("rajma")!.nutrition.proteinG, cookMinutes: recipeById("rajma")!.activeMin });
    expect(weekSummary([]).avgProteinG).toBe(0);
  });
});
