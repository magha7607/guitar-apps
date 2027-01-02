import { useState } from "react";
import { formatClock, formatDayLabel } from "../lib/time";
import { startCookBy } from "../lib/schedule";
import { formatIngredient } from "../lib/grocery";
import { youtubeSearchUrl } from "../lib/youtube";
import { CUISINES } from "../lib/types";
import { DishArt } from "./art";
import { AddStoreSheet, DevDot, GroceryRows, StorePicker, mealFor, usePlanData } from "./shared";
import { CONCEPT_STORES } from "./stores";

type Screen = "home" | "week" | "cook" | "groceries" | "add-store" | "plan";

export function CookbookApp({ screen }: { screen: Screen }) {
  const { plan, groceries, recipe, prefs } = usePlanData();
  const [storeId, setStoreId] = useState("loblaws");
  const store = CONCEPT_STORES.find((s) => s.id === storeId) ?? CONCEPT_STORES[0]!;
  const feature = plan[0]!;
  const featureMeal = mealFor(feature);

  return (
    <div className="cookbook">
      <header className="cb-mast">
        <p>Cook by Eight</p>
        <nav aria-label="Cookbook">
          <a className={screen === "week" || screen === "home" ? "on" : ""} href="/?concept=b#/week">This week</a>
          <a className={screen === "cook" ? "on" : ""} href="/?concept=b#/cook">Recipe</a>
          <a className={screen === "plan" ? "on" : ""} href="/?concept=b#/plan">Plan</a>
          <a className={screen === "groceries" || screen === "add-store" ? "on" : ""} href="/?concept=b#/groceries">Market</a>
        </nav>
      </header>

      {(screen === "home" || screen === "week") && (
        <main className="spread">
          <p className="folio">Issue · the week ahead</p>
          <article className="feature">
            <DishArt recipe={featureMeal} />
            <div>
              <p className="folio">{formatDayLabel(feature.date)}</p>
              <h1>{featureMeal.title}</h1>
              <p className="deck">{featureMeal.nutrition.note} Start cooking by {formatClock(startCookBy(prefs.dinnerTime, featureMeal.totalMin))}.</p>
              <a href="/?concept=b#/cook">Open the recipe</a>
            </div>
          </article>
          <div className="spread-grid">
            {plan.slice(1, 5).map((day) => {
              const meal = mealFor(day);
              return (
                <article key={day.date} className="spread-card">
                  <DishArt recipe={meal} />
                  <p className="folio">{formatDayLabel(day.date)}</p>
                  <h2>{meal.title}</h2>
                  <p>{CUISINES.find((c) => c.id === meal.cuisine)?.label} · {meal.totalMin} min</p>
                </article>
              );
            })}
          </div>
        </main>
      )}

      {screen === "cook" && (
        <main className="recipe-page">
          <p className="folio">{CUISINES.find((c) => c.id === recipe.cuisine)?.label}</p>
          <h1>{recipe.title}</h1>
          <DishArt recipe={recipe} />
          <p className="deck">{recipe.nutrition.note} Serves {prefs.servings}. {recipe.totalMin} minutes.</p>
          <div className="recipe-cols">
            <section>
              <h2>Ingredients</h2>
              <ul>
                {recipe.ingredients.slice(0, 8).map((ing) => (
                  <li key={ing.name}>{formatIngredient(ing.qty * (prefs.servings / recipe.servings), ing.unit, ing.name)}</li>
                ))}
              </ul>
            </section>
            <section>
              <h2>Method</h2>
              <ol>
                {recipe.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </section>
          </div>
          <a className="watch" href={youtubeSearchUrl(recipe.title)}>Watch how</a>
        </main>
      )}

      {screen === "plan" && (
        <main className="wizard">
          <p className="folio">Question 2 of 6</p>
          <h1>Which kitchens are you craving?</h1>
          <p className="deck">Choose as many as you like. We will rotate them so the week does not repeat itself.</p>
          <div className="wizard-choices">
            {CUISINES.map((c) => (
              <button key={c.id} type="button" className={prefs.cuisines.includes(c.id) ? "on" : ""}>{c.label}</button>
            ))}
          </div>
          <a className="watch" href="/?concept=b#/week">Continue</a>
        </main>
      )}

      {(screen === "groceries" || screen === "add-store") && (
        <main className="market">
          <p className="folio">Market list</p>
          <h1>What to bring home</h1>
          <StorePicker storeId={storeId} onStore={setStoreId} onAdd={() => { location.href = "/?concept=b#/add-store"; }} />
          <GroceryRows groceries={groceries} store={store} />
        </main>
      )}

      {screen === "add-store" && <AddStoreSheet onClose={() => { location.href = "/?concept=b#/groceries"; }} />}
      <DevDot concept="b" />
    </div>
  );
}
