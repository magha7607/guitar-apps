import { useEffect, useMemo, useState } from "react";
import { RECIPES, recipeById } from "./data/recipes";
import { copyText, shareOrDownloadIcs } from "./lib/download";
import { aggregateGroceries, formatIngredient, groceryListText, groupByAisle } from "./lib/grocery";
import { buildIcs, cookingEvent, eventsForPlan, googleCalendarUrl, shoppingEvent, type CalendarEvent } from "./lib/ics";
import { buildPlan, swapMeal } from "./lib/plan";
import { explainTimeFit, homeTimeForDay, startCookBy } from "./lib/schedule";
import { loadStore, rememberPrefs, saveStore } from "./lib/storage";
import { storeLabel, storeSearchUrl } from "./lib/stores";
import { formatClock, formatDayLabel, isoDate, startOfWeekSunday } from "./lib/time";
import {
  AISLES,
  CUISINES,
  DEFAULT_PREFS,
  WEEKDAYS,
  type AppStore,
  type Cuisine,
  type DayPlan,
  type Preferences,
  type StoreId,
  type TextSize,
  type ThemePref,
} from "./lib/types";
import { youtubeSearchUrl } from "./lib/youtube";

type Dest = "plan" | "week" | "groceries" | "recipes" | "settings";

const NAV: { id: Dest; label: string }[] = [
  { id: "plan", label: "Plan" },
  { id: "week", label: "Week" },
  { id: "groceries", label: "Groceries" },
  { id: "recipes", label: "Recipes" },
  { id: "settings", label: "Settings" },
];

