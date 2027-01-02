import { useState } from "react";
import { formatClock, formatDayLabel } from "../lib/time";
import { startCookBy } from "../lib/schedule";
import { youtubeSearchUrl } from "../lib/youtube";
import { AISLES } from "../lib/types";
import { groupByAisle, formatGroceryItem } from "../lib/grocery";
import { DishArt } from "./art";
import { AddStoreSheet, Check, DevDot, StorePicker, homeFor, mealFor, usePlanData } from "./shared";
import { CONCEPT_STORES, storeSearchUrl } from "./stores";

type Screen = "home" | "week" | "cook" | "groceries" | "add-store" | "plan";

export function DaylineApp({ screen }: { screen: Screen }) {
  const { today, plan, groceries, tonight, recipe, prefs } = usePlanData();
  const [storeId, setStoreId] = useState("loblaws");
  const store = CONCEPT_STORES.find((s) => s.id === storeId) ?? CONCEPT_STORES[0]!;
  const start = startCookBy(prefs.dinnerTime, recipe.totalMin);
  const home = homeFor(tonight);
  const groups = groupByAisle(groceries);
  const total = groceries.length;
  const staples = groceries.filter((g) => g.staple).slice(0, 6);

  return (
    <div className="dayline">
      <header className="dl-head">
        <div>
          <p>Dayline</p>
          <h1>{formatDayLabel(today)}</h1>
        </div>
        <nav aria-label="Dayline">
          <a className={screen === "home" || screen === "week" ? "on" : ""} href="/?concept=c#/home">Day</a>
          <a className={screen === "cook" ? "on" : ""} href="/?concept=c#/cook">Cook</a>
          <a className={screen === "groceries" || screen === "add-store" ? "on" : ""} href="/?concept=c#/groceries">Aisles</a>
        </nav>
      </header>

      {(screen === "home" || screen === "week") && (
        <main className="track">
          <ol className="timeline">
            <li>
              <span className="dot" />
              <div>
                <p className="when">Shop · Sunday 11:00 AM</p>
                <strong>Loblaws run</strong>
              </div>
            </li>
            <li>
              <span className="dot" />
              <div>
                <p className="when">Home · {formatClock(home)}</p>
                <strong>Settle for 10 minutes</strong>
              </div>
            </li>
            <li className="meal-stop">
              <span className="dot hot" />
              <article className="meal-card">
                <DishArt recipe={recipe} />
                <div>
                  <p className="when">Start cooking · {formatClock(start)}</p>
                  <h2>{recipe.title}</h2>
                  <p>{recipe.totalMin} min · {tonight.servings} servings</p>
                  <a href="/?concept=c#/cook">Open cook mode</a>
                </div>
              </article>
            </li>
            <li>
              <span className="dot" />
              <div>
                <p className="when">Eat · {formatClock(prefs.dinnerTime)}</p>
                <strong>Dinner on the table</strong>
              </div>
            </li>
          </ol>

          {screen === "week" && (
            <section className="later">
              <h2>Later this week</h2>
              {plan.slice(1, 5).map((day) => {
                const meal = mealFor(day);
                return (
                  <article key={day.date} className="later-row">
                    <span>{formatDayLabel(day.date).split(",")[0]}</span>
                    <strong>{meal.title}</strong>
                    <em>{formatClock(startCookBy(prefs.dinnerTime, meal.totalMin))}</em>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      )}

      {screen === "cook" && (
        <main className="dl-cook">
          <p className="when">Now cooking</p>
          <h2>{recipe.title}</h2>
          <div className="step-rail">
            {recipe.steps.map((step, i) => (
              <article key={step} className={i === 1 ? "on" : ""}>
                <span>{i + 1}</span>
                <p>{step}</p>
              </article>
            ))}
          </div>
          <div className="timer-bar"><strong>08:00</strong> simmer remaining</div>
          <a href={youtubeSearchUrl(recipe.title)}>Watch how</a>
        </main>
      )}

      {(screen === "groceries" || screen === "add-store") && (
        <main className="aisle-map">
          <div className="progress-line">
            <span>0 of {total} packed</span>
            <i style={{ width: "8%" }} />
          </div>
          <StorePicker storeId={storeId} onStore={setStoreId} onAdd={() => { location.href = "/?concept=c#/add-store"; }} />
          <div className="pantry">
            <p>Already in the pantry</p>
            <div>
              {staples.map((item) => <span key={item.key}>{item.name}</span>)}
            </div>
          </div>
          <div className="map-grid">
            {AISLES.map((aisle) => {
              const rows = groups[aisle.id];
              if (rows.length === 0) return null;
              return (
                <section key={aisle.id}>
                  <h3>{aisle.label}<em>{rows.length}</em></h3>
                  {rows.slice(0, 3).map((item) => (
                    <div key={item.key} className="map-row">
                      <Check checked={false} onChange={() => undefined} label={formatGroceryItem(item)} />
                      <a href={storeSearchUrl(store, item.search)} aria-label={`Search ${item.search}`}>⌕</a>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </main>
      )}

      {screen === "add-store" && <AddStoreSheet onClose={() => { location.href = "/?concept=c#/groceries"; }} />}
      <DevDot concept="c" />
    </div>
  );
}
