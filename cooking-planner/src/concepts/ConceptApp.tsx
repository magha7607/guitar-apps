import { useMemo, useState } from "react";
import { RECIPES, recipeById } from "../data/recipes";
import { aggregateGroceries, formatGroceryItem, groupByAisle } from "../lib/grocery";
import { buildPlan } from "../lib/plan";
import { explainTimeFit, homeTimeForDay, startCookBy } from "../lib/schedule";
import { formatClock, formatDayLabel, isoDate } from "../lib/time";
import { AISLES, CUISINES, DEFAULT_PREFS } from "../lib/types";
import { youtubeSearchUrl } from "../lib/youtube";
import { DishArt } from "./DishArt";
import { CONCEPT_STORES, mapsDirectionsUrl, mapsSearchUrl, storeSearchUrl } from "./stores";
import "./concepts.css";

type ConceptId = "a" | "b" | "c";
type Screen = "home" | "week" | "cook" | "groceries";

const CONCEPTS: { id: ConceptId; name: string; tag: string }[] = [
  { id: "a", name: "Saffron Table", tag: "Warm editorial cookbook" },
  { id: "b", name: "Night Market", tag: "Bold modern colour" },
  { id: "c", name: "Quiet Bowl", tag: "Calm minimal" },
];

function parseRoute(): { gallery: boolean; concept: ConceptId; screen: Screen } {
  const raw = location.hash.replace(/^#\/?/, "");
  if (raw === "concepts" || raw === "concept") return { gallery: true, concept: "a", screen: "home" };
  const parts = raw.split("/");
  const concept = parts[1] === "b" || parts[1] === "c" ? parts[1] : "a";
  const screen = parts[2] === "week" || parts[2] === "cook" || parts[2] === "groceries" ? parts[2] : "home";
  return { gallery: false, concept, screen };
}

export default function ConceptApp() {
  const route = parseRoute();
  const today = isoDate(new Date());
  const plan = useMemo(() => buildPlan(DEFAULT_PREFS, today, today), [today]);
  const groceries = useMemo(() => aggregateGroceries(plan), [plan]);
  const tonight = plan[0];
  const recipe = recipeById(tonight?.recipeId ?? "masoor-daal") ?? RECIPES[0]!;
  const [storeId, setStoreId] = useState("loblaws");
  const store = CONCEPT_STORES.find((s) => s.id === storeId) ?? CONCEPT_STORES[0]!;

  if (route.gallery) {
    return (
      <div className="concept-gallery">
        <p className="cg-kicker">Cook by Eight · design concepts</p>
        <h1>Three directions</h1>
        <p>Pick a direction after reviewing the iPhone screens. Nothing here is published.</p>
        <div className="cg-list">
          {CONCEPTS.map((c) => (
            <a key={c.id} className="cg-card" href={`#/concept/${c.id}/home`}>
              <strong>{c.name}</strong>
              <span>{c.tag}</span>
            </a>
          ))}
        </div>
      </div>
    );
  }

  const meta = CONCEPTS.find((c) => c.id === route.concept)!;
  const home = homeTimeForDay(tonight?.weekday ?? new Date().getDay(), DEFAULT_PREFS.workDays, DEFAULT_PREFS.workHomeTime, DEFAULT_PREFS.offHomeTime);
  const fit = explainTimeFit(home, DEFAULT_PREFS.dinnerTime, recipe.totalMin);
  const start = startCookBy(DEFAULT_PREFS.dinnerTime, recipe.totalMin);

  return (
    <div className={`concept concept-${route.concept}`} data-concept={route.concept}>
      <header className="c-top">
        <div>
          <p className="c-kicker">{meta.name}</p>
          <h1>Cook by Eight</h1>
        </div>
        <a className="c-switch" href="#/concepts">Concepts</a>
      </header>

      <main className="c-main">
        {route.screen === "home" && (
          <section>
            <p className="c-kicker">Tonight · {formatDayLabel(today)}</p>
            <div className="c-hero">
              <DishArt cuisine={recipe.cuisine} title={recipe.title} />
              <div>
                <h2>{recipe.title}</h2>
                <p>{CUISINES.find((c) => c.id === recipe.cuisine)?.label} · {recipe.totalMin} min</p>
                <p className="c-math">Start cooking by {formatClock(start)} to eat at {formatClock(DEFAULT_PREFS.dinnerTime)}.</p>
              </div>
            </div>
            <p className="c-lede">{fit.summary}</p>
            <div className="c-actions">
              <a className="c-primary" href={`#/concept/${route.concept}/cook`}>Start Cook mode</a>
              <a className="c-ghost" href={`#/concept/${route.concept}/week`}>See the week</a>
            </div>
            <div className="c-panel">
              <h3>Plan this week</h3>
              <p>Cuisines, servings, home time, and dinner by 8:00 PM. Last answers stay as defaults.</p>
              <div className="c-chips">
                {DEFAULT_PREFS.cuisines.map((id) => (
                  <span key={id} className="c-chip on">{CUISINES.find((c) => c.id === id)?.label}</span>
                ))}
              </div>
            </div>
          </section>
        )}

        {route.screen === "week" && (
          <section>
            <p className="c-kicker">This plan</p>
            <h2>Week</h2>
            <div className="c-stack">
              {plan.slice(0, 4).map((day) => {
                const meal = recipeById(day.recipeId);
                if (!meal) return null;
                const dayHome = homeTimeForDay(day.weekday, DEFAULT_PREFS.workDays, DEFAULT_PREFS.workHomeTime, DEFAULT_PREFS.offHomeTime);
                const dayStart = day.leftoverFrom ? DEFAULT_PREFS.dinnerTime : startCookBy(DEFAULT_PREFS.dinnerTime, meal.totalMin);
                return (
                  <article key={day.date} className="c-card">
                    <DishArt cuisine={meal.cuisine} title={meal.title} />
                    <div>
                      <p className="c-kicker">{formatDayLabel(day.date)}</p>
                      <h3>{meal.title}</h3>
                      <p>{meal.totalMin} min · {day.servings} servings</p>
                      <p className="c-math">
                        {day.leftoverFrom
                          ? `Leftover. Eat at ${formatClock(DEFAULT_PREFS.dinnerTime)}.`
                          : `Start cooking by ${formatClock(dayStart)} · home ${formatClock(dayHome)}`}
                      </p>
                      <div className="c-mini">
                        <span>Swap</span><span>Lock</span><span>Cooked</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {route.screen === "cook" && (
          <section className="c-cook">
            <p className="c-kicker">Cook mode · step 2 of {recipe.steps.length}</p>
            <h2>{recipe.title}</h2>
            <DishArt cuisine={recipe.cuisine} title={recipe.title} />
            <p className="c-step">{recipe.steps[1]}</p>
            <div className="c-timer" aria-label="Step timer">
              <strong>12:00</strong>
              <span>Simmer timer</span>
            </div>
            <p className="c-tip">Prep-ahead: rinse the lentils while the onion softens. Pantry: salt, cumin, oil.</p>
            <a className="c-primary" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how</a>
            <div className="c-actions">
              <button type="button" className="c-ghost">Previous step</button>
              <button type="button" className="c-primary">Next step</button>
            </div>
          </section>
        )}

        {route.screen === "groceries" && (
          <section>
            <p className="c-kicker">Shopping</p>
            <h2>Groceries</h2>
            <p className="c-lede">Favourite stores, a default, and a Maps search for shops near you.</p>
            <div className="c-stores" role="listbox" aria-label="Favourite stores">
              {CONCEPT_STORES.slice(0, 8).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={storeId === s.id ? "c-chip on" : "c-chip"}
                  onClick={() => setStoreId(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <p className="c-storeline">
              Default: {store.name}
              {" · "}
              <a href={mapsDirectionsUrl(`${store.name} Toronto`)}>Directions</a>
              {" · "}
              <a href={mapsSearchUrl()}>Find stores near me</a>
            </p>
            {AISLES.map((aisle) => {
              const rows = groupByAisle(groceries)[aisle.id].slice(0, aisle.id === "produce" ? 4 : 0);
              if (rows.length === 0) return null;
              return (
                <div key={aisle.id} className="c-panel">
                  <h3>{aisle.label}</h3>
                  <ul className="c-list">
                    {rows.map((item) => (
                      <li key={item.key}>
                        <label>
                          <input type="checkbox" />
                          <span>{formatGroceryItem(item)}</span>
                        </label>
                        <a href={storeSearchUrl(store, item.search)}>Search {store.name}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}
      </main>

      <nav className="c-tabs" aria-label="Concept screens">
        {(["home", "week", "cook", "groceries"] as Screen[]).map((screen) => (
          <a
            key={screen}
            href={`#/concept/${route.concept}/${screen}`}
            className={route.screen === screen ? "on" : ""}
          >
            {screen === "home" ? "Plan" : screen === "cook" ? "Cook" : screen[0]!.toUpperCase() + screen.slice(1)}
          </a>
        ))}
      </nav>
    </div>
  );
}