function destFromHash(): { dest: Dest; recipeId: string | null } {
  const raw = location.hash.replace(/^#\/?/, "");
  const [head, id] = raw.split("/");
  if (head === "week" || head === "groceries" || head === "recipes" || head === "settings") {
    return { dest: head, recipeId: head === "recipes" ? (id ?? null) : null };
  }
  if (head === "recipe" && id) return { dest: "recipes", recipeId: id };
  return { dest: "plan", recipeId: null };
}

function applyTheme(theme: ThemePref) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#1B2420" : "#F4EFE6");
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

export default function App() {
  const [store, setStore] = useState<AppStore>(() => loadStore());
  const [{ dest, recipeId }, setRoute] = useState(() => destFromHash());
  const [draft, setDraft] = useState<Preferences>(() => store.lastPrefs);
  const [step, setStep] = useState(0);
  const [dislikeText, setDislikeText] = useState(store.lastPrefs.dislikes.join(", "));
  const [recipeQuery, setRecipeQuery] = useState("");
  const [cuisineFilter, setCuisineFilter] = useState<Cuisine | "all">("all");
  const [notice, setNotice] = useState("");

  const today = isoDate(new Date());
  const weekStart = startOfWeekSunday(new Date());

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
      const plan = buildPlan(prefs, today, weekStart);
      setStore((s) => ({ ...rememberPrefs(s, prefs), plan }));
      setDraft(prefs);
    }
  }, [store.plan.length, today, weekStart]);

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
    const plan = buildPlan(nextPrefs, today, weekStart, locked);
    setStore((s) => ({ ...rememberPrefs(s, nextPrefs), plan, groceryChecked: {}, pantryHave: s.pantryHave }));
    setDraft(nextPrefs);
    go("week");
  }

  function updatePlan(plan: DayPlan[]) {
    setStore((s) => ({ ...s, plan }));
  }

  const selectedRecipe = recipeId ? recipeById(recipeId) : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Toronto weeknights</p>
          <h1>Cook by Eight</h1>
        </div>
        <p className="top-note">Dinner {formatClock(prefs.dinnerTime)}</p>
      </header>

      <main id="main" className="main">
        {notice ? <p className="toast" role="status">{notice}</p> : null}

        {dest === "plan" && (
          <PlanWizard
            draft={draft}
            setDraft={setDraft}
            step={step}
            setStep={setStep}
            dislikeText={dislikeText}
            setDislikeText={setDislikeText}
            onGenerate={generatePlan}
            hasPlan={store.plan.length > 0}
            onOpenWeek={() => go("week")}
          />
        )}

        {dest === "week" && (
          <WeekView
            plan={store.plan}
            prefs={prefs}
            startTimes={startTimes}
            onSwap={(date) => updatePlan(swapMeal(store.plan, date, prefs))}
            onLock={(date) => updatePlan(store.plan.map((d) => (d.date === date ? { ...d, locked: !d.locked } : d)))}
            onCooked={(date) => updatePlan(store.plan.map((d) => (d.date === date ? { ...d, cooked: !d.cooked } : d)))}
            onOpenRecipe={(id) => go("recipes", id)}
            onPlan={() => { setStep(0); go("plan"); }}
            storeId={store.store}
            groceries={groceries}
            weekStart={weekStart}
            startTimesMap={startTimes}
          />
        )}

        {dest === "groceries" && (
          <GroceryView
            items={groceries}
            storeId={store.store}
            checked={store.groceryChecked}
            pantryHave={store.pantryHave}
            onStore={(id) => setStore((s) => ({ ...s, store: id }))}
            onCheck={(key) => setStore((s) => ({ ...s, groceryChecked: { ...s.groceryChecked, [key]: !s.groceryChecked[key] } }))}
            onPantry={(key) => setStore((s) => ({ ...s, pantryHave: { ...s.pantryHave, [key]: !s.pantryHave[key] } }))}
            onCopy={async () => {
              const ok = await copyText(groceryListText(groceries, { pantryHave: store.pantryHave, storeName: storeLabel(store.store) }));
              flash(ok ? "Grocery list copied" : "Could not copy");
            }}
            onShare={async () => {
              const text = groceryListText(groceries, { pantryHave: store.pantryHave, storeName: storeLabel(store.store) });
              if (navigator.share) {
                try { await navigator.share({ title: "Grocery list", text }); return; } catch { /* copy fallback */ }
              }
              const ok = await copyText(text);
              flash(ok ? "Grocery list copied" : "Could not share");
            }}
          />
        )}

        {dest === "recipes" && !selectedRecipe && (
          <RecipeList
            query={recipeQuery}
            setQuery={setRecipeQuery}
            cuisine={cuisineFilter}
            setCuisine={setCuisineFilter}
            onOpen={(id) => go("recipes", id)}
          />
        )}

        {dest === "recipes" && selectedRecipe && (
          <RecipeDetail recipeId={selectedRecipe.id} servings={prefs.servings} onBack={() => go("recipes")} />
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

      <nav className="tabbar" aria-label="Main">
        {NAV.map((item) => (
          <a
            key={item.id}
            href={`#/${item.id}`}
            className={dest === item.id ? "tab active" : "tab"}
            aria-current={dest === item.id ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}

function PlanWizard(props: {
  draft: Preferences;
  setDraft: (p: Preferences) => void;
  step: number;
  setStep: (n: number) => void;
  dislikeText: string;
  setDislikeText: (s: string) => void;
  onGenerate: () => void;
  hasPlan: boolean;
  onOpenWeek: () => void;
}) {
  const { draft, setDraft, step, setStep } = props;
  const titles = [
    "This week or just today?",
    "What are you in the mood for?",
    "How many servings?",
    "Which days are you cooking?",
    "Anything to skip?",
    "When can you cook and shop?",
  ];

  return (
    <section className="panel" aria-labelledby="plan-title">
      <p className="kicker">Planning</p>
      <h2 id="plan-title">{titles[step]}</h2>
      <p className="lede">Last answers are filled in. Change only what is different this time.</p>
      {props.hasPlan ? (
        <button type="button" className="text-btn" onClick={props.onOpenWeek}>Open the current week plan</button>
      ) : null}

      {step === 0 && (
        <div className="choice-grid">
          <button type="button" className={draft.scope === "week" ? "choice on" : "choice"} onClick={() => setDraft({ ...draft, scope: "week" })}>
            Whole week
          </button>
          <button type="button" className={draft.scope === "today" ? "choice on" : "choice"} onClick={() => setDraft({ ...draft, scope: "today" })}>
            Just today
          </button>
        </div>
      )}

      {step === 1 && (
        <div className="chip-wrap" role="group" aria-label="Cuisines">
          {CUISINES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={draft.cuisines.includes(c.id) ? "chip on" : "chip"}
              aria-pressed={draft.cuisines.includes(c.id)}
              onClick={() => setDraft({ ...draft, cuisines: toggleCuisine(draft.cuisines, c.id) })}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="stepper">
          <button type="button" className="icon-btn" aria-label="Fewer servings" onClick={() => setDraft({ ...draft, servings: Math.max(1, draft.servings - 1) })}>−</button>
          <p className="stepper-value" aria-live="polite">{draft.servings} {draft.servings === 1 ? "serving" : "servings"}</p>
          <button type="button" className="icon-btn" aria-label="More servings" onClick={() => setDraft({ ...draft, servings: Math.min(8, draft.servings + 1) })}>+</button>
          <p className="hint">Use 1 when you are alone, 2 or more when your daughter is with you.</p>
        </div>
      )}

      {step === 3 && draft.scope === "week" && (
        <>
          <div className="chip-wrap" role="group" aria-label="Cooking days">
            {WEEKDAYS.map((label, i) => (
              <button
                key={label}
                type="button"
                className={draft.cookingDays.includes(i) ? "chip on" : "chip"}
                aria-pressed={draft.cookingDays.includes(i)}
                onClick={() => setDraft({ ...draft, cookingDays: toggleNum(draft.cookingDays, i) })}
              >
                {label.slice(0, 3)}
              </button>
            ))}
          </div>
          <p className="subhead">Long work days</p>
          <div className="chip-wrap" role="group" aria-label="Work days">
            {WEEKDAYS.map((label, i) => (
              <button
                key={label}
                type="button"
                className={draft.workDays.includes(i) ? "chip on" : "chip"}
                aria-pressed={draft.workDays.includes(i)}
                onClick={() => setDraft({ ...draft, workDays: toggleNum(draft.workDays, i) })}
              >
                {label.slice(0, 3)}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 3 && draft.scope === "today" && (
        <p className="hint">Today only. The planner will pick one meal that fits the time you have left.</p>
      )}

      {step === 4 && (
        <label className="field">
          Dislikes, separated by commas
          <input
            value={props.dislikeText}
            onChange={(e) => props.setDislikeText(e.target.value)}
            placeholder="eggplant, mushroom"
            autoComplete="off"
          />
        </label>
      )}

      {step === 5 && (
        <div className="stack">
          <label className="field">
            Home on work days
            <input type="time" value={draft.workHomeTime} onChange={(e) => setDraft({ ...draft, workHomeTime: e.target.value })} />
          </label>
          <label className="field">
            Home on other days
            <input type="time" value={draft.offHomeTime} onChange={(e) => setDraft({ ...draft, offHomeTime: e.target.value })} />
          </label>
          <label className="field">
            Dinner time
            <input type="time" value={draft.dinnerTime} onChange={(e) => setDraft({ ...draft, dinnerTime: e.target.value })} />
          </label>
          <label className="field">
            Grocery day
            <select value={draft.shopDay} onChange={(e) => setDraft({ ...draft, shopDay: Number(e.target.value) })}>
              {WEEKDAYS.map((label, i) => <option key={label} value={i}>{label}</option>)}
            </select>
          </label>
          <label className="field">
            Grocery time
            <input type="time" value={draft.shopTime} onChange={(e) => setDraft({ ...draft, shopTime: e.target.value })} />
          </label>
          <TimeMath prefs={draft} />
        </div>
      )}

      <div className="wizard-nav">
        <button type="button" className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {step < 5 ? (
          <button type="button" className="primary" onClick={() => setStep(step + 1)}>Continue</button>
        ) : (
          <button type="button" className="primary" onClick={props.onGenerate}>Build the plan</button>
        )}
      </div>
    </section>
  );
}

function TimeMath({ prefs }: { prefs: Preferences }) {
  const work = explainTimeFit(prefs.workHomeTime, prefs.dinnerTime);
  const off = explainTimeFit(prefs.offHomeTime, prefs.dinnerTime);
  return (
    <div className="math" aria-live="polite">
      <p><strong>Work nights.</strong> {work.summary} {work.recipeLine}</p>
      <p><strong>Other nights.</strong> {off.summary} {off.recipeLine}</p>
    </div>
  );
}

function WeekView(props: {
  plan: DayPlan[];
  prefs: Preferences;
  startTimes: Record<string, string>;
  onSwap: (date: string) => void;
  onLock: (date: string) => void;
  onCooked: (date: string) => void;
  onOpenRecipe: (id: string) => void;
  onPlan: () => void;
  storeId: StoreId;
  groceries: ReturnType<typeof aggregateGroceries>;
  weekStart: string;
  startTimesMap: Record<string, string>;
}) {
  if (props.plan.length === 0) {
    return (
      <section className="panel">
        <h2>No plan yet</h2>
        <p className="lede">Answer a few questions and the week will fill in around your evenings.</p>
        <button type="button" className="primary" onClick={props.onPlan}>Start planning</button>
      </section>
    );
  }

  const events = eventsForPlan(props.plan, props.prefs, props.weekStart, props.groceries, props.storeId, props.startTimesMap);

  return (
    <section>
      <div className="section-head">
        <div>
          <p className="kicker">This plan</p>
          <h2>Week</h2>
        </div>
        <button type="button" className="ghost" onClick={props.onPlan}>Replan</button>
      </div>
      <div className="card-list">
        {props.plan.map((day) => {
          const recipe = recipeById(day.recipeId);
          if (!recipe) return null;
          const home = homeTimeForDay(day.weekday, props.prefs.workDays, props.prefs.workHomeTime, props.prefs.offHomeTime);
          const fit = explainTimeFit(home, props.prefs.dinnerTime, day.leftoverFrom ? 10 : recipe.totalMin);
          const start = day.leftoverFrom ? props.prefs.dinnerTime : (props.startTimes[day.date] ?? startCookBy(props.prefs.dinnerTime, recipe.totalMin));
          return (
            <article key={day.date} className={day.cooked ? "meal-card cooked" : "meal-card"}>
              <p className="kicker">{formatDayLabel(day.date)}</p>
              <h3>
                <button type="button" className="linkish" onClick={() => props.onOpenRecipe(recipe.id)}>{recipe.title}</button>
              </h3>
              <p className="meta">{CUISINES.find((c) => c.id === recipe.cuisine)?.label} · {recipe.totalMin} min · {day.servings} servings</p>
              {day.leftoverFrom ? (
                <p className="math-line">Leftover from {formatDayLabel(day.leftoverFrom)}. Reheat and eat at {formatClock(props.prefs.dinnerTime)}.</p>
              ) : (
                <p className="math-line">Start cooking by {formatClock(start).replace(" ", "\u00a0")} to eat at {formatClock(props.prefs.dinnerTime).replace(" ", "\u00a0")}.</p>
              )}
              <p className="hint">{fit.summary}</p>
              {day.batchCook ? <p className="tag">Cook a double batch — leftover covers a busy night.</p> : null}
              {day.locked ? <p className="tag">Locked</p> : null}
              <div className="row-actions">
                <button type="button" className="ghost" onClick={() => props.onSwap(day.date)} disabled={day.locked || Boolean(day.leftoverFrom)}>Swap</button>
                <button type="button" className="ghost" onClick={() => props.onLock(day.date)}>{day.locked ? "Unlock" : "Lock"}</button>
                <button type="button" className="ghost" onClick={() => props.onCooked(day.date)}>{day.cooked ? "Undo cooked" : "Mark cooked"}</button>
              </div>
              {!day.leftoverFrom ? (
                <CalendarButtons
                  event={cookingEvent(day, recipe, start)}
                  filename={`cook-${day.date}.ics`}
                />
              ) : null}
            </article>
          );
        })}
      </div>
      <div className="panel tight">
        <h3>Calendar</h3>
        <p className="lede">Download one file for shopping plus every cooking session, or add events one at a time. On iPhone, open the file to add it to Apple Calendar.</p>
        <button
          type="button"
          className="primary"
          onClick={() => void shareOrDownloadIcs("cook-by-eight-week.ics", buildIcs(events))}
        >
          Add all to Calendar
        </button>
        <CalendarButtons event={shoppingEvent(props.prefs, props.weekStart, props.groceries, props.storeId)} filename="grocery-shop.ics" />
      </div>
    </section>
  );
}

function CalendarButtons({ event, filename }: { event: CalendarEvent; filename: string }) {
  return (
    <div className="row-actions">
      <button type="button" className="ghost" onClick={() => void shareOrDownloadIcs(filename, buildIcs([event]))}>
        Calendar file
      </button>
      <a className="ghost link-btn" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
        Google Calendar
      </a>
    </div>
  );
}

function GroceryView(props: {
  items: ReturnType<typeof aggregateGroceries>;
  storeId: StoreId;
  checked: Record<string, boolean>;
  pantryHave: Record<string, boolean>;
  onStore: (id: StoreId) => void;
  onCheck: (key: string) => void;
  onPantry: (key: string) => void;
  onCopy: () => void;
  onShare: () => void;
}) {
  const groups = groupByAisle(props.items);
  return (
    <section>
      <p className="kicker">Shopping</p>
      <h2>Groceries</h2>
      <div className="store-picker" role="group" aria-label="Store">
        <button type="button" className={props.storeId === "loblaws" ? "choice on" : "choice"} onClick={() => props.onStore("loblaws")}>Loblaws</button>
        <button type="button" className={props.storeId === "foodbasics" ? "choice on" : "choice"} onClick={() => props.onStore("foodbasics")}>Food Basics</button>
      </div>
      <div className="row-actions">
        <button type="button" className="ghost" onClick={props.onCopy}>Copy list</button>
        <button type="button" className="ghost" onClick={props.onShare}>Share list</button>
      </div>
      {props.items.length === 0 ? <p className="lede">Build a plan first, then the list fills in.</p> : null}
      {AISLES.map((aisle) => {
        const rows = groups[aisle.id];
        if (rows.length === 0) return null;
        return (
          <div key={aisle.id} className="aisle">
            <h3>{aisle.label}</h3>
            <ul className="grocery-list">
              {rows.map((item) => {
                const have = Boolean(props.pantryHave[item.key]);
                const done = Boolean(props.checked[item.key]);
                return (
                  <li key={item.key} className={have || done ? "grocery-item dim" : "grocery-item"}>
                    <label className="check">
                      <input type="checkbox" checked={done} onChange={() => props.onCheck(item.key)} />
                      <span>{formatIngredient(item.qty, item.unit, item.name)}</span>
                    </label>
                    <div className="item-links">
                      <a href={storeSearchUrl(props.storeId, item.search)} target="_blank" rel="noreferrer">
                        Search {storeLabel(props.storeId)}
                      </a>
                      <button type="button" className="text-btn" onClick={() => props.onPantry(item.key)}>
                        {have ? "Need to buy" : "I already have this"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function RecipeList(props: {
  query: string;
  setQuery: (s: string) => void;
  cuisine: Cuisine | "all";
  setCuisine: (c: Cuisine | "all") => void;
  onOpen: (id: string) => void;
}) {
  const q = props.query.trim().toLowerCase();
  const rows = RECIPES.filter((r) => {
    if (props.cuisine !== "all" && r.cuisine !== props.cuisine) return false;
    if (!q) return true;
    return `${r.title} ${r.cuisine} ${r.protein}`.toLowerCase().includes(q);
  });
  return (
    <section>
      <p className="kicker">{RECIPES.length} recipes</p>
      <h2>Recipes</h2>
      <p className="lede">No chicken, no seafood. Meat is mince or burgers only.</p>
      <label className="field">
        Search
        <input value={props.query} onChange={(e) => props.setQuery(e.target.value)} placeholder="daal, paneer, burger" />
      </label>
      <div className="chip-wrap">
        <button type="button" className={props.cuisine === "all" ? "chip on" : "chip"} onClick={() => props.setCuisine("all")}>All</button>
        {CUISINES.map((c) => (
          <button key={c.id} type="button" className={props.cuisine === c.id ? "chip on" : "chip"} onClick={() => props.setCuisine(c.id)}>{c.label}</button>
        ))}
      </div>
      <div className="card-list">
        {rows.map((recipe) => (
          <article key={recipe.id} className="meal-card">
            <h3>
              <button type="button" className="linkish" onClick={() => props.onOpen(recipe.id)}>{recipe.title}</button>
            </h3>
            <p className="meta">{CUISINES.find((c) => c.id === recipe.cuisine)?.label} · {recipe.totalMin} min · {recipe.protein}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function RecipeDetail({ recipeId, servings, onBack }: { recipeId: string; servings: number; onBack: () => void }) {
  const recipe = recipeById(recipeId);
  const [scaleTo, setScaleTo] = useState(servings);
  if (!recipe) return <p>Recipe not found.</p>;
  const factor = scaleTo / recipe.servings;
  return (
    <article className="recipe-detail">
      <button type="button" className="text-btn" onClick={onBack}>Back to recipes</button>
      <p className="kicker">{CUISINES.find((c) => c.id === recipe.cuisine)?.label}</p>
      <h2>{recipe.title}</h2>
      <p className="meta">{recipe.totalMin} min total · {recipe.activeMin} min active · {recipe.nutrition.proteinG} g protein</p>
      <p className="lede">{recipe.nutrition.note} About {recipe.nutrition.kcal} kcal per serving.</p>
      <a className="primary link-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">
        Watch how
      </a>
      <div className="stepper compact">
        <button type="button" className="icon-btn" aria-label="Fewer servings" onClick={() => setScaleTo(Math.max(1, scaleTo - 1))}>−</button>
        <p className="stepper-value">{scaleTo} servings</p>
        <button type="button" className="icon-btn" aria-label="More servings" onClick={() => setScaleTo(Math.min(8, scaleTo + 1))}>+</button>
      </div>
      <h3>Ingredients</h3>
      <ul className="plain-list">
        {recipe.ingredients.map((ing) => (
          <li key={ing.name + ing.unit}>{formatIngredient(ing.qty * factor, ing.unit, ing.name)}</li>
        ))}
      </ul>
      <h3>Steps</h3>
      <ol className="steps">
        {recipe.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      {recipe.leftoverNote ? <p className="hint">{recipe.leftoverNote}</p> : null}
    </article>
  );
}

function SettingsView({ store, setStore, onClear }: { store: AppStore; setStore: (fn: (s: AppStore) => AppStore) => void; onClear: () => void }) {
  return (
    <section className="panel">
      <p className="kicker">On this device</p>
      <h2>Settings</h2>
      <fieldset className="field">
        <legend>Theme</legend>
        <div className="chip-wrap">
          {(["system", "light", "dark"] as ThemePref[]).map((theme) => (
            <button key={theme} type="button" className={store.theme === theme ? "chip on" : "chip"} onClick={() => setStore((s) => ({ ...s, theme }))}>
              {theme}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Text size</legend>
        <div className="chip-wrap">
          {(["small", "medium", "large", "xlarge"] as TextSize[]).map((size) => (
            <button key={size} type="button" className={store.textSize === size ? "chip on" : "chip"} onClick={() => setStore((s) => ({ ...s, textSize: size }))}>
              {size === "xlarge" ? "extra large" : size}
            </button>
          ))}
        </div>
      </fieldset>
      <p className="hint">Diet rules stay on: no chicken, no seafood, meat only as mince or burgers. Everything is stored locally. There is no account.</p>
      <button type="button" className="ghost" onClick={onClear}>Clear this week’s plan</button>
    </section>
  );
}
