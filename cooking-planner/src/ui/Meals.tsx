import { useMemo } from "react";
import { DishArt } from "../art";
import { recipeById } from "../data/recipes";
import { cookServings } from "../lib/grocery";
import { plateTips, prepAhead, weekSummary } from "../lib/health";
import { cookingEvent, eventsForPlan, shoppingEvent } from "../lib/ics";
import { proteinGroup, proteinGroupLabel } from "../lib/protein";
import { routeHash } from "../lib/route";
import { mealTiming } from "../lib/schedule";
import { menuShare, recipeShare } from "../lib/share";
import { addDays, formatClock, formatDayLabel, formatShortDay } from "../lib/time";
import { PROTEIN_GROUPS, WEEKDAYS, servingsLabel, type DayPlan, type GroceryItem, type Preferences, type ProteinGroup, type Recipe, type SavedStore } from "../lib/types";
import { CalendarButtons, IcsButton } from "./Calendar";
import { Chip, EmptyCard, Icon, ShareButton } from "./common";

export interface MealActions {
  plan: () => void;
  cook: (day: DayPlan) => void;
  open: (day: DayPlan) => void;
  swap: (date: string, opts?: { protein?: ProteinGroup; quicker?: boolean }) => void;
  lock: (date: string) => void;
  cooked: (date: string, cooked: boolean) => void;
  lunch: (date: string) => void;
}

export function PlateTips({ recipe }: { recipe: Recipe }) {
  const tips = plateTips(recipe);
  if (tips.length === 0) return null;
  return (
    <aside className="tip" aria-label="Easy add-on">
      <p className="tip-title">Easy add-on</p>
      {tips.map((tip) => <p key={tip}>{tip}</p>)}
    </aside>
  );
}

function LunchToggle({ day, recipe, onToggle }: { day: DayPlan; recipe: Recipe; onToggle: () => void }) {
  if (!recipe.batchFriendly || day.batchCook || day.leftoverFrom) return null;
  return <Chip on={Boolean(day.extraLunch)} onClick={onToggle}>{day.extraLunch ? <Icon name="check" size={16} /> : <Icon name="plus" size={16} />}Extra for lunch</Chip>;
}

function servingsText(day: DayPlan): string {
  if (day.batchCook) return `cook ${cookServings(day)} servings`;
  return day.extraLunch && !day.leftoverFrom ? `${servingsLabel(day.servings)} + lunch` : servingsLabel(day.servings);
}

