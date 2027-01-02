import { useEffect, useMemo, useRef, useState } from "react";
import { copyText, shareOrCopy } from "../lib/download";
import { formatGroceryItem, groceryListText, groupByAisle } from "../lib/grocery";
import { hasStoreSearch, mapsDirectionsUrl, mapsSearchUrl, monogram, normalizeTemplate, storeSearchUrl } from "../lib/stores";
import { AISLES, type AppStore, type GroceryItem, type SavedStore } from "../lib/types";
import { Chip, EmptyCard, Icon, Sheet, SheetHeader, useNotify } from "./common";

type Update = (fn: (s: AppStore) => AppStore) => void;

/**
 * Looks up the user's position, then offers a link. Opening a tab after the
 * lookup finishes is blocked as a popup, especially on iOS.
 */
function useNearMe() {
  const [state, setState] = useState<{ status: "idle" | "busy" | "ready" | "fallback"; url: string }>({ status: "idle", url: mapsSearchUrl() });
  const find = () => {
    if (!navigator.geolocation) {
      setState({ status: "fallback", url: mapsSearchUrl() });
      return;
    }
    setState({ status: "busy", url: mapsSearchUrl() });
    navigator.geolocation.getCurrentPosition(
      (pos) => setState({ status: "ready", url: mapsSearchUrl(pos.coords.latitude, pos.coords.longitude) }),
      () => setState({ status: "fallback", url: mapsSearchUrl() }),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };
  const result = (
    <div aria-live="polite">
      {state.status === "busy" ? <p className="hint">Finding your location…</p> : null}
      {state.status === "ready" || state.status === "fallback" ? (
        <div className="tip">
          <p>{state.status === "ready" ? "Location found." : "Could not get your location. Maps can still search near you."}</p>
          <a className="solid spaced" href={state.url} target="_blank" rel="noreferrer">Open nearby stores in Maps</a>
        </div>
      ) : null}
    </div>
  );
  return { find, result, busy: state.status === "busy" };
}

function GroceryRow({ item, store, active, update, showHave }: { item: GroceryItem; store: AppStore; active: SavedStore; update: Update; showHave: boolean }) {
  const have = Boolean(store.pantryHave[item.key]);
  const done = Boolean(store.groceryChecked[item.key]);
  return (
    <div className={have || done ? "groc-row dim" : "groc-row"}>
      <label className="cx-check">
        <input type="checkbox" checked={done} onChange={() => update((s) => ({ ...s, groceryChecked: { ...s.groceryChecked, [item.key]: !s.groceryChecked[item.key] } }))} />
        <span className="cx-box" aria-hidden="true" />
        <span className="groc-label">{formatGroceryItem(item)}{have ? <em> · at home</em> : null}</span>
      </label>
      <a className="search-ico" href={storeSearchUrl(active, item.search)} target="_blank" rel="noreferrer" aria-label={`Search ${active.name} for ${item.search}`}>
        <Icon name="search" />
      </a>
      {showHave ? (
        <button type="button" className="text-btn have-btn" aria-label={`${have ? "Need" : "Have"} ${item.name}`}
          onClick={() => update((s) => ({ ...s, pantryHave: { ...s.pantryHave, [item.key]: !s.pantryHave[item.key] } }))}>
          {have ? "Need" : "Have"}
        </button>
      ) : null}
    </div>
  );
}

export function ShopView({ items, store, stores, active, update, onAdd, onPlan }: {
  items: GroceryItem[];
  store: AppStore;
  stores: SavedStore[];
  active: SavedStore;
  update: Update;
  onAdd: () => void;
  onPlan: () => void;
}) {
  const notify = useNotify();
  const near = useNearMe();
  const groups = useMemo(() => groupByAisle(items), [items]);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>(".on");
    if (el && strip.current) strip.current.scrollLeft = Math.max(0, el.offsetLeft - strip.current.offsetLeft - 18);
  }, [active.id]);

  const visibleStores = stores.filter((s) => s.id === active.id || store.favouriteStoreIds.includes(s.id));
  const isDefault = store.defaultStoreId === active.id;
  const aisles = store.shopView === "aisles";
  const packed = items.filter((item) => store.groceryChecked[item.key] || store.pantryHave[item.key]).length;
  const staples = items.filter((item) => item.staple);
  const needStaples = staples.filter((item) => !store.pantryHave[item.key]);
  const anyChecked = items.some((item) => store.groceryChecked[item.key]);
  const listText = () => groceryListText(items, { pantryHave: store.pantryHave, storeName: active.name });
  const togglePantry = (key: string) => update((s) => ({ ...s, pantryHave: { ...s.pantryHave, [key]: !s.pantryHave[key] } }));
  const row = (item: GroceryItem) => <GroceryRow key={item.key} item={item} store={store} active={active} update={update} showHave={!aisles} />;

  return (
    <section>
      <div className="store-scroll" role="group" aria-label="Favourite stores" ref={strip}>
        {visibleStores.map((s) => (
          <button key={s.id} type="button" className={active.id === s.id ? "store-chip on" : "store-chip"} aria-pressed={active.id === s.id} onClick={() => update((st) => ({ ...st, store: s.id }))}>
            <span className="mono" aria-hidden="true">{monogram(s.name)}</span>
            <span>{s.name}</span>
            {store.defaultStoreId === s.id ? <span className="star" role="img" aria-label="default store">★</span> : null}
          </button>
        ))}
      </div>
      <div className="shop-actions" role="group" aria-label="Store actions">
        <button type="button" className="shop-action" onClick={onAdd} aria-label="Add a store"><Icon name="plus" /><span>Add</span></button>
        <button type="button" className="shop-action" onClick={near.find} disabled={near.busy}><Icon name="pin" /><span>Near me</span></button>
        <button type="button" className={isDefault ? "shop-action on" : "shop-action"} aria-label="Default store" aria-pressed={isDefault}
          onClick={() => {
            update((s) => ({ ...s, defaultStoreId: active.id, store: active.id, favouriteStoreIds: s.favouriteStoreIds.includes(active.id) ? s.favouriteStoreIds : [...s.favouriteStoreIds, active.id] }));
            notify(`${active.name} is your default store`);
          }}>
          <Icon name="star" filled={isDefault} /><span>Default</span>
        </button>
        <a className="shop-action" href={mapsDirectionsUrl(active.address ? `${active.name} ${active.address}` : `${active.name} Toronto`)} target="_blank" rel="noreferrer"><Icon name="arrow" /><span>Directions</span></a>
      </div>
      {near.result}

      {items.length === 0 ? (
        <EmptyCard title="Nothing to buy yet" action="Start planning" onAction={onPlan}>Build a plan first, then the list fills in.</EmptyCard>
      ) : (
        <>
          <div className="shop-views">
            <div className="view-toggle" role="group" aria-label="Grocery view">
              <Chip on={aisles} onClick={() => update((s) => ({ ...s, shopView: "aisles" }))}>Aisles</Chip>
              <Chip on={!aisles} onClick={() => update((s) => ({ ...s, shopView: "list" }))}>List</Chip>
            </div>
            <div className="view-toggle">
              <button type="button" className="ghost" aria-label="Copy grocery list" onClick={async () => notify((await copyText(listText())) ? "Grocery list copied" : "Could not copy")}>Copy</button>
              <button type="button" className="ghost" aria-label="Share grocery list" onClick={async () => {
                const result = await shareOrCopy({ title: "Grocery list", text: listText() });
                if (result === "copied") notify("Grocery list copied");
                if (result === "failed") notify("Could not share");
              }}>Share</button>
            </div>
          </div>
          {!hasStoreSearch(active) ? <p className="hint">{active.name} has no online product search here, so item searches open Google.</p> : null}
          <div className="progress">
            <div className="progress-head">
              <span aria-live="polite">{packed} of {items.length} packed</span>
              {anyChecked ? (
                <button type="button" className="text-btn" onClick={() => {
                  const before = store.groceryChecked;
                  update((s) => ({ ...s, groceryChecked: {} }));
                  notify("Checks cleared", { label: "Undo", run: () => update((s) => ({ ...s, groceryChecked: before })) });
                }}>Uncheck all</button>
              ) : null}
            </div>
            <div className="progress-track" aria-hidden="true"><i style={{ width: `${Math.round((packed / items.length) * 100)}%` }} /></div>
          </div>
          {aisles && staples.length > 0 ? (
            <details className="pantry">
              <summary>
                <span>Pantry staples</span>
                <em>{staples.length - needStaples.length} of {staples.length} at home</em>
              </summary>
              <p className="hint">Tap what you already have to take it off the list.</p>
              <div className="chip-wrap" role="group" aria-label="Pantry staples at home">
                {staples.map((item) => <Chip key={item.key} on={Boolean(store.pantryHave[item.key])} onClick={() => togglePantry(item.key)}>{item.name}</Chip>)}
              </div>
              {needStaples.length > 1 ? (
                <button type="button" className="text-btn" onClick={() => update((s) => ({ ...s, pantryHave: { ...s.pantryHave, ...Object.fromEntries(staples.map((i) => [i.key, true])) } }))}>I have all of these</button>
              ) : null}
            </details>
          ) : null}
          {AISLES.map((aisle) => {
            const visible = aisles ? groups[aisle.id].filter((item) => !item.staple) : groups[aisle.id];
            if (visible.length === 0) return null;
            return (
              <section key={aisle.id} className="aisle">
                <h2>{aisle.label} <em>{visible.length}</em></h2>
                {visible.map(row)}
              </section>
            );
          })}
          {aisles && needStaples.length > 0 ? (
            <section className="aisle">
              <h2>Staples to buy <em>{needStaples.length}</em></h2>
              {needStaples.map(row)}
            </section>
          ) : null}
        </>
      )}

      <details className="panel">
        <summary>All stores</summary>
        <p className="hint">Choose which stores appear in the row above.</p>
        <div className="chip-wrap" role="group" aria-label="All stores">
          {stores.map((s) => (
            <Chip key={s.id} on={store.favouriteStoreIds.includes(s.id)} onClick={() => update((st) => ({
              ...st,
              favouriteStoreIds: st.favouriteStoreIds.includes(s.id) ? st.favouriteStoreIds.filter((x) => x !== s.id) : [...st.favouriteStoreIds, s.id],
            }))}>{s.name}</Chip>
          ))}
        </div>
      </details>
    </section>
  );
}

