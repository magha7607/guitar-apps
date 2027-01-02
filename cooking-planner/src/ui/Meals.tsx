import { DishArt } from "../art";
import { recipeById } from "../data/recipes";
import { buildIcs, cookingEvent, eventsForPlan, googleCalendarUrl, shoppingEvent, type CalendarEvent } from "../lib/ics";
import { currentPlatform, icsDelivery, shareOrDownloadIcs, type IcsDelivery } from "../lib/download";
import { cookServings } from "../lib/grocery";
import { easySide, weekSummary } from "../lib/health";
import { homeForDay } from "../lib/plan";
import { proteinGroup, proteinGroupLabel } from "../lib/protein";
import { routeHash } from "../lib/route";
import { REHEAT_MINUTES, explainTimeFit, mealTimes, type MealTimes } from "../lib/schedule";
import { addDays, formatClock, formatDayLabel, formatWeekday } from "../lib/time";
import { PROTEIN_GROUPS, type DayPlan, type GroceryItem, type Preferences, type ProteinGroup, type Recipe, type SavedStore } from "../lib/types";
import { servingsLabel } from "./common";

export function timesFor(day: DayPlan, recipe: Recipe, prefs: Preferences): MealTimes {
  return mealTimes(homeForDay(prefs, day.weekday), prefs.dinnerTime, day.leftoverFrom ? REHEAT_MINUTES : recipe.totalMin);
}

export interface MealActions {
  onPlan: () => void;
  onCook: (day: DayPlan) => void;
  onSwap: (date: string, protein?: ProteinGroup) => void;
  onQuicker: (date: string) => void;
  onLock: (date: string) => void;
  onCooked: (date: string) => void;
  onLunch: (date: string) => void;
}

function extrasNote(day: DayPlan, plan: DayPlan[]): string[] {
  const notes: string[] = [];
  if (day.batchCook) {
    const next = plan.find((d) => d.leftoverFrom === day.date);
    notes.push(`Cook a double batch${next ? ` to cover ${formatWeekday(next.date)}` : ""}.`);
  }
  if (day.extraServings) notes.push(`Includes ${day.extraServings} extra for tomorrow’s lunch.`);
  return notes;
}

function LunchToggle({ day, recipe, onLunch }: { day: DayPlan; recipe: Recipe; onLunch: (date: string) => void }) {
  if (!recipe.batchFriendly || day.leftoverFrom) return null;
  const on = Boolean(day.extraServings);
  return (
    <button type="button" className={on ? "chip on" : "chip"} aria-pressed={on} onClick={() => onLunch(day.date)}>
      <span aria-hidden="true">{on ? "✓" : "+"}&nbsp;</span>Extra for lunch
    </button>
  );
}

