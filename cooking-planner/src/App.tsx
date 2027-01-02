import { useEffect, useMemo, useState } from "react";
import { RECIPES, recipeById } from "./data/recipes";
import { DishArt } from "./art";
import { copyText, shareOrDownloadIcs } from "./lib/download";
import { aggregateGroceries, formatGroceryItem, formatIngredient, groceryListText, groupByAisle } from "./lib/grocery";
import { buildIcs, cookingEvent, eventsForPlan, googleCalendarUrl, shoppingEvent, type CalendarEvent } from "./lib/ics";
import { buildPlan, swapMeal } from "./lib/plan";
import { proteinGroup, proteinGroupLabel, toggleProtein } from "./lib/protein";
import { explainTimeFit, homeTimeForDay, startCookBy } from "./lib/schedule";
import { loadStore, rememberPrefs, saveStore } from "./lib/storage";
import { findStore, mapsDirectionsUrl, mapsSearchUrl, mergeStores, monogram, storeSearchUrl } from "./lib/stores";
import { formatClock, formatDayLabel, isoDate } from "./lib/time";
import {
  AISLES,
  CUISINES,
  DEFAULT_PREFS,
  PROTEIN_GROUPS,
  WEEKDAYS,
  type AppStore,
  type Cuisine,
  type DayPlan,
  type Preferences,
  type ProteinGroup,
  type SavedStore,
  type TextSize,
  type ThemePref,
} from "./lib/types";
import { youtubeSearchUrl } from "./lib/youtube";

type Dest = "tonight" | "week" | "shop" | "recipes" | "settings" | "cook" | "plan" | "add-store";

const NAV: { id: Dest; label: string }[] = [
  { id: "tonight", label: "Tonight" },
  { id: "week", label: "Week" },
  { id: "shop", label: "Shop" },
  { id: "recipes", label: "Recipes" },
  { id: "settings", label: "Settings" },
];

