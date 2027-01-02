import { useEffect, useMemo, useRef, useState } from "react";
import { DishArt } from "./art";
import { recipeById } from "./data/recipes";
import { aggregateGroceries, cookServings } from "./lib/grocery";
import { buildPlan, focusDay, placeMeal, replan, setCooked, swapMeal } from "./lib/plan";
import { proteinGroupLabel } from "./lib/protein";
import { routeHash, type Dest, type Route } from "./lib/route";
import { adoptMenu } from "./lib/share";
import { STORAGE_KEY, loadStore, rememberPrefs, saveStore } from "./lib/storage";
import { findStore, mergeStores } from "./lib/stores";
import { formatDayLabel, formatClock, formatShortDay } from "./lib/time";
import { DEFAULT_PREFS, MAX_SERVINGS, type AppStore, type DayPlan, type Preferences, type ThemePref } from "./lib/types";
import { CookMode } from "./ui/Cook";
import { EmptyCard, Icon, NotifyContext } from "./ui/common";
import { screenUnder, useRouter, useToast, useToday } from "./ui/hooks";
import { TonightHome, WeekView, type MealActions } from "./ui/Meals";
import { PlanSheet } from "./ui/PlanSheet";
import { NO_FILTER, RecipeDetail, RecipeList, SharedMenu, type RecipeFilter } from "./ui/Recipes";
import { SettingsView } from "./ui/Settings";
import { AddStoreSheet, ShopView } from "./ui/Shop";

const NAV = [
  { id: "tonight", label: "Tonight" },
  { id: "week", label: "Week" },
  { id: "shop", label: "Shop" },
  { id: "recipes", label: "Recipes" },
  { id: "settings", label: "Settings" },
] as const;

const TITLES: Record<Dest, string> = {
  tonight: "Tonight", week: "Week", shop: "Shop", recipes: "Recipes", settings: "Settings",
  cook: "Cook", plan: "Tonight", "add-store": "Shop", menu: "Shared menu",
};

function applyTheme(theme: ThemePref) {
  const forced = new URLSearchParams(location.search).get("theme");
  const pref = forced === "light" || forced === "dark" ? forced : theme;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#14110e" : "#f6f0e6");
}

function initialStore(today: string): AppStore {
  const store = loadStore();
  if (new URLSearchParams(location.search).get("demo") === "1" && store.plan.length === 0) {
    const prefs = { ...DEFAULT_PREFS };
    return { ...rememberPrefs(store, prefs), plan: buildPlan(prefs, today, today) };
  }
  return store;
}

function backLabel(from: Route | null): string {
  if (!from || from.dest === "recipes") return "Back to recipes";
  if (from.dest === "plan" || from.dest === "cook") return "Back";
  return `Back to ${TITLES[from.dest].toLowerCase()}`;
}

