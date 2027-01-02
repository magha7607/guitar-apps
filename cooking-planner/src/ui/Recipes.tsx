import { useDeferredValue, useState } from "react";
import { DishArt } from "../art";
import { RECIPES } from "../data/recipes";
import { scaleStep } from "../lib/cook";
import { formatIngredient } from "../lib/grocery";
import { sideForDay } from "../lib/health";
import { proteinGroup, proteinGroupLabel } from "../lib/protein";
import { routeHash } from "../lib/route";
import { formatWeekday } from "../lib/time";
import { CUISINES, PROTEIN_GROUPS, type Cuisine, type DayPlan, type ProteinGroup, type Recipe } from "../lib/types";
import { youtubeSearchUrl } from "../lib/youtube";
import { Chip, SideTip, Stepper, cuisineLabel, servingsLabel } from "./common";

export interface RecipeFilters {
  query: string;
  cuisine: Cuisine | "all";
  protein: ProteinGroup | "all";
  quick: boolean;
}

export const NO_FILTERS: RecipeFilters = { query: "", cuisine: "all", protein: "all", quick: false };

const INDEX = RECIPES.map((recipe) => ({
  recipe,
  text: [recipe.title, recipe.cuisine, cuisineLabel(recipe.cuisine), recipe.protein, proteinGroupLabel(proteinGroup(recipe.protein)), ...recipe.ingredients.map((i) => i.name)]
    .join(" ").toLowerCase(),
}));

export function RecipeList({ filters, setFilters }: { filters: RecipeFilters; setFilters: (f: RecipeFilters) => void }) {
  const q = useDeferredValue(filters.query).trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const rows = INDEX.filter(({ recipe, text }) =>
    (filters.cuisine === "all" || recipe.cuisine === filters.cuisine) &&
    (filters.protein === "all" || proteinGroup(recipe.protein) === filters.protein) &&
    (!filters.quick || recipe.totalMin <= 25) &&
    words.every((w) => text.includes(w)),
  ).map((row) => row.recipe);
  const set = (patch: Partial<RecipeFilters>) => setFilters({ ...filters, ...patch });

  return (
    <section>
      <label className="field">Search
        <input type="search" value={filters.query} onChange={(e) => set({ query: e.target.value })} placeholder="daal, paneer, burger" />
      </label>
      <div className="filter-row">
        <label className="field">Cuisine
          <select value={filters.cuisine} onChange={(e) => set({ cuisine: e.target.value as RecipeFilters["cuisine"] })}>
            <option value="all">All cuisines</option>
            {CUISINES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="field">Protein
          <select value={filters.protein} onChange={(e) => set({ protein: e.target.value as RecipeFilters["protein"] })}>
            <option value="all">All proteins</option>
            {PROTEIN_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
      </div>
      <div className="filter-foot">
        <Chip on={filters.quick} onClick={() => set({ quick: !filters.quick })}>25 min or less</Chip>
        <p className="meta" role="status">{rows.length} {rows.length === 1 ? "recipe" : "recipes"}</p>
      </div>
      {rows.length === 0 && (
        <div className="panel">
          <p className="lede">No recipes match that search.</p>
          <button type="button" className="ghost" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
        </div>
      )}
      <div className="card-list">
        {rows.map((recipe) => (
          <a key={recipe.id} className="meal-card recipe-card" href={routeHash("recipes", recipe.id)}>
            <DishArt recipe={recipe} />
            <div>
              <h2>{recipe.title}</h2>
              <p className="meta">{cuisineLabel(recipe.cuisine)} · {proteinGroupLabel(proteinGroup(recipe.protein))}</p>
              <p className="meta">{recipe.totalMin} min · {recipe.nutrition.proteinG} g protein</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

export function RecipeDetail({ recipe, servings, day, dislikes, backLabel, onBack, onCook, onSide }: {
  recipe: Recipe;
  servings: number;
  day?: DayPlan;
  dislikes: string[];
  backLabel: string;
  onBack: () => void;
  onCook: (servings: number) => void;
  onSide: (date: string, sideId: string) => void;
}) {
  const [scaleTo, setScaleTo] = useState(servings);
  const factor = scaleTo / recipe.servings;
  const side = sideForDay(day, recipe, dislikes);
  return (
    <article className="recipe-detail">
      <button type="button" className="text-btn" onClick={onBack}>{backLabel}</button>
      <DishArt recipe={recipe} />
      <p className="eyebrow">{cuisineLabel(recipe.cuisine)} · {proteinGroupLabel(proteinGroup(recipe.protein))}{day ? ` · ${formatWeekday(day.date)}` : ""}</p>
      <h2>{recipe.title}</h2>
      <p className="meta">{recipe.totalMin} min total · {recipe.activeMin} min active</p>
      <p className="meta">About {recipe.nutrition.kcal} kcal and {recipe.nutrition.proteinG} g protein per serving</p>
      <p className="lede">{recipe.nutrition.note}</p>
      <div className="row-actions">
        <button type="button" className="solid" onClick={() => onCook(scaleTo)}>Cook mode</button>
        <a className="ghost link-btn" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer">Watch how<span className="sr-only"> on YouTube (opens in a new tab)</span></a>
      </div>
      <Stepper compact value={scaleTo} max={Math.max(8, servings)} onChange={setScaleTo} />
      {day && servings > day.servings && scaleTo === servings && (
        <p className="hint center">Scaled to {servingsLabel(servings)} to cover {day.batchCook ? "the double batch" : "tomorrow’s lunch"}.</p>
      )}
      <h3>Ingredients</h3>
      <ul>{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(ing.qty * factor, ing.unit, ing.name)}</li>)}</ul>
      {side && <SideTip side={side} added={Boolean(day?.sideId)} onToggle={day ? () => onSide(day.date, side.id) : undefined} />}
      <h3>Steps</h3>
      <ol>{recipe.steps.map((step) => <li key={step}>{scaleStep(step, factor)}</li>)}</ol>
      {recipe.leftoverNote ? <p className="hint">{recipe.leftoverNote}</p> : recipe.batchFriendly ? <p className="hint">Keeps well for leftovers.</p> : null}
      <p className="hint small">Nutrition is an estimate for the ingredients listed.</p>
    </article>
  );
}