export function TonightHome({ today, plan, prefs, day, actions }: { today: string; plan: DayPlan[]; prefs: Preferences; day?: DayPlan; actions: MealActions }) {
  const recipe = day ? recipeById(day.recipeId) : undefined;
  if (!day || !recipe) {
    return plan.length > 0 ? (
      <EmptyCard eyebrow="Week finished" title="Ready for the next week?" action="Plan this week" onAction={actions.plan}>
        Your last plan has ended. Your answers are saved, and dishes you cooked recently are less likely to come back.
      </EmptyCard>
    ) : (
      <EmptyCard eyebrow="No plan yet" title="Start with tonight." action="Plan this week" onAction={actions.plan}>
        A few questions, then a week of meals that fit the time between getting home and dinner.
      </EmptyCard>
    );
  }
  const isToday = day.date === today;
  const t = mealTiming(day, recipe.totalMin, prefs);
  const upcoming = plan.filter((d) => d.date >= today);
  const tomorrow = plan.find((d) => d.date === addDays(today, 1) && !d.leftoverFrom && !d.cooked);
  const tomorrowRecipe = tomorrow ? recipeById(tomorrow.recipeId) : undefined;
  const prep = tomorrowRecipe ? prepAhead(tomorrowRecipe) : null;
  const canSwap = !day.locked && !day.leftoverFrom && !day.cooked;
  const eyebrow = day.cooked ? "Cooked" : !isToday ? `Next up · ${WEEKDAYS[day.weekday]}` : day.leftoverFrom ? "Leftovers tonight" : `Dinner at ${formatClock(t.eat)}`;

  return (
    <section>
      {!isToday ? <p className="lede lead-in">Nothing planned for tonight.</p> : null}
      <article className="hero-card">
        <button type="button" className="art-btn" aria-label={`Open the ${recipe.title} recipe`} onClick={() => actions.open(day)}>
          <DishArt recipe={recipe} />
        </button>
        <div className="hero-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h2><button type="button" className="linkish" onClick={() => actions.open(day)}>{recipe.title}</button></h2>
          <p className="meta">{day.leftoverFrom ? "Reheat" : `${recipe.totalMin} min`} · {servingsText(day)} · {recipe.nutrition.proteinG} g protein</p>
          <p className="timing">
            {day.leftoverFrom
              ? `Reheat and eat at ${formatClock(t.eat)}.`
              : `Start cooking ${formatClock(t.start)}, eat at ${formatClock(t.eat)}.`}
          </p>
          <ol className="time-line">
            <li><span>Home</span>{formatClock(t.home)}</li>
            <li><span>{day.leftoverFrom ? "Reheat" : "Start"}</span>{formatClock(t.start)}</li>
            <li><span>Eat</span>{formatClock(t.eat)}</li>
          </ol>
          {day.batchCook ? <p className="tag">Double batch, so a busy night is covered.</p> : null}
          {!t.fits && !day.cooked ? <p className="hint">This runs {t.lateMin} min past your usual dinner time.</p> : null}
        </div>
        <div className="hero-actions">
          {day.cooked ? (
            <button type="button" className="ghost wide" onClick={() => actions.cooked(day.date, false)}>Undo cooked</button>
          ) : day.leftoverFrom ? (
            <button type="button" className="solid wide" onClick={() => actions.cooked(day.date, true)}><Icon name="check" />Mark as eaten</button>
          ) : (
            <button type="button" className="solid wide" onClick={() => actions.cook(day)}>Start cooking</button>
          )}
          <div className="row-actions even">
            {canSwap ? <button type="button" className="ghost" onClick={() => actions.swap(day.date, { quicker: true })}><Icon name="bolt" />Quicker</button> : null}
            <ShareButton ariaLabel={`Share ${recipe.title}`} payload={() => recipeShare(recipe, cookServings(day), location.origin)} />
          </div>
        </div>
      </article>

      {!day.cooked ? <PlateTips recipe={recipe} /> : null}
      {prep && tomorrowRecipe ? (
        <aside className="tip" aria-label="For tomorrow">
          <p className="tip-title">For tomorrow’s {tomorrowRecipe.title}</p>
          <p>{prep}</p>
        </aside>
      ) : null}

      {upcoming.length > 1 ? (
        <nav className="week-strip" aria-label="This week">
          {upcoming.map((d) => {
            const meal = recipeById(d.recipeId);
            if (!meal) return null;
            return (
              <a key={d.date} className={d.date === day.date ? "strip-card on" : "strip-card"} href={routeHash("week")}>
                <DishArt recipe={meal} />
                <span>{d.date === today ? "Today" : WEEKDAYS[d.weekday]}</span>
                <strong>{meal.title}</strong>
              </a>
            );
          })}
        </nav>
      ) : null}
      <button type="button" className="ghost wide spaced" onClick={actions.plan}>Plan this week</button>
    </section>
  );
}

export function WeekStats({ plan }: { plan: DayPlan[] }) {
  const s = weekSummary(plan);
  if (s.meals === 0) return null;
  return (
    <section aria-label="Week at a glance">
      <dl className="stats">
        <div><dt>Avg protein</dt><dd>{s.avgProtein} g</dd></div>
        <div><dt>Vegetables</dt><dd>{s.vegetables}</dd></div>
        <div><dt>Meatless</dt><dd>{s.meatless}/{s.meals}</dd></div>
        <div><dt>Avg cook</dt><dd>{s.avgMinutes} min</dd></div>
      </dl>
    </section>
  );
}

