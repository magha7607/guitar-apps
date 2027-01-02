import { useState } from "react";
import { formatGroceryItem, groupByAisle } from "../lib/grocery";
import { hasStoreSearch, mapsDirectionsUrl, monogram, normalizeSearchTemplate, storeSearchUrl } from "../lib/stores";
import { AISLES, type AppStore, type GroceryItem, type SavedStore } from "../lib/types";
import { Chip, Sheet } from "./common";

export function ShopView(props: {
  items: GroceryItem[];
  store: AppStore;
  stores: SavedStore[];
  active: SavedStore;
  mapsUrl: string | null;
  locating: boolean;
  onStore: (id: string) => void;
  onDefault: (id: string) => void;
  onFavourite: (id: string) => void;
  onRemove: (id: string) => void;
  onView: (view: "aisles" | "list") => void;
  onCheck: (key: string) => void;
  onPantry: (key: string) => void;
  onPantryAll: (keys: string[]) => void;
  onUncheckAll: () => void;
  onAdd: () => void;
  onCopy: () => void;
  onShare: () => void;
  onNearMe: () => void;
  onPlan: () => void;
}) {
  const { items, store, active } = props;
  const chips = props.stores.filter((s) => store.favouriteStoreIds.includes(s.id) || s.id === active.id);
  const groups = groupByAisle(items);
  const isDone = (item: GroceryItem) => Boolean(store.groceryChecked[item.key] || store.pantryHave[item.key]);
  const packed = items.filter(isDone).length;
  const anyChecked = items.some((item) => store.groceryChecked[item.key]);
  const staples = items.filter((item) => item.staple);
  const missingStaples = staples.filter((item) => !store.pantryHave[item.key]);
  // Start folded once everything is stocked, so the list is in reach at the store.
  const [pantryOpen] = useState(() => staples.length === 0 || missingStaples.length > 0);
  const isDefault = store.defaultStoreId === active.id;
  const aisles = store.shopView === "aisles";
  const custom = props.stores.filter((s) => s.custom);

  return (
    <section>
      <div className="store-scroll" role="group" aria-label="Favourite stores">
        {chips.map((s) => (
          <Chip key={s.id} className="store-chip" on={active.id === s.id} onClick={() => props.onStore(s.id)}>
            <span className="mono" aria-hidden="true">{monogram(s.name)}</span>
            <span>{s.name}</span>
            {store.defaultStoreId === s.id ? <span className="star"><span aria-hidden="true">★</span><span className="sr-only"> (default store)</span></span> : null}
          </Chip>
        ))}
      </div>
      <div className="shop-actions" role="group" aria-label="Store actions">
        <button type="button" className="shop-action" onClick={props.onAdd} aria-label="Add a store">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span>Add</span>
        </button>
        <button type="button" className="shop-action" onClick={props.onNearMe} disabled={props.locating}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="11" r="2" fill="currentColor" /></svg>
          <span>{props.locating ? "Locating…" : "Near me"}</span>
        </button>
        <button type="button" className={isDefault ? "shop-action on" : "shop-action"} onClick={() => props.onDefault(active.id)} aria-pressed={isDefault} aria-label={`Default store: ${active.name}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.8l5-.7z" fill={isDefault ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          <span>Default</span>
        </button>
        <a className="shop-action" href={mapsDirectionsUrl(active.address ? `${active.name} ${active.address}` : `${active.name} Toronto`)} target="_blank" rel="noreferrer" aria-label={`Directions to ${active.name}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h12M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span>Directions</span>
        </a>
      </div>
      {props.mapsUrl && <a className="ghost wide" href={props.mapsUrl} target="_blank" rel="noreferrer">Open grocery stores near me in Maps</a>}
      {items.length > 0 && !hasStoreSearch(active) && <p className="hint">{active.name} has no online product search, so search buttons look on the web.</p>}

      {items.length === 0 ? (
        <section className="hero-card onboard">
          <h2>Nothing to buy yet</h2>
          <p className="lede">Build a plan first, then the list fills in.</p>
          <button type="button" className="solid" onClick={props.onPlan}>Start planning</button>
        </section>
      ) : (
        <>
          <div className="shop-views">
            <div className="view-toggle" role="group" aria-label="Grocery view">
              <Chip on={aisles} onClick={() => props.onView("aisles")}>Aisles</Chip>
              <Chip on={!aisles} onClick={() => props.onView("list")}>List</Chip>
            </div>
            <button type="button" className="ghost" onClick={props.onCopy} aria-label="Copy grocery list">Copy</button>
            <button type="button" className="ghost" onClick={props.onShare} aria-label="Share grocery list">Share</button>
          </div>
          <div className="progress">
            <div className="progress-head">
              <span aria-live="polite">{packed === items.length ? "All packed. Nice work." : `${packed} of ${items.length} packed`}</span>
              {anyChecked && <button type="button" className="text-btn" onClick={props.onUncheckAll}>Uncheck all</button>}
            </div>
            <div className="progress-track" aria-hidden="true">
              <i style={{ width: `${Math.round((packed / items.length) * 100)}%` }} />
            </div>
          </div>
          {aisles && staples.length > 0 && (
            <details className="pantry" open={pantryOpen}>
              <summary>
                <span>Pantry staples</span>
                <em>{staples.length - missingStaples.length} of {staples.length} at home</em>
              </summary>
              <p className="hint">Tap what you already have. These are remembered next week.</p>
              <div className="chip-wrap" role="group" aria-label="Pantry staples you have">
                {staples.map((item) => (
                  <Chip key={item.key} on={Boolean(store.pantryHave[item.key])} onClick={() => props.onPantry(item.key)}>{item.name}</Chip>
                ))}
              </div>
              {missingStaples.length > 0 && (
                <button type="button" className="text-btn" onClick={() => props.onPantryAll(missingStaples.map((i) => i.key))}>I have all of these</button>
              )}
            </details>
          )}
        </>
      )}
      {AISLES.map((aisle) => {
        const visible = aisles ? groups[aisle.id].filter((item) => !item.staple) : groups[aisle.id];
        if (visible.length === 0) return null;
        const remaining = visible.filter((item) => !isDone(item)).length;
        return (
          <section key={aisle.id} className="aisle" aria-label={aisle.label}>
            <h2>{aisle.label} <em>{remaining === 0 ? "Done" : `${remaining} left`}</em></h2>
            {visible.map((item) => {
              const have = Boolean(store.pantryHave[item.key]);
              const done = Boolean(store.groceryChecked[item.key]);
              const label = formatGroceryItem(item);
              return (
                <div key={item.key} className={have || done ? "groc-row dim" : "groc-row"}>
                  <label className="cx-check">
                    <input type="checkbox" checked={done || have} onChange={() => (have ? props.onPantry(item.key) : props.onCheck(item.key))} />
                    <span className="cx-box" aria-hidden="true" />
                    <span className="groc-label">{label}</span>
                  </label>
                  <a className="search-ico" href={storeSearchUrl(active, item.search)} target="_blank" rel="noreferrer" aria-label={`Search ${active.name} for ${item.search}`}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </a>
                  {!aisles && (
                    <button type="button" className="text-btn" aria-label={`${have ? "Need" : "Have"} ${item.name}`} onClick={() => props.onPantry(item.key)}>{have ? "Need" : "Have"}</button>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
      <details className="panel">
        <summary>All stores</summary>
        <p className="hint">Pick the stores you want in the row above.</p>
        <div className="chip-wrap" role="group" aria-label="Choose favourite stores">
          {props.stores.map((s) => (
            <Chip key={s.id} on={store.favouriteStoreIds.includes(s.id)} onClick={() => props.onFavourite(s.id)}>{s.name}</Chip>
          ))}
        </div>
        {custom.length > 0 && (
          <>
            <p className="subhead">Stores you added</p>
            {custom.map((s) => (
              <div key={s.id} className="custom-store">
                <span>{s.name}{s.address ? <span className="meta"> · {s.address}</span> : null}</span>
                <button type="button" className="text-btn" aria-label={`Remove ${s.name}`} onClick={() => { if (window.confirm(`Remove ${s.name}?`)) props.onRemove(s.id); }}>Remove</button>
              </div>
            ))}
          </>
        )}
      </details>
    </section>
  );
}

export function AddStoreSheet({ onClose, onSave, onNearMe, mapsUrl, locating }: {
  onClose: () => void;
  onSave: (store: SavedStore) => void;
  onNearMe: () => void;
  mapsUrl: string | null;
  locating: boolean;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [template, setTemplate] = useState("");
  const [error, setError] = useState("");
  return (
    <Sheet labelledBy="add-store-title" onClose={onClose}>
      <form className="sheet" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) { setError("Enter a store name."); return; }
        const searchTemplate = normalizeSearchTemplate(template);
        if (template.trim() && !searchTemplate) { setError("Enter a web address that starts with https://, or leave it empty."); return; }
        onSave({ id: `custom-${Date.now()}`, name: name.trim(), address: address.trim() || undefined, searchTemplate, custom: true });
      }}>
        <div className="sheet-handle" />
        <div className="sheet-top">
          <h2 id="add-store-title" tabIndex={-1} data-autofocus>Add a store</h2>
          <button type="button" className="text-btn" onClick={onClose}>Close</button>
        </div>
        <p className="lede">Save a shop you actually use. A search URL can include {"{q}"} for the item.</p>
        <label className="field">Store name<input value={name} onChange={(e) => { setError(""); setName(e.target.value); }} required maxLength={60} /></label>
        <label className="field">Branch or address (optional)<input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} /></label>
        <label className="field">Search URL template (optional)<input value={template} onChange={(e) => { setError(""); setTemplate(e.target.value); }} placeholder="https://example.com/search?q={q}" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
        {error && <p className="warn" role="alert">{error}</p>}
        <div className="row-actions">
          {mapsUrl
            ? <a className="ghost" href={mapsUrl} target="_blank" rel="noreferrer">Open Maps</a>
            : <button type="button" className="ghost" onClick={onNearMe} disabled={locating}>{locating ? "Locating…" : "Find stores near me"}</button>}
          <button type="submit" className="solid">Save store</button>
        </div>
      </form>
    </Sheet>
  );
}
