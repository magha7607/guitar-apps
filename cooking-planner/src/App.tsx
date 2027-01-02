import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { recipeById } from "./data/recipes";
import { copyText, isAbort } from "./lib/download";
import { aggregateGroceries, cookServings, groceryListText } from "./lib/grocery";
import { buildPlan, hasQuickerMeal, rememberRecent, swapMeal, upcomingMeal } from "./lib/plan";
import { toggleProtein } from "./lib/protein";
import { TITLES, parseHash, routeHash, type Dest, type Route } from "./lib/route";
import { STORAGE_KEY, loadStore, rememberPrefs, saveStore } from "./lib/storage";
import { findStore, mapsSearchUrl, mergeStores } from "./lib/stores";
import { formatClock, formatDayLabel, isoDate } from "./lib/time";
import { DEFAULT_PREFS, type AppStore, type DayPlan, type Preferences, type ProteinGroup, type TextSize, type ThemePref } from "./lib/types";
import { CookMode, TimerBanner, useCooking } from "./ui/CookMode";
import { TonightHome, WeekView, type MealActions } from "./ui/Meals";
import { PlanSheet } from "./ui/PlanSheet";
import { NO_FILTERS, RecipeDetail, RecipeList, type RecipeFilters } from "./ui/Recipes";
import { AddStoreSheet, ShopView } from "./ui/ShopView";
import { Chip, ProteinPicker } from "./ui/common";

const NAV: Dest[] = ["tonight", "week", "shop", "recipes", "settings"];

const THEME_LABELS: [ThemePref, string][] = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];
const SIZE_LABELS: [TextSize, string][] = [["small", "Small"], ["medium", "Medium"], ["large", "Large"], ["xlarge", "Extra large"]];

function applyTheme(theme: ThemePref) {
  const forced = new URLSearchParams(location.search).get("theme");
  const pref = forced === "light" || forced === "dark" ? forced : theme;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#14110e" : "#f6f0e6");
}

function go(next: Dest, id?: string, date?: string) {
  location.hash = routeHash(next, id, date);
}