export function AddStoreSheet({ onClose, onSave }: { onClose: () => void; onSave: (store: SavedStore) => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [template, setTemplate] = useState("");
  const [tried, setTried] = useState(false);
  const near = useNearMe();
  const url = normalizeTemplate(template);
  const nameError = tried && !name.trim();
  const urlError = tried && Boolean(template.trim()) && !url;
  return (
    <Sheet titleId="add-store-title" onClose={onClose} onSubmit={() => {
      setTried(true);
      if (!name.trim() || (template.trim() && !url)) return;
      onSave({ id: `custom-${Date.now()}`, name: name.trim().slice(0, 60), address: address.trim() || undefined, searchTemplate: url ?? undefined, custom: true });
    }}>
      <SheetHeader onClose={onClose}><h2 id="add-store-title">Add a store</h2></SheetHeader>
      <p className="lede">Save a shop you actually use. A search URL can include {"{q}"} for the item.</p>
      <label className="field">Store name
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="off" enterKeyHint="next" aria-invalid={nameError} aria-describedby={nameError ? "name-error" : undefined} />
      </label>
      {nameError ? <p id="name-error" className="error" role="alert">Enter a store name.</p> : null}
      <label className="field">Branch or address<input value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" enterKeyHint="next" /></label>
      <label className="field">Search URL template
        <input value={template} onChange={(e) => setTemplate(e.target.value)} placeholder="https://example.com/search?q={q}" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-invalid={urlError} aria-describedby={urlError ? "url-error" : undefined} />
      </label>
      {urlError ? <p id="url-error" className="error" role="alert">Enter a web address such as https://example.com/search?q={"{q}"}, or leave it blank.</p> : null}
      {near.result}
      <div className="wizard-nav">
        <button type="button" className="ghost" onClick={near.find} disabled={near.busy}>Find stores near me</button>
        <button type="submit" className="solid">Save store</button>
      </div>
    </Sheet>
  );
}