function destFromHash(): { dest: Dest; recipeId: string | null } {
  const raw = location.hash.replace(/^#\/?/, "");
  const [head, id] = raw.split("/");
  if (head === "week" || head === "shop" || head === "recipes" || head === "settings" || head === "cook" || head === "plan") {
    return { dest: head, recipeId: head === "recipes" || head === "cook" ? (id ?? null) : null };
  }
  if (head === "add-store") return { dest: "add-store", recipeId: null };
  if (head === "recipe" && id) return { dest: "recipes", recipeId: id };
  return { dest: "tonight", recipeId: null };
}

function applyTheme(theme: ThemePref) {
  const forced = new URLSearchParams(location.search).get("theme");
  const pref = forced === "light" || forced === "dark" ? forced : theme;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#14110e" : "#f6f0e6");
}

function applyTextSize(size: TextSize) {
  document.documentElement.dataset.textSize = size;
}

function toggleNum(list: number[], value: number): number[] {
  return list.includes(value) ? list.filter((n) => n !== value) : [...list, value].sort((a, b) => a - b);
}

function toggleCuisine(list: Cuisine[], value: Cuisine): Cuisine[] {
  return list.includes(value) ? list.filter((c) => c !== value) : [...list, value];
}

function stepMinutes(step: string): number | null {
  const match = step.match(/(\d+)\s*(?:minutes|minute|min)\b/i);
  return match ? Number(match[1]) : null;
}

export default function App() {
  const [store, setStore] = useState<AppStore>(() => loadStore());
  const [{ dest, recipeId }, setRoute] = useState(() => destFromHash());
  const [draft, setDraft] = useState<Preferences>(() => store.lastPrefs);
  const [step, setStep] = useState(0);
  const [dislikeText, setDislikeText] = useState(store.lastPrefs.dislikes.join(", "));
  const [recipeQuery, setRecipeQuery] = useState("");
  const [cuisineFilter, setCuisineFilter] = useState<Cuisine | "all">("all");
  const [notice, setNotice] = useState("");
  const [cookStep, setCookStep] = useState(0);
  const [timerLeft, setTimerLeft] = useState<number | null>(null);
  const [timerOn, setTimerOn] = useState(false);

  const today = isoDate(new Date());
  const stores = mergeStores(store.stores);
  const activeStore = findStore(stores, store.store || store.defaultStoreId);

  useEffect(() => {
    const onHash = () => setRoute(destFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    saveStore(store);
    applyTheme(store.theme);
    applyTextSize(store.textSize);
  }, [store]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme(store.theme);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [store.theme]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("demo") === "1" && store.plan.length === 0) {
      const prefs = { ...DEFAULT_PREFS };
      const plan = buildPlan(prefs, today, today);
      setStore((s) => ({ ...rememberPrefs(s, prefs), plan, onboarded: true }));
      setDraft(prefs);
    }
  }, [store.plan.length, today]);

  useEffect(() => {
    if (!timerOn || timerLeft == null) return;
    const id = window.setInterval(() => {
      setTimerLeft((n) => {
        if (n == null || n <= 1) {
          setTimerOn(false);
          return 0;
        }
        return n - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerOn, timerLeft]);

  useEffect(() => {
    if (dest !== "cook") return;
    let lock: WakeLockSentinel | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> } };
    void nav.wakeLock?.request("screen").then((sentinel) => { lock = sentinel; }).catch(() => undefined);
    return () => { void lock?.release(); };
  }, [dest]);

  const prefs = store.prefs ?? store.lastPrefs;
  const groceries = useMemo(() => aggregateGroceries(store.plan), [store.plan]);
  const startTimes = useMemo(() => {
    const map: Record<string, string> = {};
    for (const day of store.plan) {
      const recipe = recipeById(day.recipeId);
      if (!recipe || day.leftoverFrom) continue;
      map[day.date] = startCookBy(prefs.dinnerTime, recipe.totalMin);
    }
    return map;
  }, [store.plan, prefs.dinnerTime]);

  const tonight = store.plan.find((d) => d.date === today) ?? store.plan[0];
  const tonightRecipe = tonight ? recipeById(tonight.recipeId) : undefined;
  const cookRecipe = recipeById(recipeId ?? tonight?.recipeId ?? "") ?? tonightRecipe;

  function go(next: Dest, id?: string) {
    location.hash = id ? `#/${next}/${id}` : `#/${next}`;
  }

  function flash(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 2400);
  }

  function generatePlan() {
    const nextPrefs: Preferences = {
      ...draft,
      dislikes: dislikeText.split(",").map((s) => s.trim()).filter(Boolean),
      cookingDays: draft.scope === "today" ? [new Date().getDay()] : draft.cookingDays,
    };
    const locked = store.plan.filter((d) => d.locked);
    const plan = buildPlan(nextPrefs, today, today, locked);
    setStore((s) => ({ ...rememberPrefs(s, nextPrefs), plan, groceryChecked: {}, pantryHave: s.pantryHave }));
    setDraft(nextPrefs);
    go("tonight");
  }

  function updatePlan(plan: DayPlan[]) {
    setStore((s) => ({ ...s, plan }));
  }

  const selectedRecipe = recipeId ? recipeById(recipeId) : undefined;
  const showNav = dest !== "cook" && dest !== "plan" && dest !== "add-store";

  return (
    <div className="app">
      {dest !== "cook" && (
        <header className="topbar">
          <div>
            <p className="eyebrow">{formatDayLabel(today)}</p>
            <h1>{dest === "tonight" ? "Tonight" : dest === "week" ? "Week" : dest === "shop" || dest === "add-store" ? "Shop" : dest === "recipes" ? "Recipes" : dest === "settings" ? "Settings" : "Plan"}</h1>
          </div>
          <p className="top-note">Dinner {formatClock(prefs.dinnerTime)}</p>
        </header>
      )}

      <main id="main" className={dest === "cook" ? "main cook-main" : "main"}>
        {notice ? <p className="toast" role="status">{notice}</p> : null}

        {!store.onboarded && dest === "tonight" && (
          <section className="hero-card onboard">
            <p className="eyebrow">Welcome</p>
            <h2>Dinner, fitted to the evening you actually have.</h2>
            <p className="lede">Choose vegetarian, tofu, beef, chicken, or seafood. Beef stays mince or burgers. Plan the week, shop once, and start cooking in time to eat by eight.</p>
            <button type="button" className="solid" onClick={() => { setStore((s) => ({ ...s, onboarded: true })); go("plan"); }}>Plan the first week</button>
          </section>
        )}

        {dest === "tonight" && store.onboarded && (
          <TonightHome
            today={today}
            plan={store.plan}
            prefs={prefs}
            tonight={tonight}
            recipe={tonightRecipe}
            onPlan={() => { setDraft(store.lastPrefs); setStep(0); go("plan"); }}
            onCook={(id) => { setCookStep(0); setTimerLeft(null); go("cook", id); }}
            onRecipe={(id) => go("recipes", id)}
          />
        )}

        {dest === "week" && (
          <WeekView
            plan={store.plan}
            prefs={prefs}
            startTimes={startTimes}
            today={today}
            groceries={groceries}
            store={activeStore}
            onSwap={(date, protein) => updatePlan(swapMeal(store.plan, date, prefs, protein))}
            onLock={(date) => updatePlan(store.plan.map((d) => (d.date === date ? { ...d, locked: !d.locked } : d)))}
            onCooked={(date) => updatePlan(store.plan.map((d) => (d.date === date ? { ...d, cooked: !d.cooked } : d)))}
            onOpenRecipe={(id) => go("recipes", id)}
            onCook={(id) => { setCookStep(0); go("cook", id); }}
            onPlan={() => { setDraft(store.lastPrefs); setStep(0); go("plan"); }}
          />
        )}

        {(dest === "shop" || dest === "add-store") && (
          <ShopView
            items={groceries}
            store={store}
            stores={stores}
            active={activeStore}
            onStore={(id) => setStore((s) => ({ ...s, store: id }))}
            onDefault={(id) => setStore((s) => ({ ...s, defaultStoreId: id, store: id }))}
            onFavourite={(id) => setStore((s) => ({
              ...s,
              favouriteStoreIds: s.favouriteStoreIds.includes(id) ? s.favouriteStoreIds.filter((x) => x !== id) : [...s.favouriteStoreIds, id],
            }))}
            onView={(shopView) => setStore((s) => ({ ...s, shopView }))}
            onCheck={(key) => setStore((s) => ({ ...s, groceryChecked: { ...s.groceryChecked, [key]: !s.groceryChecked[key] } }))}
            onPantry={(key) => setStore((s) => ({ ...s, pantryHave: { ...s.pantryHave, [key]: !s.pantryHave[key] } }))}
            onAdd={() => go("add-store")}
            onCopy={async () => {
              const ok = await copyText(groceryListText(groceries, { pantryHave: store.pantryHave, storeName: activeStore.name }));
              flash(ok ? "Grocery list copied" : "Could not copy");
            }}
            onShare={async () => {
              const text = groceryListText(groceries, { pantryHave: store.pantryHave, storeName: activeStore.name });
              if (navigator.share) {
                try { await navigator.share({ title: "Grocery list", text }); return; } catch { /* copy fallback */ }
              }
              const ok = await copyText(text);
              flash(ok ? "Grocery list copied" : "Could not share");
            }}
            onNearMe={() => {
              if (!navigator.geolocation) {
                window.open(mapsSearchUrl(), "_blank", "noopener");
                return;
              }
              navigator.geolocation.getCurrentPosition(
                (pos) => window.open(mapsSearchUrl(pos.coords.latitude, pos.coords.longitude), "_blank", "noopener"),
                () => window.open(mapsSearchUrl(), "_blank", "noopener"),
              );
            }}
          />
        )}

        {dest === "recipes" && !selectedRecipe && (
          <RecipeList query={recipeQuery} setQuery={setRecipeQuery} cuisine={cuisineFilter} setCuisine={setCuisineFilter} onOpen={(id) => go("recipes", id)} />
        )}

        {dest === "recipes" && selectedRecipe && (
          <RecipeDetail
            recipeId={selectedRecipe.id}
            servings={prefs.servings}
            onBack={() => go("recipes")}
            onCook={() => { setCookStep(0); go("cook", selectedRecipe.id); }}
          />
        )}

        {dest === "cook" && cookRecipe && (
          <CookMode
            recipeId={cookRecipe.id}
            servings={tonight?.servings ?? prefs.servings}
            step={cookStep}
            setStep={setCookStep}
            timerLeft={timerLeft}
            timerOn={timerOn}
            onStartTimer={(mins) => { setTimerLeft(mins * 60); setTimerOn(true); }}
            onToggleTimer={() => setTimerOn((v) => !v)}
            onClose={() => go("tonight")}
          />
        )}

        {dest === "settings" && (
          <SettingsView
            store={store}
            setStore={setStore}
            onClear={() => {
              setStore((s) => ({ ...s, prefs: null, plan: [], groceryChecked: {} }));
              flash("Plan cleared. Preferences stay as defaults.");
            }}
          />
        )}
      </main>

      {dest === "plan" && (
        <PlanSheet
          draft={draft}
          setDraft={setDraft}
          step={step}
          setStep={setStep}
          dislikeText={dislikeText}
          setDislikeText={setDislikeText}
          onGenerate={generatePlan}
          onClose={() => go(store.plan.length ? "tonight" : "tonight")}
        />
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
          }}
          onNearMe={() => {
            if (!navigator.geolocation) {
              window.open(mapsSearchUrl(), "_blank", "noopener");
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (pos) => window.open(mapsSearchUrl(pos.coords.latitude, pos.coords.longitude), "_blank", "noopener"),
              () => window.open(mapsSearchUrl(), "_blank", "noopener"),
            );
          }}
        />
      )}

      {showNav && (
        <nav className="tabbar" aria-label="Main">
          {NAV.map((item) => (
            <a key={item.id} href={`#/${item.id}`} className={dest === item.id ? "tab active" : "tab"} aria-current={dest === item.id ? "page" : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}

function TonightHome({
  today, plan, prefs, tonight, recipe, onPlan, onCook, onRecipe,
}: {
  today: string;
  plan: DayPlan[];
  prefs: Preferences;
  tonight?: DayPlan;
  recipe?: ReturnType<typeof recipeById>;
  onPlan: () => void;
  onCook: (id: string) => void;
  onRecipe: (id: string) => void;
}) {
  if (!tonight || !recipe) {
    return (
      <section className="hero-card">
        <p className="eyebrow">No plan yet</p>
        <h2>Start with tonight.</h2>
        <p className="lede">A few questions, then a week of meals that fit the time between getting home and dinner.</p>
        <button type="button" className="solid" onClick={onPlan}>Plan this week</button>
      </section>
    );
  }
  const home = homeTimeForDay(tonight.weekday, prefs.workDays, prefs.workHomeTime, prefs.offHomeTime);
  const start = tonight.leftoverFrom ? prefs.dinnerTime : startCookBy(prefs.dinnerTime, recipe.totalMin);
  const fit = explainTimeFit(home, prefs.dinnerTime, tonight.leftoverFrom ? 10 : recipe.totalMin);
  return (
    <section>
      <article className="hero-card">
        <button type="button" className="art-btn" onClick={() => onRecipe(recipe.id)}>
          <DishArt recipe={recipe} />
        </button>
        <div className="hero-copy">
          <p className="eyebrow">{tonight.leftoverFrom ? "Leftover tonight" : `Dinner at ${formatClock(prefs.dinnerTime)}`}</p>
          <h2>{recipe.title}</h2>
          <p className="meta">{recipe.totalMin} min · {tonight.servings} servings · {recipe.nutrition.proteinG} g protein</p>
          <p className="timing">
            {tonight.leftoverFrom
              ? `Reheat and eat at ${formatClock(prefs.dinnerTime)}.`
              : `Start cooking ${formatClock(start)}, eat at ${formatClock(prefs.dinnerTime)}.`}
          </p>
          <ol className="time-line">
            <li><span>Home</span>{formatClock(home)}</li>
            <li><span>Start</span>{formatClock(start)}</li>
            <li><span>Eat</span>{formatClock(prefs.dinnerTime)}</li>
          </ol>
          <p className="hint">{fit.summary}</p>
        </div>
        {!tonight.leftoverFrom && <button type="button" className="solid" onClick={() => onCook(recipe.id)}>Start cooking</button>}
      </article>

      <div className="week-strip" aria-label="This week">
        {plan.map((day) => {
          const meal = recipeById(day.recipeId);
          if (!meal) return null;
          return (
            <a key={day.date} className={day.date === today ? "strip-card on" : "strip-card"} href="#/week">
              <DishArt recipe={meal} />
              <span>{formatDayLabel(day.date).split(",")[0]}</span>
              <strong>{meal.title}</strong>
            </a>
          );
        })}
      </div>
      <button type="button" className="ghost wide" onClick={onPlan}>Plan this week</button>
    </section>
  );
}

function PlanSheet(props: {
  draft: Preferences;
  setDraft: (p: Preferences) => void;
  step: number;
  setStep: (n: number) => void;
  dislikeText: string;
  setDislikeText: (s: string) => void;
  onGenerate: () => void;
  onClose: () => void;
}) {
  const { draft, setDraft, step, setStep } = props;
  const titles = ["This week or just today?", "What are you in the mood for?", "Which proteins this time?", "How many servings?", "Which days are you cooking?", "Anything to skip?", "When can you cook and shop?"];
  return (
    <div className="sheet-scrim" role="dialog" aria-labelledby="plan-title">
      <div className="sheet">
        <div className="sheet-handle" />
        <div className="sheet-top">
          <p className="eyebrow">Planning · {step + 1} of 7</p>
          <button type="button" className="text-btn" onClick={props.onClose}>Close</button>
        </div>
        <h2 id="plan-title">{titles[step]}</h2>
        <p className="lede">Last answers are filled in. Change only what is different this time.</p>

        {step === 0 && (
          <div className="choice-grid">
            <button type="button" className={draft.scope === "week" ? "choice on" : "choice"} onClick={() => setDraft({ ...draft, scope: "week" })}>Whole week</button>
            <button type="button" className={draft.scope === "today" ? "choice on" : "choice"} onClick={() => setDraft({ ...draft, scope: "today" })}>Just today</button>
          </div>
        )}
        {step === 1 && (
          <div className="chip-wrap">
            {CUISINES.map((c) => (
              <button key={c.id} type="button" className={draft.cuisines.includes(c.id) ? "chip on" : "chip"} aria-pressed={draft.cuisines.includes(c.id)} onClick={() => setDraft({ ...draft, cuisines: toggleCuisine(draft.cuisines, c.id) })}>{c.label}</button>
            ))}
          </div>
        )}
        {step === 2 && (
          <ProteinPicker
            selected={draft.proteins}
            onToggle={(id) => setDraft({ ...draft, proteins: toggleProtein(draft.proteins, id) })}
          />
        )}
        {step === 3 && (
          <div className="stepper">
            <button type="button" className="icon-btn" aria-label="Fewer servings" onClick={() => setDraft({ ...draft, servings: Math.max(1, draft.servings - 1) })}>−</button>
            <p className="stepper-value">{draft.servings} {draft.servings === 1 ? "serving" : "servings"}</p>
            <button type="button" className="icon-btn" aria-label="More servings" onClick={() => setDraft({ ...draft, servings: Math.min(8, draft.servings + 1) })}>+</button>
          </div>
        )}
        {step === 4 && (
          <>
            <div className="chip-wrap">
              {WEEKDAYS.map((label, i) => (
                <button key={label} type="button" className={draft.cookingDays.includes(i) ? "chip on" : "chip"} onClick={() => setDraft({ ...draft, cookingDays: toggleNum(draft.cookingDays, i) })}>{label.slice(0, 3)}</button>
              ))}
            </div>
            <p className="subhead">Long work days</p>
            <div className="chip-wrap">
              {WEEKDAYS.map((label, i) => (
                <button key={label} type="button" className={draft.workDays.includes(i) ? "chip on" : "chip"} onClick={() => setDraft({ ...draft, workDays: toggleNum(draft.workDays, i) })}>{label.slice(0, 3)}</button>
              ))}
            </div>
          </>
        )}
        {step === 5 && (
          <label className="field">Dislikes, separated by commas
            <input value={props.dislikeText} onChange={(e) => props.setDislikeText(e.target.value)} placeholder="eggplant, mushroom" />
          </label>
        )}
        {step === 6 && (
          <div className="stack">
            <label className="field">Home on work days<input type="time" value={draft.workHomeTime} onChange={(e) => setDraft({ ...draft, workHomeTime: e.target.value })} /></label>
            <label className="field">Home on other days<input type="time" value={draft.offHomeTime} onChange={(e) => setDraft({ ...draft, offHomeTime: e.target.value })} /></label>
            <label className="field">Dinner time<input type="time" value={draft.dinnerTime} onChange={(e) => setDraft({ ...draft, dinnerTime: e.target.value })} /></label>
            <label className="field">Grocery day
              <select value={draft.shopDay} onChange={(e) => setDraft({ ...draft, shopDay: Number(e.target.value) })}>
                {WEEKDAYS.map((label, i) => <option key={label} value={i}>{label}</option>)}
              </select>
            </label>
            <label className="field">Grocery time<input type="time" value={draft.shopTime} onChange={(e) => setDraft({ ...draft, shopTime: e.target.value })} /></label>
            <p className="timing">{explainTimeFit(draft.workHomeTime, draft.dinnerTime).summary}</p>
          </div>
        )}
        <div className="wizard-nav">
          <button type="button" className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          {step < 6 ? <button type="button" className="solid" onClick={() => setStep(step + 1)}>Continue</button> : <button type="button" className="solid" onClick={props.onGenerate}>Build the plan</button>}
        </div>
      </div>
    </div>
  );
}

function WeekView(props: {
  plan: DayPlan[];
  prefs: Preferences;
  startTimes: Record<string, string>;
  today: string;
  groceries: ReturnType<typeof aggregateGroceries>;
  store: SavedStore;
  onSwap: (date: string, protein?: ProteinGroup) => void;
  onLock: (date: string) => void;
  onCooked: (date: string) => void;
  onOpenRecipe: (id: string) => void;
  onCook: (id: string) => void;
  onPlan: () => void;
}) {
  if (props.plan.length === 0) {
    return (
      <section className="hero-card">
        <h2>No plan yet</h2>
        <p className="lede">Answer a few questions and the week will fill in around your evenings.</p>
        <button type="button" className="solid" onClick={props.onPlan}>Start planning</button>
      </section>
    );
  }
  const events = eventsForPlan(props.plan, props.prefs, props.today, props.groceries, props.store, props.startTimes);
  return (
    <section>
      <div className="section-head">
        <p className="lede">Swap, lock, or mark a meal cooked. Locked meals stay when you replan.</p>
        <button type="button" className="ghost" onClick={props.onPlan}>Replan</button>
      </div>
      <div className="card-list">
        {props.plan.map((day) => {
          const recipe = recipeById(day.recipeId);
          if (!recipe) return null;
          const home = homeTimeForDay(day.weekday, props.prefs.workDays, props.prefs.workHomeTime, props.prefs.offHomeTime);
          const start = day.leftoverFrom ? props.prefs.dinnerTime : (props.startTimes[day.date] ?? startCookBy(props.prefs.dinnerTime, recipe.totalMin));
          return (
            <article key={day.date} className={day.cooked ? "meal-card cooked" : "meal-card"}>
              <DishArt recipe={recipe} />
              <div>
                <p className="eyebrow">{formatDayLabel(day.date)}</p>
                <h3><button type="button" className="linkish" onClick={() => props.onOpenRecipe(recipe.id)}>{recipe.title}</button></h3>
                <p className="meta">{recipe.totalMin} min · {day.servings} servings · {proteinGroupLabel(proteinGroup(recipe.protein))}</p>
                <p className="timing">{day.leftoverFrom ? `Leftover. Eat at ${formatClock(props.prefs.dinnerTime)}.` : `Start ${formatClock(start)} · home ${formatClock(home)}`}</p>
                {day.batchCook ? <p className="tag">Double batch for a busy night.</p> : null}
                <div className="row-actions">
                  <button type="button" className="ghost" onClick={() => props.onSwap(day.date)} disabled={day.locked || Boolean(day.leftoverFrom)}>Swap</button>
                  <label className="swap-protein">
                    <span className="sr-only">Swap to a protein</span>
                    <select
                      aria-label={`Swap ${recipe.title} to a protein`}
                      disabled={day.locked || Boolean(day.leftoverFrom)}
                      defaultValue=""
                      onChange={(e) => {
                        const value = e.target.value as ProteinGroup | "";
                        if (value) props.onSwap(day.date, value);
                        e.target.value = "";
                      }}
                    >
                      <option value="">Swap to…</option>
                      {PROTEIN_GROUPS.map((group) => (
                        <option key={group.id} value={group.id}>Swap to a {group.label.toLowerCase()} dish</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="ghost" onClick={() => props.onLock(day.date)}>{day.locked ? "Unlock" : "Lock"}</button>
                  <button type="button" className="ghost" onClick={() => props.onCooked(day.date)}>{day.cooked ? "Undo" : "Cooked"}</button>
                  {!day.leftoverFrom && <button type="button" className="ghost" onClick={() => props.onCook(recipe.id)}>Cook</button>}
                </div>
                {!day.leftoverFrom && <CalendarButtons event={cookingEvent(day, recipe, start)} filename={`cook-${day.date}.ics`} />}
              </div>
            </article>
          );
        })}
      </div>
      <div className="panel">
        <h3>Calendar</h3>
        <p className="lede">One file for shopping at {props.store.name}{props.store.address ? `, ${props.store.address}` : ""} plus every cooking session.</p>
        <button type="button" className="solid" onClick={() => void shareOrDownloadIcs("cook-by-eight-week.ics", buildIcs(events))}>Add all to Calendar</button>
        <CalendarButtons event={shoppingEvent(props.prefs, props.today, props.groceries, props.store)} filename="grocery-shop.ics" />
      </div>
    </section>
  );
}

function CalendarButtons({ event, filename }: { event: CalendarEvent; filename: string }) {
  return (
    <div className="row-actions">
      <button type="button" className="ghost" onClick={() => void shareOrDownloadIcs(filename, buildIcs([event]))}>Calendar file</button>
      <a className="ghost link-btn" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">Google Calendar</a>
    </div>
  );
}

function ShopView(props: {
  items: ReturnType<typeof aggregateGroceries>;
  store: AppStore;
  stores: SavedStore[];
  active: SavedStore;
  onStore: (id: string) => void;
  onDefault: (id: string) => void;
  onFavourite: (id: string) => void;
  onView: (view: "aisles" | "list") => void;
  onCheck: (key: string) => void;
  onPantry: (key: string) => void;
  onAdd: () => void;
  onCopy: () => void;
  onShare: () => void;
  onNearMe: () => void;
}) {
  const favourites = props.stores.filter((s) => props.store.favouriteStoreIds.includes(s.id));
  const groups = groupByAisle(props.items);
  const packed = props.items.filter((item) => props.store.groceryChecked[item.key] || props.store.pantryHave[item.key]).length;
  const staples = props.items.filter((item) => item.staple);
  return (
    <section>
      <div className="store-scroll" role="listbox" aria-label="Favourite stores">
        {favourites.map((s) => (
          <button key={s.id} type="button" className={props.active.id === s.id ? "store-chip on" : "store-chip"} onClick={() => props.onStore(s.id)}>
            <span className="mono">{monogram(s.name)}</span>
            <span>{s.name}</span>
            {props.store.defaultStoreId === s.id ? <span className="star" aria-label="Default store">★</span> : null}
          </button>
        ))}
      </div>
      <div className="shop-actions" role="toolbar" aria-label="Store actions">
        <button type="button" className="shop-action" onClick={props.onAdd} aria-label="Add a store">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span>Add</span>
        </button>
        <button type="button" className="shop-action" onClick={props.onNearMe} aria-label="Near me">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="11" r="2" fill="currentColor" /></svg>
          <span>Near me</span>
        </button>
        <button type="button" className="shop-action" onClick={() => props.onDefault(props.active.id)} aria-label="Make default">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          <span>Default</span>
        </button>
        <a className="shop-action" href={mapsDirectionsUrl(props.active.address ? `${props.active.name} ${props.active.address}` : `${props.active.name} Toronto`)} target="_blank" rel="noreferrer" aria-label="Directions">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>Directions</span>
        </a>
      </div>
      <div className="shop-views">
        <div className="view-toggle" role="group" aria-label="Grocery view">
          <button type="button" className={props.store.shopView === "aisles" ? "chip on" : "chip"} onClick={() => props.onView("aisles")}>Aisles</button>
          <button type="button" className={props.store.shopView === "list" ? "chip on" : "chip"} onClick={() => props.onView("list")}>List</button>
        </div>
        <button type="button" className="ghost" onClick={props.onCopy}>Copy</button>
        <button type="button" className="ghost" onClick={props.onShare}>Share</button>
      </div>
      {props.items.length === 0 ? <p className="lede">Build a plan first, then the list fills in.</p> : null}
      {props.store.shopView === "aisles" && props.items.length > 0 && (
        <>
          <div className="progress">
            <span>{packed} of {props.items.length} packed</span>
            <div className="progress-track" aria-hidden="true">
              <i style={{ width: `${Math.round((packed / props.items.length) * 100)}%` }} />
            </div>
          </div>
          {staples.length > 0 && (
            <div className="pantry">
              <p>Pantry staples</p>
              <div>
                {staples.map((item) => (
                  <button key={item.key} type="button" className={props.store.pantryHave[item.key] ? "chip on" : "chip"} onClick={() => props.onPantry(item.key)}>{item.name}</button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
      {AISLES.map((aisle) => {
        const visible = props.store.shopView === "aisles" ? groups[aisle.id].filter((item) => !item.staple) : groups[aisle.id];
        if (visible.length === 0) return null;
        return (
          <section key={aisle.id} className="aisle">
            <h3>{aisle.label} <em>{visible.length}</em></h3>
            {visible.map((item) => {
              const have = Boolean(props.store.pantryHave[item.key]);
              const done = Boolean(props.store.groceryChecked[item.key]);
              return (
                <div key={item.key} className={have || done ? "groc-row dim" : "groc-row"}>
                  <label className="cx-check">
                    <input type="checkbox" checked={done} onChange={() => props.onCheck(item.key)} />
                    <span className="cx-box" aria-hidden="true" />
                    <span>{formatGroceryItem(item)}</span>
                  </label>
                  <a className="search-ico" href={storeSearchUrl(props.active, item.search)} target="_blank" rel="noreferrer" aria-label={`Search ${props.active.name} for ${item.search}`}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </a>
                  {props.store.shopView === "list" && (
                    <button type="button" className="text-btn" onClick={() => props.onPantry(item.key)}>{have ? "Need" : "Have"}</button>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
      <details className="panel">
        <summary>All stores</summary>
        <div className="chip-wrap">
          {props.stores.map((s) => (
            <button key={s.id} type="button" className={props.store.favouriteStoreIds.includes(s.id) ? "chip on" : "chip"} onClick={() => props.onFavourite(s.id)}>{s.name}</button>
          ))}
        </div>
      </details>
    </section>
  );
}

function AddStoreSheet({ onClose, onSave, onNearMe }: { onClose: () => void; onSave: (store: SavedStore) => void; onNearMe: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [template, setTemplate] = useState("");
  return (
    <div className="sheet-scrim" role="dialog" aria-labelledby="add-store-title">
      <form className="sheet" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onSave({ id: `custom-${Date.now()}`, name: name.trim(), address: address.trim() || undefined, searchTemplate: template.trim() || undefined, custom: true });
      }}>
        <div className="sheet-handle" />
        <div className="sheet-top">
          <h2 id="add-store-title">Add a store</h2>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </div>
        <p className="lede">Save a shop you actually use. A search URL can include {"{q}"} for the item.</p>
        <label className="field">Store name<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label className="field">Branch or address<input value={address} onChange={(e) => setAddress(e.target.value)} /></label>
        <label className="field">Search URL template<input value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="https://example.com/search?q={q}" /></label>
        <div className="row-actions">
          <button type="button" className="ghost" onClick={onNearMe}>Find stores near me</button>
          <button type="submit" className="solid">Save store</button>
        </div>
      </form>
    </div>
  );
}

function RecipeList(props: { query: string; setQuery: (s: string) => void; cuisine: Cuisine | "all"; setCuisine: (c: Cuisine | "all") => void; onOpen: (id: string) => void }) {
  const q = props.query.trim().toLowerCase();
  const rows = RECIPES.filter((r) => (props.cuisine === "all" || r.cuisine === props.cuisine) && (!q || `${r.title} ${r.cuisine} ${r.protein}`.toLowerCase().includes(q)));
  return (
    <section>
      <p className="lede">Vegetarian, tofu, beef mince or burgers, chicken, and seafood. The planner only uses the proteins you select.</p>
      <label className="field">Search<input value={props.query} onChange={(e) => props.setQuery(e.target.value)} placeholder="daal, paneer, burger" /></label>
      <div className="chip-wrap">
        <button type="button" className={props.cuisine === "all" ? "chip on" : "chip"} onClick={() => props.setCuisine("all")}>All</button>
        {CUISINES.map((c) => <button key={c.id} type="button" className={props.cuisine === c.id ? "chip on" : "chip"} onClick={() => props.setCuisine(c.id)}>{c.label}</button>)}
      </div>
      <div className="card-list">
        {rows.map((recipe) => (
          <article key={recipe.id} className="meal-card">
            <DishArt recipe={recipe} />
            <div>
              <h3><button type="button" className="linkish" onClick={() => props.onOpen(recipe.id)}>{recipe.title}</button></h3>
              <p className="meta">{CUISINES.find((c) => c.id === recipe.cuisine)?.label} · {proteinGroupLabel(proteinGroup(recipe.protein))} · {recipe.totalMin} min</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function RecipeDetail({ recipeId, servings, onBack, onCook }: { recipeId: string; servings: number; onBack: () => void; onCook: () => void }) {
  const recipe = recipeById(recipeId);
  const [scaleTo, setScaleTo] = useState(servings);
  if (!recipe) return <p>Recipe not found.</p>;
  const factor = scaleTo / recipe.servings;
  return (
    <article className="recipe-detail">
      <button type="button" className="text-btn" onClick={onBack}>Back to recipes</button>
      <DishArt recipe={recipe} />
      <p className="eyebrow">{CUISINES.find((c) => c.id === recipe.cuisine)?.label}</p>
      <h2>{recipe.title}</h2>
      <p className="meta">{recipe.totalMin} min total · {recipe.activeMin} min active · {recipe.nutrition.proteinG} g protein</p>
      <p className="lede">{recipe.nutrition.note}</p>
      <div className="row-actions">
        <a className="solid link-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how</a>
        <button type="button" className="ghost" onClick={onCook}>Cook mode</button>
      </div>
      <div className="stepper compact">
        <button type="button" className="icon-btn" aria-label="Fewer servings" onClick={() => setScaleTo(Math.max(1, scaleTo - 1))}>−</button>
        <p className="stepper-value">{scaleTo} servings</p>
        <button type="button" className="icon-btn" aria-label="More servings" onClick={() => setScaleTo(Math.min(8, scaleTo + 1))}>+</button>
      </div>
      <h3>Ingredients</h3>
      <ul>{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(ing.qty * factor, ing.unit, ing.name)}</li>)}</ul>
      <h3>Steps</h3>
      <ol>{recipe.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      {recipe.leftoverNote ? <p className="hint">{recipe.leftoverNote}</p> : null}
    </article>
  );
}

function CookMode(props: {
  recipeId: string;
  servings: number;
  step: number;
  setStep: (n: number) => void;
  timerLeft: number | null;
  timerOn: boolean;
  onStartTimer: (mins: number) => void;
  onToggleTimer: () => void;
  onClose: () => void;
}) {
  const recipe = recipeById(props.recipeId);
  if (!recipe) return null;
  const step = recipe.steps[props.step] ?? recipe.steps[0]!;
  const mins = stepMinutes(step);
  const clock = props.timerLeft == null ? null : `${Math.floor(props.timerLeft / 60)}:${String(props.timerLeft % 60).padStart(2, "0")}`;
  return (
    <section className="cookmode">
      <div className="cook-progress" aria-hidden="true"><span style={{ width: `${((props.step + 1) / recipe.steps.length) * 100}%` }} /></div>
      <p className="eyebrow">Step {props.step + 1} of {recipe.steps.length} · screen stays awake</p>
      <h1>{recipe.title}</h1>
      <p className="cook-step">{step}</p>
      {mins ? (
        <div className="inline-timer">
          <strong>{clock ?? `${mins}:00`}</strong>
          <button type="button" className="ghost" onClick={() => (props.timerLeft == null ? props.onStartTimer(mins) : props.onToggleTimer())}>
            {props.timerOn ? "Pause timer" : props.timerLeft ? "Resume timer" : `Start ${mins} min timer`}
          </button>
        </div>
      ) : null}
      <a className="text-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how</a>
      <div className="cook-nav">
        <button type="button" className="ghost" onClick={props.onClose}>Close</button>
        <button type="button" className="ghost" disabled={props.step === 0} onClick={() => props.setStep(props.step - 1)}>Back</button>
        <button type="button" className="solid" disabled={props.step >= recipe.steps.length - 1} onClick={() => props.setStep(props.step + 1)}>Next step</button>
      </div>
    </section>
  );
}

function ProteinPicker({ selected, onToggle }: { selected: ProteinGroup[]; onToggle: (id: ProteinGroup) => void }) {
  return (
    <div className="protein-picker">
      <p className="lede">Vegetarian, tofu, and beef are the usual default. Chicken and seafood stay off unless you turn them on.</p>
      <div className="chip-wrap">
        {PROTEIN_GROUPS.map((group) => (
          <button
            key={group.id}
            type="button"
            className={selected.includes(group.id) ? "chip on" : "chip"}
            aria-pressed={selected.includes(group.id)}
            onClick={() => onToggle(group.id)}
          >
            {group.label}
          </button>
        ))}
      </div>
      <p className="hint">{PROTEIN_GROUPS.filter((group) => selected.includes(group.id)).map((group) => group.hint).join(" · ")}</p>
    </div>
  );
}

function SettingsView({ store, setStore, onClear }: { store: AppStore; setStore: (fn: (s: AppStore) => AppStore) => void; onClear: () => void }) {
  return (
    <section className="panel">
      <p className="lede">Everything stays on this device. There is no account.</p>
      <fieldset className="field">
        <legend>Default proteins</legend>
        <ProteinPicker
          selected={store.prefs?.proteins ?? store.lastPrefs.proteins}
          onToggle={(id) => setStore((s) => {
            const current = s.prefs?.proteins ?? s.lastPrefs.proteins;
            const proteins = toggleProtein(current, id);
            return {
              ...s,
              lastPrefs: { ...s.lastPrefs, proteins },
              prefs: s.prefs ? { ...s.prefs, proteins } : s.prefs,
            };
          })}
        />
      </fieldset>
      <fieldset className="field">
        <legend>Theme</legend>
        <div className="chip-wrap">
          {(["system", "light", "dark"] as ThemePref[]).map((theme) => (
            <button key={theme} type="button" className={store.theme === theme ? "chip on" : "chip"} onClick={() => setStore((s) => ({ ...s, theme }))}>{theme}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Text size</legend>
        <div className="chip-wrap">
          {(["small", "medium", "large", "xlarge"] as TextSize[]).map((size) => (
            <button key={size} type="button" className={store.textSize === size ? "chip on" : "chip"} onClick={() => setStore((s) => ({ ...s, textSize: size }))}>{size === "xlarge" ? "extra large" : size}</button>
          ))}
        </div>
      </fieldset>
      <p className="hint">Beef stays mince or burgers. Chicken and seafood stay off until you choose them. These defaults apply the next time you plan, and swaps can still pick a protein for one meal.</p>
      <button type="button" className="ghost" onClick={onClear}>Clear this week’s plan</button>
    </section>
  );
}