/** Keeps "today" right when an installed app stays open overnight. */
function useToday(): string {
  const [today, setToday] = useState(() => isoDate(new Date()));
  useEffect(() => {
    const check = () => setToday(isoDate(new Date()));
    const id = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return today;
}

function initialStore(): AppStore {
  const store = loadStore();
  if (new URLSearchParams(location.search).get("demo") === "1" && store.plan.length === 0) {
    const today = isoDate(new Date());
    return { ...rememberPrefs(store, DEFAULT_PREFS), plan: buildPlan(DEFAULT_PREFS, today, today) };
  }
  return store;
}

const isSheet = (dest: Dest) => dest === "plan" || dest === "add-store";

export default function App() {
  const [store, setStore] = useState<AppStore>(initialStore);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [filters, setFilters] = useState<RecipeFilters>(NO_FILTERS);
  const [notice, setNotice] = useState("");
  const [cookScale, setCookScale] = useState<{ id: string; servings: number } | null>(null);
  const [mapsUrl, setMapsUrl] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const back = useRef<Route[]>([]);
  const goingBack = useRef(false);
  const listScroll = useRef(0);
  const seen = useRef<Record<string, string[]>>({});
  const noticeTimer = useRef<number | undefined>(undefined);
  const mainRef = useRef<HTMLElement>(null);
  const routeRef = useRef(route);

  const { dest, recipeId, date } = route;
  const today = useToday();
  const cooking = useCooking();
  const stores = useMemo(() => mergeStores(store.stores), [store.stores]);
  const activeStore = findStore(stores, store.store || store.defaultStoreId);
  const prefs = store.prefs ?? store.lastPrefs;

  useEffect(() => {
    const onHash = () => {
      const prev = routeRef.current;
      const next = parseHash(location.hash);
      const sameScreen = prev.dest === next.dest && prev.recipeId === next.recipeId;
      const deeper = Boolean((next.dest === "recipes" && next.recipeId) || next.dest === "cook" || next.dest === "plan");
      const stack = back.current;
      const top = stack[stack.length - 1];
      if (prev.dest === "recipes" && !prev.recipeId) listScroll.current = window.scrollY;
      if (!sameScreen) {
        if (goingBack.current || (top && top.dest === next.dest && top.recipeId === next.recipeId)) stack.pop();
        else if (!deeper) stack.length = 0;
        else if (!isSheet(prev.dest) && prev.dest !== "cook") stack.push(prev);
        if (next.dest !== "cook") setCookScale(null);
      }
      const returning = goingBack.current;
      goingBack.current = false;
      routeRef.current = next;
      setRoute(next);
      const storeSheet = prev.dest === "add-store" || next.dest === "add-store";
      if (!sameScreen && !storeSheet && next.dest !== "plan") {
        const y = returning && next.dest === "recipes" && !next.recipeId ? listScroll.current : 0;
        requestAnimationFrame(() => {
          window.scrollTo(0, y);
          mainRef.current?.focus({ preventScroll: true });
        });
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const flash = useCallback((msg: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(msg);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3200);
  }, []);

  useEffect(() => {
    setSaveFailed(!saveStore(store));
  }, [store]);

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

  useEffect(() => {
    document.documentElement.dataset.textSize = store.textSize;
  }, [store.textSize]);

  const groceries = useMemo(() => aggregateGroceries(store.plan), [store.plan]);
  const tonight = upcomingMeal(store.plan, today);
  const selectedRecipe = recipeId ? recipeById(recipeId) : undefined;
  const routeDay = date ? store.plan.find((d) => d.date === date && d.recipeId === recipeId) : undefined;
  const cookDay = routeDay ?? (recipeId ? undefined : tonight);
  const cookRecipe = selectedRecipe ?? (cookDay ? recipeById(cookDay.recipeId) : undefined);

  useEffect(() => {
    const name = (dest === "recipes" || dest === "cook") && selectedRecipe ? selectedRecipe.title : TITLES[dest];
    document.title = `${name} · Cook by Eight`;
  }, [dest, selectedRecipe]);

  function goBack(fallback: Dest) {
    const target = back.current[back.current.length - 1];
    goingBack.current = true;
    if (target) go(target.dest, target.recipeId ?? undefined, target.date ?? undefined);
    else go(fallback);
  }

  function generatePlan(nextPrefs: Preferences): string | null {
    const recent = rememberRecent(store.recentRecipeIds, store.plan);
    const plan = buildPlan(nextPrefs, today, today, store.plan, recent);
    if (plan.length === 0) return "No recipes match those proteins and dislikes. Try removing a dislike or adding a protein.";
    seen.current = {};
    setStore((s) => ({
      ...rememberPrefs(s, nextPrefs),
      plan,
      groceryChecked: {},
      recentRecipeIds: recent,
      store: s.defaultStoreId,
    }));
    go("tonight");
    flash(plan.length === 1 ? "Your meal is planned." : `${plan.length} meals planned.`);
    return null;
  }

  function patchDay(day: string, fn: (d: DayPlan) => DayPlan) {
    setStore((s) => ({ ...s, plan: s.plan.map((d) => (d.date === day ? fn(d) : d)) }));
  }

  function swap(day: string, protein?: ProteinGroup, quicker = false) {
    const current = store.plan.find((d) => d.date === day);
    if (!current) return;
    const avoid = seen.current[day] ?? [];
    const plan = swapMeal(store.plan, day, prefs, protein, { avoid, quicker, today });
    const next = plan.find((d) => d.date === day);
    if (plan === store.plan || !next) {
      flash("No other recipe fits that choice.");
      return;
    }
    seen.current[day] = [...(avoid.includes(next.recipeId) ? [] : avoid), current.recipeId];
    setStore((s) => ({ ...s, plan }));
    flash(`Swapped to ${recipeById(next.recipeId)?.title ?? "another meal"}.`);
  }

  const actions: MealActions = {
    onPlan: () => go("plan"),
    onCook: (day) => go("cook", day.recipeId, day.date),
    onSwap: (day, protein) => swap(day, protein),
    onQuicker: (day) => swap(day, undefined, true),
    onLock: (day) => patchDay(day, (d) => ({ ...d, locked: !d.locked })),
    onCooked: (day) => patchDay(day, (d) => ({ ...d, cooked: !d.cooked })),
    onLunch: (day) => {
      const adding = !store.plan.find((d) => d.date === day)?.extraServings;
      patchDay(day, (d) => {
        const { extraServings, ...rest } = d;
        return extraServings ? rest : { ...rest, extraServings: d.servings };
      });
      flash(adding ? "Added lunch portions to the recipe and grocery list." : "Removed the extra lunch portions.");
    },
    onSide: (day, sideId) => {
      const adding = !store.plan.find((d) => d.date === day)?.sideId;
      patchDay(day, (d) => {
        const { sideId: had, ...rest } = d;
        return had ? rest : { ...rest, sideId };
      });
      flash(adding ? "Side added to the grocery list." : "Side removed from the grocery list.");
    },
  };

  const listText = () => {
    // Once everything is ticked off, copying the whole list is more useful than an empty one.
    const left = groceries.some((i) => !store.pantryHave[i.key] && !store.groceryChecked[i.key]);
    return groceryListText(groceries, { pantryHave: store.pantryHave, checked: left ? store.groceryChecked : {}, storeName: activeStore.name });
  };

  function nearMe() {
    if (!navigator.geolocation) {
      window.open(mapsSearchUrl(), "_blank", "noopener");
      return;
    }
    setLocating(true);
    setMapsUrl(null);
    const open = (url: string) => {
      setLocating(false);
      // Phones often block a tab opened after the location prompt, so a link is offered too.
      setMapsUrl(url);
      window.open(url, "_blank", "noopener");
    };
    navigator.geolocation.getCurrentPosition(
      (pos) => open(mapsSearchUrl(pos.coords.latitude, pos.coords.longitude)),
      () => open(mapsSearchUrl()),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  const canQuicken = useMemo(
    () => Boolean(dest === "tonight" && tonight && hasQuickerMeal(store.plan, tonight.date, prefs)),
    [dest, tonight, store.plan, prefs],
  );

  const showNav = dest !== "cook" && !isSheet(dest);
  const backTarget = back.current[back.current.length - 1]?.dest;
  const underlay: Dest = dest === "plan" ? (backTarget === "week" ? "week" : "tonight") : dest;
  const backLabel = backTarget && backTarget !== "recipes" ? `Back to ${TITLES[backTarget]}` : "Back to recipes";

  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>Skip to content</a>
      {dest !== "cook" && (
        <header className="topbar">
          <div>
            <p className="eyebrow">{formatDayLabel(today)}</p>
            <h1>{TITLES[dest]}</h1>
          </div>
          <p className="top-note">Dinner {formatClock(prefs.dinnerTime)}</p>
        </header>
      )}

      <div className="toast-region" role="status" aria-live="polite">
        {notice ? <p className="toast">{notice}</p> : null}
      </div>

      <main id="main" ref={mainRef} tabIndex={-1} className={dest === "cook" ? "main cook-main" : "main"}>
        {saveFailed && <p className="warn" role="alert">This browser is not saving changes. Check that private browsing is off or free up storage.</p>}

        {dest !== "cook" && <TimerBanner cooking={cooking} />}

        {!store.onboarded && underlay === "tonight" && (
          <section className="hero-card onboard">
            <p className="eyebrow">Welcome</p>
            <h2>Dinner, fitted to the evening you actually have.</h2>
            <p className="lede">Choose vegetarian, tofu, beef, chicken, or seafood. Beef stays mince or burgers. Plan the week, shop once, and start cooking in time to eat by eight.</p>
            <button type="button" className="solid" onClick={() => go("plan")}>Plan the first week</button>
          </section>
        )}

        {underlay === "tonight" && store.onboarded && (
          <TonightHome today={today} plan={store.plan} prefs={prefs} tonight={tonight} canQuicken={canQuicken} actions={actions} />
        )}

        {underlay === "week" && (
          <WeekView plan={store.plan} prefs={prefs} today={today} groceries={groceries} pantryHave={store.pantryHave} store={activeStore} actions={actions} notify={flash} />
        )}

        {(dest === "shop" || dest === "add-store") && (
          <ShopView
            items={groceries}
            store={store}
            stores={stores}
            active={activeStore}
            mapsUrl={dest === "shop" ? mapsUrl : null}
            locating={locating}
            onStore={(id) => setStore((s) => ({ ...s, store: id }))}
            onDefault={(id) => {
              setStore((s) => ({ ...s, defaultStoreId: id, store: id }));
              flash(`${findStore(stores, id).name} is now your default store.`);
            }}
            onFavourite={(id) => setStore((s) => ({
              ...s,
              favouriteStoreIds: s.favouriteStoreIds.includes(id) ? s.favouriteStoreIds.filter((x) => x !== id) : [...s.favouriteStoreIds, id],
            }))}
            onRemove={(id) => setStore((s) => {
              const defaultStoreId = s.defaultStoreId === id ? "loblaws" : s.defaultStoreId;
              return {
                ...s,
                stores: s.stores.filter((x) => x.id !== id),
                favouriteStoreIds: s.favouriteStoreIds.filter((x) => x !== id),
                defaultStoreId,
                store: s.store === id ? defaultStoreId : s.store,
              };
            })}
            onView={(shopView) => setStore((s) => ({ ...s, shopView }))}
            onCheck={(key) => setStore((s) => ({ ...s, groceryChecked: { ...s.groceryChecked, [key]: !s.groceryChecked[key] } }))}
            onUncheckAll={() => setStore((s) => ({ ...s, groceryChecked: {} }))}
            onPantry={(key) => setStore((s) => ({ ...s, pantryHave: { ...s.pantryHave, [key]: !s.pantryHave[key] } }))}
            onPantryAll={(keys) => setStore((s) => ({ ...s, pantryHave: { ...s.pantryHave, ...Object.fromEntries(keys.map((k) => [k, true])) } }))}
            onAdd={() => { setMapsUrl(null); go("add-store"); }}
            onPlan={() => go("plan")}
            onCopy={async () => {
              const ok = await copyText(listText());
              flash(ok ? "Grocery list copied" : "Could not copy");
            }}
            onShare={async () => {
              const text = listText();
              if (navigator.share) {
                try {
                  await navigator.share({ title: "Grocery list", text });
                  return;
                } catch (err) {
                  if (isAbort(err)) return;
                }
              }
              const ok = await copyText(text);
              flash(ok ? "Grocery list copied" : "Could not share");
            }}
            onNearMe={nearMe}
          />
        )}

        {dest === "recipes" && !selectedRecipe && <RecipeList filters={filters} setFilters={setFilters} />}

        {dest === "recipes" && selectedRecipe && (
          <RecipeDetail
            key={`${selectedRecipe.id}-${date ?? ""}`}
            recipe={selectedRecipe}
            day={routeDay}
            servings={routeDay ? cookServings(routeDay) : prefs.servings}
            dislikes={prefs.dislikes}
            backLabel={backLabel}
            onBack={() => goBack("recipes")}
            onSide={actions.onSide}
            onCook={(servings) => { setCookScale({ id: selectedRecipe.id, servings }); go("cook", selectedRecipe.id, routeDay?.date); }}
          />
        )}

        {dest === "cook" && cookRecipe && (
          <CookMode
            key={cookRecipe.id}
            recipe={cookRecipe}
            cooking={cooking}
            date={cookDay?.date}
            servings={cookScale?.id === cookRecipe.id ? cookScale.servings : cookDay ? cookServings(cookDay) : cooking.sessions[cookRecipe.id]?.servings ?? prefs.servings}
            onClose={() => goBack("tonight")}
            onDone={cookDay && !cookDay.cooked ? () => {
              patchDay(cookDay.date, (d) => ({ ...d, cooked: true }));
              goBack("tonight");
              flash("Marked as cooked. Enjoy dinner.");
            } : undefined}
          />
        )}
        {dest === "cook" && !cookRecipe && (
          <section className="hero-card onboard">
            <h1>Nothing to cook yet</h1>
            <p className="lede">Pick a recipe or plan a meal first.</p>
            <button type="button" className="solid" onClick={() => go("recipes")}>Browse recipes</button>
          </section>
        )}

        {dest === "settings" && (
          <SettingsView
            store={store}
            setStore={setStore}
            onClear={() => {
              if (!window.confirm("Clear this week’s plan? Your preferences and pantry stay.")) return;
              setStore((s) => ({ ...s, prefs: null, plan: [], groceryChecked: {}, recentRecipeIds: rememberRecent(s.recentRecipeIds, s.plan) }));
              flash("Plan cleared. Preferences stay as defaults.");
            }}
          />
        )}
      </main>

      {dest === "plan" && (
        <PlanSheet initial={store.lastPrefs} returning={store.onboarded} onGenerate={generatePlan} onClose={() => goBack("tonight")} />
      )}

      {dest === "add-store" && (
        <AddStoreSheet
          onClose={() => go("shop")}
          onSave={(saved) => {
            setStore((s) => ({
              ...s,
              stores: [...s.stores, saved],
              favouriteStoreIds: [...s.favouriteStoreIds, saved.id],
              store: saved.id,
            }));
            go("shop");
            flash(`${saved.name} added.`);
          }}
          onNearMe={nearMe}
          mapsUrl={mapsUrl}
          locating={locating}
        />
      )}

      {showNav && (
        <nav className="tabbar" aria-label="Main">
          {NAV.map((id) => (
            <a key={id} href={routeHash(id)} className={dest === id ? "tab active" : "tab"} aria-current={dest === id ? "page" : undefined}>
              {TITLES[id]}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}

function SettingsView({ store, setStore, onClear }: { store: AppStore; setStore: (fn: (s: AppStore) => AppStore) => void; onClear: () => void }) {
  return (
    <section className="panel settings">
      <p className="lede">Your plan is saved on this device. There is no account.</p>
      <fieldset className="field">
        <legend>Default proteins</legend>
        <ProteinPicker
          selected={store.prefs?.proteins ?? store.lastPrefs.proteins}
          onToggle={(id) => setStore((s) => {
            const proteins = toggleProtein(s.prefs?.proteins ?? s.lastPrefs.proteins, id);
            return {
              ...s,
              lastPrefs: { ...s.lastPrefs, proteins },
              prefs: s.prefs ? { ...s.prefs, proteins } : s.prefs,
            };
          })}
        />
      </fieldset>
      <p className="hint">These defaults apply the next time you plan or swap. Swaps can still pick any protein for one meal.</p>
      <fieldset className="field">
        <legend>Theme</legend>
        <div className="chip-wrap">
          {THEME_LABELS.map(([theme, label]) => (
            <Chip key={theme} on={store.theme === theme} onClick={() => setStore((s) => ({ ...s, theme }))}>{label}</Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Text size</legend>
        <div className="chip-wrap">
          {SIZE_LABELS.map(([size, label]) => (
            <Chip key={size} on={store.textSize === size} onClick={() => setStore((s) => ({ ...s, textSize: size }))}>{label}</Chip>
          ))}
        </div>
      </fieldset>
      <button type="button" className="ghost" onClick={onClear} disabled={store.plan.length === 0}>Clear this week’s plan</button>
    </section>
  );
}