export function TonightHome({ today, plan, prefs, tonight, canQuicken, actions }: {
  today: string;
  plan: DayPlan[];
  prefs: Preferences;
  tonight?: DayPlan;
  canQuicken: boolean;
  actions: MealActions;
}) {
  const recipe = tonight ? recipeById(tonight.recipeId) : undefined;
  if (!tonight || !recipe) {
    const ended = plan.length > 0;
    return (
      <section className="hero-card onboard">
        <p className="eyebrow">{ended ? "Plan finished" : "No plan yet"}</p>
        <h2>{ended ? "Ready for a new week?" : "Start with tonight."}</h2>
        <p className="lede">{ended ? "Your last plan has run its course. Build a fresh one with your usual answers." : "A few questions, then a week of meals that fit the time between getting home and dinner."}</p>
        <button type="button" className="solid" onClick={actions.onPlan}>Plan this week</button>
      </section>
    );
  }
  const isToday = tonight.date === today;
  const t = timesFor(tonight, recipe, prefs);
  const fit = explainTimeFit(t.home, prefs.dinnerTime, t.minutes);
  const side = easySide(recipe, prefs.dislikes);
  const notes = extrasNote(tonight, plan);
  const when = isToday ? "tonight" : tonight.date === addDays(today, 1) ? "tomorrow" : formatWeekday(tonight.date);
  const eyebrow = tonight.cooked ? "Cooked. Enjoy." : tonight.leftoverFrom ? `Leftovers ${when}` : isToday ? `Dinner at ${formatClock(t.eat)}` : `Next up · ${when}`;
  const upcoming = plan.filter((d) => d.date >= today);

  return (
    <section>
      {!isToday && <p className="lede off-night">Nothing planned for tonight.</p>}
      <article className="hero-card">
        <a className="art-btn" href={routeHash("recipes", recipe.id, tonight.date)} tabIndex={-1} aria-hidden="true">
          <DishArt recipe={recipe} />
        </a>
        <div className="hero-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h2><a href={routeHash("recipes", recipe.id, tonight.date)}>{recipe.title}</a></h2>
          <p className="meta">{tonight.leftoverFrom ? `${REHEAT_MINUTES} min to reheat` : `${recipe.totalMin} min`} · {servingsLabel(cookServings(tonight))} · {recipe.nutrition.proteinG} g protein</p>
          <p className="timing">
            {tonight.leftoverFrom
              ? `Reheat at ${formatClock(t.start)}, eat at ${formatClock(t.eat)}.`
              : `Start cooking ${formatClock(t.start)}, eat at ${formatClock(t.eat)}.`}
          </p>
          <ol className="time-line">
            <li><span>Home</span>{formatClock(t.home)}</li>
            <li><span>{tonight.leftoverFrom ? "Reheat" : "Start"}</span>{formatClock(t.start)}</li>
            <li><span>Eat</span>{formatClock(t.eat)}</li>
          </ol>
          {notes.map((note) => <p key={note} className="tag">{note}</p>)}
          {t.late
            ? <p className="warn">{fit.recipeLine} Dinner moves to {formatClock(t.eat)}.</p>
            : <p className="hint">{fit.settleMin} min to settle in, so you are ready at {formatClock(fit.readyAt)}.</p>}
          {side && !tonight.cooked && <p className="side-tip"><strong>Easy side:</strong> {side}.</p>}
        </div>
        {!tonight.leftoverFrom && !tonight.cooked && <button type="button" className="solid" onClick={() => actions.onCook(tonight)}>Start cooking</button>}
        <div className="row-actions hero-actions">
          {canQuicken && !tonight.cooked && <button type="button" className="ghost" onClick={() => actions.onQuicker(tonight.date)}>Something quicker</button>}
          {!tonight.leftoverFrom && !tonight.cooked && !tonight.locked && <button type="button" className="ghost" onClick={() => actions.onSwap(tonight.date)}>Swap</button>}
          <button type="button" className="ghost" onClick={() => actions.onCooked(tonight.date)}>{tonight.cooked ? "Undo cooked" : tonight.leftoverFrom ? "Mark eaten" : "Mark cooked"}</button>
          {!tonight.cooked && <LunchToggle day={tonight} recipe={recipe} onLunch={actions.onLunch} />}
        </div>
      </article>

      {upcoming.length > 1 && (
        <nav className="week-strip" aria-label="This week">
          {upcoming.map((day) => {
            const meal = recipeById(day.recipeId);
            if (!meal) return null;
            return (
              <a key={day.date} className={day.date === tonight.date ? "strip-card on" : "strip-card"} href={routeHash("recipes", meal.id, day.date)}>
                <DishArt recipe={meal} />
                <span>{day.date === today ? "Today" : formatWeekday(day.date)}</span>
                <strong>{meal.title}</strong>
              </a>
            );
          })}
        </nav>
      )}
      <button type="button" className="ghost wide" onClick={actions.onPlan}>Plan this week</button>
    </section>
  );
}

function hoursLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function WeekView(props: {
  plan: DayPlan[];
  prefs: Preferences;
  today: string;
  groceries: GroceryItem[];
  pantryHave: Record<string, boolean>;
  store: SavedStore;
  actions: MealActions;
  notify: (msg: string) => void;
}) {
  const { plan, prefs, actions } = props;
  if (plan.length === 0) {
    return (
      <section className="hero-card onboard">
        <h2>No plan yet</h2>
        <p className="lede">Answer a few questions and the week will fill in around your evenings.</p>
        <button type="button" className="solid" onClick={actions.onPlan}>Start planning</button>
      </section>
    );
  }
  const startTimes: Record<string, string> = {};
  for (const day of plan) {
    const recipe = recipeById(day.recipeId);
    if (recipe) startTimes[day.date] = timesFor(day, recipe, prefs).start;
  }
  const events = eventsForPlan(plan, prefs, props.today, props.groceries, props.store, startTimes, props.pantryHave);
  const summary = weekSummary(plan);
  const delivery = icsDelivery(currentPlatform());

  async function send(filename: string, list: CalendarEvent[], force?: IcsDelivery) {
    try {
      const result = await shareOrDownloadIcs(filename, buildIcs(list), force);
      if (result === "downloaded") props.notify("Calendar file downloaded. Open it to add the events.");
    } catch {
      props.notify("Could not create the calendar file. Try the Google Calendar link.");
    }
  }

  return (
    <section>
      <div className="section-head">
        <p className="lede">Swap, lock, or mark a meal cooked. Locked meals stay when you replan.</p>
        <button type="button" className="ghost" onClick={actions.onPlan}>Replan</button>
      </div>
      <dl className="summary">
        <div><dt>Cooked</dt><dd>{summary.cooked} of {summary.meals}</dd></div>
        <div><dt>Avg protein</dt><dd>{summary.avgProteinG} g</dd></div>
        <div><dt>Hands-on</dt><dd>{hoursLabel(summary.cookMinutes)}</dd></div>
      </dl>
      <div className="card-list">
        {plan.map((day) => {
          const recipe = recipeById(day.recipeId);
          if (!recipe) return null;
          const t = timesFor(day, recipe, prefs);
          const href = routeHash("recipes", recipe.id, day.date);
          const fixed = day.locked || Boolean(day.leftoverFrom);
          const forDay = <span className="sr-only"> {recipe.title}, {formatWeekday(day.date)}</span>;
          return (
            <article key={day.date} className={day.cooked ? "meal-card week-card cooked" : "meal-card week-card"}>
              <DishArt recipe={recipe} />
              <div className="meal-head">
                <p className="eyebrow">{day.date === props.today ? "Today · " : ""}{formatDayLabel(day.date)}</p>
                <h2><a className="linkish" href={href}>{recipe.title}</a></h2>
                <p className="meta">{day.leftoverFrom ? "Leftovers" : `${recipe.totalMin} min`} · {servingsLabel(cookServings(day))} · {proteinGroupLabel(proteinGroup(recipe.protein))}</p>
              </div>
              <div className="meal-body">
                <p className="timing">{day.leftoverFrom ? `Reheat ${formatClock(t.start)} · eat ${formatClock(t.eat)}` : `Start ${formatClock(t.start)} · home ${formatClock(t.home)}`}</p>
                {t.late && <p className="warn">Tight evening: dinner around {formatClock(t.eat)}.</p>}
                {extrasNote(day, plan).map((note) => <p key={note} className="tag">{note}</p>)}
                <div className="row-actions">
                  {!day.leftoverFrom && <button type="button" className="solid" onClick={() => actions.onCook(day)}>Cook{forDay}</button>}
                  {!day.leftoverFrom && <button type="button" className="ghost" onClick={() => actions.onSwap(day.date)} disabled={fixed}>Swap{forDay}</button>}
                  <button type="button" className={day.locked ? "ghost on" : "ghost"} onClick={() => actions.onLock(day.date)}>{day.locked ? "Unlock" : "Lock"}{forDay}</button>
                  <button type="button" className={day.cooked ? "ghost on" : "ghost"} onClick={() => actions.onCooked(day.date)}>{day.cooked ? "Undo" : day.leftoverFrom ? "Eaten" : "Cooked"}{forDay}</button>
                </div>
                {!day.leftoverFrom && (
                  <div className="row-actions">
                    <select
                      className="swap-protein"
                      aria-label={`Swap ${recipe.title} to a protein`}
                      disabled={fixed}
                      value=""
                      onChange={(e) => {
                        const value = e.target.value as ProteinGroup | "";
                        if (value) actions.onSwap(day.date, value);
                      }}
                    >
                      <option value="">Swap to…</option>
                      {PROTEIN_GROUPS.map((group) => (
                        <option key={group.id} value={group.id}>{group.label}</option>
                      ))}
                    </select>
                    <LunchToggle day={day} recipe={recipe} onLunch={actions.onLunch} />
                  </div>
                )}
                {!day.leftoverFrom && (
                  <CalendarButtons label={recipe.title} event={cookingEvent(day, recipe, t.start)} onFile={(e) => void send(`cook-${day.date}.ics`, [e])} />
                )}
              </div>
            </article>
          );
        })}
      </div>
      {events.length > 0 && (
        <div className="panel">
          <h2>Calendar</h2>
          <p className="lede">One file for shopping at {props.store.name}{props.store.address ? `, ${props.store.address}` : ""} plus every upcoming cooking session, each with a 10-minute reminder.</p>
          <button type="button" className="solid" onClick={() => void send("cook-by-eight-week.ics", events)}>Add all to Calendar</button>
          {delivery === "share" && (
            <>
              <p className="hint">This opens the share sheet. If Calendar is not offered, open the file directly or use the Google Calendar links.</p>
              <button type="button" className="text-btn" onClick={() => void send("cook-by-eight-week.ics", events, "open")}>Open the file directly</button>
            </>
          )}
          <p className="subhead">Just the grocery shop</p>
          <CalendarButtons label="grocery shop" event={shoppingEvent(prefs, props.today, props.groceries, props.store, props.pantryHave)} onFile={(e) => void send("grocery-shop.ics", [e])} />
        </div>
      )}
    </section>
  );
}

function CalendarButtons({ event, label, onFile }: { event: CalendarEvent; label: string; onFile: (event: CalendarEvent) => void }) {
  return (
    <div className="row-actions cal-actions">
      <button type="button" className="text-btn" onClick={() => onFile(event)}>Calendar file<span className="sr-only"> for {label}</span></button>
      <a className="text-btn" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">Google Calendar<span className="sr-only"> for {label}</span></a>
    </div>
  );
}
