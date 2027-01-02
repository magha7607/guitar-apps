import { useMemo, useState } from "react";
import { DishArt } from "../art";
import { RECIPES, recipeById } from "../data/recipes";
import { formatIngredient, formatStep } from "../lib/grocery";
import { proteinGroup, proteinGroupLabel } from "../lib/protein";
import { routeHash } from "../lib/route";
import { MAX_SHARED_SERVINGS, decodeMenu, menuShare, recipeShare } from "../lib/share";
import { addDays, formatShortDay } from "../lib/time";
import { CUISINES, MAX_SERVINGS, PROTEIN_GROUPS, cuisineLabel, type Cuisine, type DayPlan, type ProteinGroup, type Recipe } from "../lib/types";
import { youtubeSearchUrl } from "../lib/youtube";
import { Chip, EmptyCard, Icon, ShareButton, Sheet, SheetHeader, Stepper } from "./common";
import { PlateTips, WeekStats } from "./Meals";

export interface RecipeFilter {
  query: string;
  cuisine: Cuisine | "all";
  protein: ProteinGroup | "all";
  quick: boolean;
}

export const NO_FILTER: RecipeFilter = { query: "", cuisine: "all", protein: "all", quick: false };

const INDEX = RECIPES.map((r) => ({
  r,
  group: proteinGroup(r.protein),
  text: [r.title, cuisineLabel(r.cuisine), r.protein, proteinGroupLabel(proteinGroup(r.protein)), ...r.ingredients.map((i) => i.name)].join(" ").toLowerCase(),
}));