export default function App() {
  const today = useToday();
  const [store, setStore] = useState<AppStore>(() => initialStore(today));
  const { route, from, go, replace, back } = useRouter();
  const [toast, notify, dismiss] = useToast();
  const [filter, setFilter] = useState<RecipeFilter>(NO_FILTER);
  const seen = useRef<Record<string, string[]>>({});
  const saveFailed = useRef(false);
  const { dest } = route;

  const stores = useMemo(() => mergeStores(store.stores), [store.stores]);
  const activeStore = findStore(stores, store.store || store.defaultStoreId);

  useEffect(() => {
    const ok = saveStore(store);
    if (!ok && !saveFailed.current) notify("This browser is blocking storage, so changes will not be kept.");
    saveFailed.current = !ok;
  }, [store, notify]);

  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === STORAGE_KEY && e.newValue) setStore(loadStore()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    applyTheme(store.theme);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme(store.theme);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [store.theme]);

  useEffect(() => { document.documentElement.dataset.textSize = store.textSize; }, [store.textSize]);

  const prefs = store.prefs ?? store.lastPrefs;
  const groceries = useMemo(() => aggregateGroceries(store.plan), [store.plan]);
  const skip = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const item of groceries) if (store.pantryHave[item.key] || store.groceryChecked[item.key]) out[item.key] = true;
    return out;
  }, [groceries, store.pantryHave, store.groceryChecked]);
  const known = useMemo(() => store.plan.filter((d) => recipeById(d.recipeId)), [store.plan]);
  const focus = focusDay(known, today);

  const selected = route.id ? recipeById(route.id) : undefined;
  useEffect(() => {
    document.title = `${(dest === "recipes" || dest === "cook") && selected ? selected.title : TITLES[dest]} · Cook by Eight`;
  }, [dest, selected]);

  /** Replace the plan and offer to put the old one back. */
  function changePlan(message: string, next: (s: AppStore) => AppStore) {
    const { plan, groceryChecked, prefs: oldPrefs, lastPrefs, store: oldStore } = store;
    setStore(next);
    notify(message, { label: "Undo", run: () => setStore((s) => ({ ...s, plan, groceryChecked, prefs: oldPrefs, lastPrefs, store: oldStore })) });
  }

  function generatePlan(next: Preferences) {
    const plan = replan(store.plan, next, today, store.history, `${today}:${Date.now()}`);
    if (plan.length === 0) {
      notify("No recipes match those choices.");
      return;
    }
    seen.current = {};
    const apply = (s: AppStore): AppStore => ({
      ...rememberPrefs(s, next),
      plan,
      groceryChecked: next.scope === "today" && s.plan.some((d) => d.date > today) ? s.groceryChecked : {},
      // Each new week starts at the default store.
      store: next.scope === "week" ? s.defaultStoreId : s.store,
    });
    if (store.plan.length > 0) changePlan("Plan updated", apply);
    else setStore(apply);
    replace(next.scope === "week" && from?.dest === "week" ? "week" : "tonight");
  }

  const updatePlan = (fn: (plan: DayPlan[]) => DayPlan[]) => setStore((s) => ({ ...s, plan: fn(s.plan) }));
  const markCooked = (date: string, cooked: boolean) => setStore((s) => ({ ...s, ...setCooked(s.plan, s.history, date, cooked) }));

  const actions: MealActions = {
    plan: () => go("plan"),
    cook: (d) => go("cook", d.recipeId, { date: d.date }),
    open: (d) => go("recipes", d.recipeId, { date: d.date }),
    lock: (date) => updatePlan((plan) => plan.map((d) => (d.date === date ? { ...d, locked: !d.locked } : d))),
    cooked: markCooked,
    lunch: (date) => updatePlan((plan) => plan.map((d) => (d.date === date ? { ...d, extraLunch: !d.extraLunch } : d))),
    swap: (date, opts = {}) => {
      const before = store.plan.find((d) => d.date === date);
      if (!before) return;
      const offered = seen.current[date] ?? [];
      const next = swapMeal(store.plan, date, prefs, opts.protein, { seen: offered, quicker: opts.quicker });
      if (next === store.plan) {
        notify(opts.quicker ? "This is already the quickest option." : `No other ${opts.protein ? `${proteinGroupLabel(opts.protein).toLowerCase()} ` : ""}dish fits.`);
        return;
      }
      seen.current[date] = [...offered, before.recipeId];
      const picked = recipeById(next.find((d) => d.date === date)!.recipeId)!;
      changePlan(`Swapped to ${picked.title}`, (s) => ({ ...s, plan: next }));
    },
  };

  const linked = route.date ? store.plan.find((d) => d.date === route.date && d.recipeId === route.id) : undefined;
  const cookRecipe = dest === "cook" ? (route.id ? selected : focus ? recipeById(focus.recipeId) : undefined) : undefined;
  const cookDay = cookRecipe
    ? linked ?? (!route.servings ? known.find((d) => d.recipeId === cookRecipe.id && d.date >= today && !d.leftoverFrom) : undefined)
    : undefined;
  const cooking = Boolean(cookRecipe);

  const leaveCook = () => back("tonight");
  const under = screenUnder(route, from);
  const showNav = !cooking;

  return (
    <NotifyContext.Provider value={notify}>
      <div className={cooking ? "app cooking" : dest === "recipes" && selected ? "app docked" : "app"}>
        <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
        <div className="status-scrim" aria-hidden="true" />
        {!cooking && (
          <header className="topbar">
            <div>
              <p className="eyebrow">{formatDayLabel(today)}</p>
              <h1>{TITLES[under]}</h1>
            </div>
            <p className="top-note">Dinner {formatClock(prefs.dinnerTime)}</p>
          </header>
        )}

        <main id="main" tabIndex={-1} className={cooking ? "main cook-main" : "main"}>
          {under === "tonight" && !store.onboarded && (
            <>
              <div className="welcome-art" aria-hidden="true">
                {["masoor-daal", "desi-keema-burger", "lentil-bolognese"].map((id) => {
                  const r = recipeById(id);
                  return r ? <DishArt key={id} recipe={r} /> : null;
                })}
              </div>
              <EmptyCard eyebrow="Welcome to Cook by Eight" title="Dinner, fitted to the evening you actually have." action="Plan the first week" onAction={() => go("plan")}>
                Choose vegetarian, tofu, beef, chicken, or seafood. Beef stays mince or burgers. Plan the week, shop once, and start cooking in time to eat by eight.
              </EmptyCard>
              <a className="ghost wide spaced" href={routeHash("recipes")}>Browse recipes first</a>
            </>
          )}

          {under === "tonight" && store.onboarded && <TonightHome today={today} plan={known} prefs={prefs} day={focus} actions={actions} />}

          {under === "week" && <WeekView plan={known} prefs={prefs} today={today} groceries={groceries} store={activeStore} skip={skip} actions={actions} />}

          {under === "shop" && (
            <ShopView items={groceries} store={store} stores={stores} active={activeStore} update={setStore} onAdd={() => go("add-store")} onPlan={() => go("plan")} />
          )}

          {dest === "recipes" && !route.id && <RecipeList filter={filter} setFilter={setFilter} />}

          {((dest === "recipes" && route.id && !selected) || (dest === "cook" && !cookRecipe)) && (
            <EmptyCard title="Recipe not found" action="Browse recipes" onAction={() => replace("recipes")}>
              That link does not match a recipe here. It may have been cut off.
            </EmptyCard>
          )}

          {dest === "recipes" && selected && (
            <RecipeDetail
              key={`${selected.id}:${route.date ?? ""}:${route.servings ?? ""}`}
              recipe={selected}
              servings={route.servings ?? (linked ? cookServings(linked) : prefs.servings)}
              shared={route.shared}
              today={today}
              plan={known}
              backLabel={backLabel(from)}
              onBack={() => back("recipes")}
              onCook={(servings) => go("cook", selected.id, { servings, date: linked?.date })}
              onPlace={(date, servings) => {
                changePlan(`Added to ${date === today ? "tonight" : formatShortDay(date)}`, (s) => ({
                  ...s,
                  onboarded: true,
                  prefs: s.prefs ?? s.lastPrefs,
                  plan: placeMeal(s.plan.some((x) => x.date >= today) ? s.plan : [], date, selected.id, Math.min(MAX_SERVINGS, servings)),
                }));
              }}
            />
          )}

          {dest === "menu" && route.id && (
            <SharedMenu
              code={route.id}
              hasPlan={Boolean(focus)}
              onBrowse={() => go("recipes")}
              onAdopt={(menu) => {
                changePlan("Menu added to your week", (s) => ({
                  ...rememberPrefs(s, s.prefs ?? s.lastPrefs),
                  plan: adoptMenu(menu, today, prefs.servings),
                  groceryChecked: {},
                }));
                replace("week");
              }}
            />
          )}

          {cookRecipe && (
            <CookMode
              key={cookRecipe.id}
              recipe={cookRecipe}
              servings={route.servings ?? (cookDay ? cookServings(cookDay) : prefs.servings)}
              canMark={Boolean(cookDay && !cookDay.cooked)}
              onClose={leaveCook}
              onFinish={() => {
                if (cookDay && !cookDay.cooked) {
                  markCooked(cookDay.date, true);
                  notify(`${cookRecipe.title} marked cooked`, { label: "Undo", run: () => markCooked(cookDay.date, false) });
                }
                leaveCook();
              }}
            />
          )}

          {dest === "settings" && (
            <SettingsView store={store} update={setStore} onClear={() => changePlan("Plan cleared. Your answers are kept.", (s) => ({ ...s, prefs: null, plan: [], groceryChecked: {} }))} />
          )}
        </main>

        <div className="toast-region" role="status" aria-live="polite">
          {toast ? (
            <div key={toast.id} className="toast">
              <span>{toast.message}</span>
              {toast.action ? <button type="button" onClick={() => { toast.action!.run(); dismiss(); }}>{toast.action.label}</button> : null}
            </div>
          ) : null}
        </div>

        {dest === "plan" && (
          <PlanSheet
            initial={store.lastPrefs}
            returning={store.onboarded}
            hasWeek={known.some((d) => d.date > today)}
            onGenerate={generatePlan}
            onClose={() => back("tonight")}
          />
        )}

        {dest === "add-store" && (
          <AddStoreSheet
            onClose={() => back("shop")}
            onSave={(saved) => {
              setStore((s) => ({ ...s, stores: [...s.stores, saved], favouriteStoreIds: [...s.favouriteStoreIds, saved.id], store: saved.id }));
              back("shop");
              notify(`${saved.name} added`);
            }}
          />
        )}

        {showNav && (
          <nav className="tabbar" aria-label="Main">
            {NAV.map((item) => (
              <a key={item.id} href={routeHash(item.id)} className={under === item.id ? "tab active" : "tab"} aria-current={under === item.id ? "page" : undefined}
                onClick={(e) => {
                  if (under === item.id && !route.id) {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                  }
                }}>
                <Icon name={item.id} size={22} />
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        )}
      </div>
    </NotifyContext.Provider>
  );
}
