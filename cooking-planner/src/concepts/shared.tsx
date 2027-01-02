import { useEffect, useMemo, useState, type ReactNode } from "react";
import { recipeById } from "../data/recipes";
import { aggregateGroceries, formatGroceryItem, groupByAisle } from "../lib/grocery";
import { buildPlan } from "../lib/plan";
import { homeTimeForDay, startCookBy } from "../lib/schedule";
import { formatClock, isoDate, parseTime } from "../lib/time";
import { AISLES, DEFAULT_PREFS, type DayPlan, type Recipe } from "../lib/types";
import { CONCEPT_STORES, mapsDirectionsUrl, mapsSearchUrl, storeSearchUrl, type ConceptStore } from "./stores";

export function usePlanData() {
  const today = isoDate(new Date());
  const plan = useMemo(() => buildPlan(DEFAULT_PREFS, today, today), [today]);
  const groceries = useMemo(() => aggregateGroceries(plan), [plan]);
  const tonight = plan[0]!;
  const recipe = recipeById(tonight.recipeId)!;
  return { today, plan, groceries, tonight, recipe, prefs: DEFAULT_PREFS };
}

export function mealFor(day: DayPlan): Recipe {
  return recipeById(day.recipeId)!;
}

export function startLabel(day: DayPlan, recipe: Recipe, dinnerTime: string): string {
  if (day.leftoverFrom) return `Reheat for ${formatClock(dinnerTime)}`;
  return `Start ${formatClock(startCookBy(dinnerTime, recipe.totalMin))}`;
}

export function useCountdown(targetHHMM: string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const target = parseTime(targetHHMM);
  const current = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let remain = target * 60 - current;
  if (remain < 0) remain += 24 * 3600;
  const h = Math.floor(remain / 3600);
  const m = Math.floor((remain % 3600) / 60);
  const s = remain % 60;
  const label = h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s).padStart(2, "0")}s`;
  const progress = Math.max(0.08, Math.min(1, 1 - remain / (12 * 3600)));
  return { label, progress, remain };
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="cx-check">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span className="cx-box" aria-hidden="true" />
      <span>{label}</span>
    </label>
  );
}

export function monogram(name: string): string {
  const parts = name.replace(/['’]/g, "").split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function StorePicker({
  storeId,
  onStore,
  onAdd,
}: {
  storeId: string;
  onStore: (id: string) => void;
  onAdd: () => void;
}) {
  const favourites = CONCEPT_STORES.slice(0, 7);
  return (
    <div className="store-picker">
      <div className="store-scroll" role="listbox" aria-label="Favourite stores">
        {favourites.map((store) => (
          <button
            key={store.id}
            type="button"
            role="option"
            aria-selected={storeId === store.id}
            className={storeId === store.id ? "store-chip on" : "store-chip"}
            onClick={() => onStore(store.id)}
          >
            <span className="mono">{monogram(store.name)}</span>
            <span>{store.name}</span>
            {store.id === "loblaws" ? <span className="star" aria-label="Default store">★</span> : null}
          </button>
        ))}
      </div>
      <div className="store-actions">
        <button type="button" className="ghost-btn" onClick={onAdd}>Add a store</button>
        <a className="ghost-btn" href={mapsSearchUrl()}>Near me</a>
      </div>
    </div>
  );
}

export function GroceryRows({
  groceries,
  store,
}: {
  groceries: ReturnType<typeof aggregateGroceries>;
  store: ConceptStore;
}) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const groups = groupByAisle(groceries);
  return (
    <div className="groc-groups">
      {AISLES.map((aisle) => {
        const rows = groups[aisle.id].slice(0, 4);
        if (rows.length === 0) return null;
        return (
          <section key={aisle.id} className="groc-aisle">
            <h3>{aisle.label}</h3>
            {rows.map((item) => (
              <div key={item.key} className="groc-row">
                <Check
                  checked={Boolean(checked[item.key])}
                  onChange={() => setChecked((c) => ({ ...c, [item.key]: !c[item.key] }))}
                  label={formatGroceryItem(item)}
                />
                <a className="search-ico" href={storeSearchUrl(store, item.search)} target="_blank" rel="noreferrer" aria-label={`Search ${store.name} for ${item.search}`}>
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </a>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function AddStoreSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="sheet-scrim" role="dialog" aria-labelledby="add-store-title">
      <div className="sheet">
        <div className="sheet-handle" />
        <h2 id="add-store-title">Add a store</h2>
        <p>Save a shop you actually use. Search links can use {"{q}"} for the item name.</p>
        <label>Store name<input defaultValue="Iqbal Foods" /></label>
        <label>Branch or address<input defaultValue="100 Thorncliffe Park Dr, Toronto" /></label>
        <label>Search URL template<input placeholder="https://example.com/search?q={q}" /></label>
        <div className="sheet-actions">
          <a className="ghost-btn" href={mapsSearchUrl()}>Find stores near me</a>
          <button type="button" className="solid-btn" onClick={onClose}>Save store</button>
        </div>
        <a className="maps-link" href={mapsDirectionsUrl("Iqbal Foods Toronto")}>Directions in Maps</a>
      </div>
    </div>
  );
}

export function homeFor(day: DayPlan): string {
  return homeTimeForDay(day.weekday, DEFAULT_PREFS.workDays, DEFAULT_PREFS.workHomeTime, DEFAULT_PREFS.offHomeTime);
}

export function DevDot({ concept }: { concept: string }) {
  return (
    <a className="dev-dot" href={`/?concept=${concept}&dev=1#/home`} aria-label="Design concept switcher" title="Concept switcher">
      ·
    </a>
  );
}

export function Shell({ children, className }: { children: ReactNode; className: string }) {
  return <div className={className}>{children}</div>;
}