export function RecipeList({ filter, setFilter }: { filter: RecipeFilter; setFilter: (f: RecipeFilter) => void }) {
  const rows = useMemo(() => {
    const words = filter.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return INDEX.filter(({ r, group, text }) =>
      (filter.cuisine === "all" || r.cuisine === filter.cuisine) &&
      (filter.protein === "all" || group === filter.protein) &&
      (!filter.quick || r.totalMin <= 25) &&
      words.every((w) => text.includes(w)));
  }, [filter]);

  return (
    <section>
      <p className="lede lead-in">Vegetarian, tofu, beef mince or burgers, chicken, and seafood. The planner only uses the proteins you select.</p>
      <label className="field">Search
        <input type="search" value={filter.query} onChange={(e) => setFilter({ ...filter, query: e.target.value })} placeholder="daal, paneer, burger" enterKeyHint="search" autoComplete="off" />
      </label>
      <div className="chip-scroll" role="group" aria-label="Cuisine">
        <Chip on={filter.cuisine === "all"} onClick={() => setFilter({ ...filter, cuisine: "all" })}>All</Chip>
        {CUISINES.map((c) => <Chip key={c.id} on={filter.cuisine === c.id} onClick={() => setFilter({ ...filter, cuisine: c.id })}>{c.label}</Chip>)}
      </div>
      <div className="chip-scroll" role="group" aria-label="Protein and time">
        <Chip on={filter.quick} onClick={() => setFilter({ ...filter, quick: !filter.quick })}>25 min or less</Chip>
        {PROTEIN_GROUPS.map((g) => (
          <Chip key={g.id} on={filter.protein === g.id} onClick={() => setFilter({ ...filter, protein: filter.protein === g.id ? "all" : g.id })}>{g.label}</Chip>
        ))}
      </div>
      <p className="hint" role="status">{rows.length} {rows.length === 1 ? "recipe" : "recipes"}</p>
      {rows.length === 0 ? (
        <EmptyCard title="No recipes match" action="Clear filters" onAction={() => setFilter(NO_FILTER)}>Try a different word or fewer filters.</EmptyCard>
      ) : null}
      <ul className="card-list plain">
        {rows.map(({ r, group }) => (
          <li key={r.id}>
            <a className="meal-card recipe-card" href={routeHash("recipes", r.id)}>
              <DishArt recipe={r} />
              <div className="meal-copy">
                <h2>{r.title}</h2>
                <p className="meta">{cuisineLabel(r.cuisine)} · {proteinGroupLabel(group)}</p>
                <p className="meta">{r.totalMin} min · {r.nutrition.proteinG} g protein</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RecipeDetail({ recipe, servings, shared, today, plan, backLabel, onBack, onCook, onPlace }: {
  recipe: Recipe;
  servings: number;
  shared: boolean;
  today: string;
  plan: DayPlan[];
  backLabel: string;
  onBack: () => void;
  onCook: (servings: number) => void;
  onPlace: (date: string, servings: number) => void;
}) {
  const [scaleTo, setScaleTo] = useState(servings);
  const [picking, setPicking] = useState(false);
  const factor = scaleTo / recipe.servings;
  return (
    <article className="recipe-detail">
      <div className="detail-top">
        <button type="button" className="text-btn" onClick={onBack}><Icon name="back" />{backLabel}</button>
        <ShareButton ariaLabel={`Share ${recipe.title}`} payload={() => recipeShare(recipe, scaleTo, location.origin)} />
      </div>
      {shared ? <p className="tip">Someone shared this recipe with you. It is part of Cook by Eight, a free weeknight dinner planner.</p> : null}
      <DishArt recipe={recipe} />
      <p className="eyebrow">{cuisineLabel(recipe.cuisine)} · {proteinGroupLabel(proteinGroup(recipe.protein))}</p>
      <h2>{recipe.title}</h2>
      <p className="meta">{recipe.totalMin} min total · {recipe.activeMin} min active</p>
      <p className="meta">About {recipe.nutrition.kcal} kcal and {recipe.nutrition.proteinG} g protein per serving</p>
      <p className="lede">{recipe.nutrition.note}</p>
      <div className="row-actions even">
        <a className="ghost" href={youtubeSearchUrl(recipe.title)} target="_blank" rel="noreferrer"><Icon name="play" size={16} />Watch how</a>
        <button type="button" className="ghost" onClick={() => setPicking(true)}><Icon name="plus" />Add to week</button>
      </div>
      <PlateTips recipe={recipe} />
      <h3>Ingredients</h3>
      <Stepper compact value={scaleTo} max={servings > MAX_SERVINGS ? MAX_SHARED_SERVINGS : MAX_SERVINGS} onChange={setScaleTo} />
      <ul className="ingredients">{recipe.ingredients.map((ing) => <li key={ing.name + ing.unit}>{formatIngredient(ing.qty * factor, ing.unit, ing.name)}</li>)}</ul>
      <h3>Steps</h3>
      <ol className="steps">{recipe.steps.map((step) => <li key={step}>{formatStep(step, factor)}</li>)}</ol>
      {recipe.leftoverNote ? <p className="hint">{recipe.leftoverNote}</p> : null}
      <div className="dock">
        <button type="button" className="solid wide" onClick={() => onCook(scaleTo)}>Cook mode</button>
      </div>
      {picking ? (
        <Sheet titleId="place-title" onClose={() => setPicking(false)}>
          <SheetHeader eyebrow="Add to week" onClose={() => setPicking(false)} />
          <h2 id="place-title">When will you cook {recipe.title}?</h2>
          <p className="hint">It stays locked on that night when you replan.</p>
          <ul className="pick-list">
            {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((date) => {
              const current = plan.find((d) => d.date === date);
              const meal = current ? recipeById(current.recipeId) : undefined;
              return (
                <li key={date}>
                  <button type="button" onClick={() => { setPicking(false); onPlace(date, scaleTo); }}>
                    <strong>{date === today ? "Tonight" : formatShortDay(date)}</strong>
                    <span>{meal ? `Replaces ${meal.title}` : "Free"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      ) : null}
    </article>
  );
}

export function SharedMenu({ code, hasPlan, onAdopt, onBrowse }: { code: string; hasPlan: boolean; onAdopt: (menu: DayPlan[]) => void; onBrowse: () => void }) {
  const menu = useMemo(() => decodeMenu(code), [code]);
  if (menu.length === 0) {
    return <EmptyCard title="This menu link did not work" action="Browse recipes" onAction={onBrowse}>The link may have been cut off. Ask for it again, or look through the recipes.</EmptyCard>;
  }
  return (
    <section>
      <p className="lede lead-in">Someone shared their dinners with you. Tap any dish for the recipe.</p>
      <WeekStats plan={menu} />
      <ul className="card-list plain">
        {menu.map((d) => {
          const r = recipeById(d.recipeId)!;
          return (
            <li key={d.date}>
              <a className="meal-card recipe-card" href={routeHash("recipes", r.id)}>
                <DishArt recipe={r} />
                <div className="meal-copy">
                  <p className="eyebrow">{formatShortDay(d.date)}</p>
                  <h2>{r.title}</h2>
                  <p className="meta">{d.leftoverFrom ? "Leftovers" : `${r.totalMin} min`} · {r.nutrition.proteinG} g protein</p>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
      <div className="stack spaced">
        <button type="button" className="solid wide" onClick={() => onAdopt(menu)}>{hasPlan ? "Replace my week with this menu" : "Use this menu"}</button>
        <ShareButton label="Share menu" payload={() => menuShare(menu, location.origin)} />
      </div>
    </section>
  );
}