function MealCard({ day, recipe, prefs, today, actions }: { day: DayPlan; recipe: Recipe; prefs: Preferences; today: string; actions: MealActions }) {
  const t = mealTiming(day, recipe.totalMin, prefs);
  const event = useMemo(() => cookingEvent(day, recipe, t.start), [day, recipe, t.start]);
  const locked = day.locked || Boolean(day.leftoverFrom);
  const label = formatDayLabel(day.date);
  return (
    <article className={day.cooked ? "meal-card week-card cooked" : "meal-card week-card"} aria-label={label}>
      <DishArt recipe={recipe} />
      <div className="meal-copy">
        <p className="eyebrow">{day.date === today ? "Today · " : ""}{formatShortDay(day.date)}{day.cooked ? " · Cooked" : day.locked ? " · Locked" : ""}</p>
        <h3><button type="button" className="linkish" onClick={() => actions.open(day)}>{recipe.title}</button></h3>
        <p className="meta">{recipe.totalMin} min · {servingsText(day)} · {proteinGroupLabel(proteinGroup(recipe.protein))}</p>
      </div>
      <div className="meal-body">
        <p className="timing">
          {day.leftoverFrom
            ? `Leftovers from ${formatShortDay(day.leftoverFrom)}. Eat at ${formatClock(t.eat)}.`
            : `Start ${formatClock(t.start)} · home ${formatClock(t.home)}${t.fits ? "" : ` · eat ${formatClock(t.eat)}`}`}
        </p>
        {day.batchCook ? <p className="tag">Double batch for a busy night.</p> : null}
        <div className="row-actions">
          {!day.leftoverFrom && !day.cooked ? <button type="button" className="ghost accent" onClick={() => actions.cook(day)} aria-label={`Cook ${recipe.title}`}>Cook</button> : null}
          <button type="button" className="ghost" onClick={() => actions.swap(day.date)} disabled={locked} aria-label={`Swap ${recipe.title}`}>Swap</button>
          <button type="button" className="ghost" onClick={() => actions.lock(day.date)} aria-label={`${day.locked ? "Unlock" : "Lock"} ${recipe.title}`}>{day.locked ? "Unlock" : "Lock"}</button>
          <button type="button" className="ghost" onClick={() => actions.cooked(day.date, !day.cooked)} aria-label={day.cooked ? `Undo cooked for ${recipe.title}` : `Cooked: mark ${recipe.title} done`}>{day.cooked ? "Undo" : "Cooked"}</button>
        </div>
        <div className="row-actions">
          <select
            className="swap-protein"
            aria-label={`Swap ${recipe.title} to a protein`}
            disabled={locked}
            value=""
            onChange={(e) => {
              const value = e.target.value as ProteinGroup | "quicker" | "";
              if (value === "quicker") actions.swap(day.date, { quicker: true });
              else if (value) actions.swap(day.date, { protein: value });
            }}
          >
            <option value="">Swap to…</option>
            <option value="quicker">Something quicker</option>
            {PROTEIN_GROUPS.map((group) => (
              <option key={group.id} value={group.id}>Swap to a {group.label.toLowerCase()} dish</option>
            ))}
          </select>
          <LunchToggle day={day} recipe={recipe} onToggle={() => actions.lunch(day.date)} />
        </div>
        {!day.leftoverFrom ? <CalendarButtons event={event} filename={`cook-${day.date}.ics`} /> : null}
      </div>
    </article>
  );
}

export function WeekView({ plan, prefs, today, groceries, store, skip, actions }: {
  plan: DayPlan[];
  prefs: Preferences;
  today: string;
  groceries: GroceryItem[];
  store: SavedStore;
  skip: Record<string, boolean>;
  actions: MealActions;
}) {
  const events = useMemo(() => {
    const starts: Record<string, string> = {};
    for (const d of plan) {
      const r = recipeById(d.recipeId);
      if (r) starts[d.date] = mealTiming(d, r.totalMin, prefs).start;
    }
    return eventsForPlan(plan, prefs, today, groceries, store, starts, skip);
  }, [plan, prefs, today, groceries, store, skip]);
  const shop = useMemo(() => shoppingEvent(prefs, today, groceries, store, skip), [prefs, today, groceries, store, skip]);

  if (plan.length === 0) {
    return <EmptyCard title="No plan yet" action="Start planning" onAction={actions.plan}>Answer a few questions and the week will fill in around your evenings.</EmptyCard>;
  }
  const past = plan.every((d) => d.date < today);
  return (
    <section>
      <div className="row-actions even toolbar">
        <button type="button" className="ghost" onClick={actions.plan}><Icon name="swap" />Replan</button>
        <ShareButton label="Share menu" ariaLabel="Share menu for this week" payload={() => menuShare(plan, location.origin)} />
      </div>
      {past ? <p className="tip">This plan has ended. Replan to fill the coming week.</p> : null}
      <WeekStats plan={plan} />
      <p className="hint">Swap, lock, or mark a meal cooked. Locked meals stay when you replan.</p>
      <div className="card-list">
        {plan.map((day) => {
          const recipe = recipeById(day.recipeId);
          return recipe ? <MealCard key={day.date} day={day} recipe={recipe} prefs={prefs} today={today} actions={actions} /> : null;
        })}
      </div>
      <div className="panel">
        <h3>Calendar</h3>
        <p className="lede">One file for shopping at {store.name}{store.address ? `, ${store.address}` : ""} plus every upcoming cooking session, each with a 10-minute reminder.</p>
        <IcsButton primary events={events} filename="cook-by-eight-week.ics" label="Add all to Calendar" />
        <h4 className="subhead">Just the grocery trip</h4>
        <CalendarButtons event={shop} filename="grocery-shop.ics" />
      </div>
    </section>
  );
}
