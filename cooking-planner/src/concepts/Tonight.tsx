import { useState } from "react";
import { formatClock, formatDayLabel } from "../lib/time";
import { startCookBy } from "../lib/schedule";
import { youtubeSearchUrl } from "../lib/youtube";
import { DishArt } from "./art";
import { AddStoreSheet, DevDot, GroceryRows, StorePicker, homeFor, mealFor, startLabel, useCountdown, usePlanData } from "./shared";
import { CONCEPT_STORES } from "./stores";

type Screen = "home" | "week" | "cook" | "groceries" | "add-store" | "plan";

export function TonightApp({ screen }: { screen: Screen }) {
  const { today, plan, groceries, tonight, recipe, prefs } = usePlanData();
  const start = startCookBy(prefs.dinnerTime, recipe.totalMin);
  const count = useCountdown(start);
  const [storeId, setStoreId] = useState("loblaws");
  const store = CONCEPT_STORES.find((s) => s.id === storeId) ?? CONCEPT_STORES[0]!;
  const cook = screen === "cook";
  const sheet = screen === "add-store" || screen === "plan";

  if (cook) {
    return (
      <div className="tonight cookmode">
        <div className="cook-progress" aria-hidden="true"><span style={{ width: "50%" }} /></div>
        <p className="eyebrow">Step 2 of {recipe.steps.length} · screen stays awake</p>
        <h1>{recipe.title}</h1>
        <p className="cook-step">{recipe.steps[1]}</p>
        <div className="inline-timer">
          <strong>08:00</strong>
          <span>Simmer · tap to pause</span>
        </div>
        <a className="text-link" href={youtubeSearchUrl(recipe.title)}>Watch how</a>
        <div className="cook-nav">
          <a href="/?concept=a#/home">Close</a>
          <button type="button">Next step</button>
        </div>
        <DevDot concept="a" />
      </div>
    );
  }

  return (
    <div className="tonight">
      <header className="t-head">
        <p className="eyebrow">{formatDayLabel(today)}</p>
        <h1>Tonight</h1>
      </header>

      {screen === "home" && (
        <main>
          <article className="hero-card">
            <DishArt recipe={recipe} />
            <div className="hero-copy">
              <p className="eyebrow">Dinner at {formatClock(prefs.dinnerTime)}</p>
              <h2>{recipe.title}</h2>
              <p>{recipe.totalMin} min · {tonight.servings} servings</p>
            </div>
            <div className="ring-wrap" aria-label={`Time until cooking starts: ${count.label}`}>
              <svg viewBox="0 0 120 120" className="ring">
                <circle cx="60" cy="60" r="52" className="ring-bg" />
                <circle cx="60" cy="60" r="52" className="ring-fg" style={{ strokeDasharray: 327, strokeDashoffset: `${327 * (1 - count.progress)}` }} />
              </svg>
              <div className="ring-label">
                <strong>{count.label}</strong>
                <span>until {formatClock(start)}</span>
              </div>
            </div>
            <a className="solid-btn wide" href="/?concept=a#/cook">Start cooking</a>
          </article>

          <div className="week-strip" aria-label="This week">
            {plan.map((day) => {
              const meal = mealFor(day);
              return (
                <a key={day.date} className={day.date === today ? "strip-card on" : "strip-card"} href="/?concept=a#/week">
                  <DishArt recipe={meal} />
                  <span>{formatDayLabel(day.date).split(",")[0]}</span>
                  <strong>{meal.title}</strong>
                </a>
              );
            })}
          </div>
          <button type="button" className="ghost-btn wide" onClick={() => { location.href = "/?concept=a#/plan"; }}>Plan this week</button>
        </main>
      )}

      {screen === "week" && (
        <main className="t-week">
          <h2>The week, in order</h2>
          {plan.map((day) => {
            const meal = mealFor(day);
            return (
              <article key={day.date} className="t-day">
                <DishArt recipe={meal} />
                <div>
                  <p className="eyebrow">{formatDayLabel(day.date)}</p>
                  <h3>{meal.title}</h3>
                  <p>{startLabel(day, meal, prefs.dinnerTime)} · home {formatClock(homeFor(day))}</p>
                  <div className="mini-actions"><span>Swap</span><span>Lock</span><span>Cooked</span></div>
                </div>
              </article>
            );
          })}
        </main>
      )}

      {(screen === "groceries" || screen === "add-store") && (
        <main>
          <h2>Shop</h2>
          <StorePicker storeId={storeId} onStore={setStoreId} onAdd={() => { location.href = "/?concept=a#/add-store"; }} />
          <GroceryRows groceries={groceries} store={store} />
        </main>
      )}

      {screen === "plan" && (
        <div className="sheet-scrim">
          <div className="sheet">
            <div className="sheet-handle" />
            <h2>What sounds good?</h2>
            <p>One decision at a time. Last answers are already filled in.</p>
            <div className="chip-row">
              <span className="pill on">Pakistani / Desi</span>
              <span className="pill on">Indian</span>
              <span className="pill">Italian</span>
            </div>
            <a className="solid-btn wide" href="/?concept=a#/home">Continue</a>
          </div>
        </div>
      )}

      {screen === "add-store" && <AddStoreSheet onClose={() => { location.href = "/?concept=a#/groceries"; }} />}

      {!sheet && (
        <nav className="t-nav" aria-label="Tonight">
          <a className={screen === "home" ? "on" : ""} href="/?concept=a#/home">Tonight</a>
          <a className={screen === "week" ? "on" : ""} href="/?concept=a#/week">Week</a>
          <a className={screen === "groceries" ? "on" : ""} href="/?concept=a#/groceries">Shop</a>
        </nav>
      )}
      <DevDot concept="a" />
    </div>
  );
}
