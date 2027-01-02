import type { SavedStore } from "./types";

export const BUILTIN_STORES: SavedStore[] = [
  { id: "loblaws", name: "Loblaws", searchTemplate: "https://www.loblaws.ca/en/search?search-bar={q}" },
  { id: "nofrills", name: "No Frills", searchTemplate: "https://www.nofrills.ca/en/search?search-bar={q}" },
  { id: "superstore", name: "Real Canadian Superstore", searchTemplate: "https://www.realcanadiansuperstore.ca/en/search?search-bar={q}" },
  { id: "fortinos", name: "Fortinos", searchTemplate: "https://www.fortinos.ca/en/search?search-bar={q}" },
  { id: "foodbasics", name: "Food Basics", searchTemplate: "https://www.foodbasics.ca/search?filter={q}" },
  { id: "metro", name: "Metro", searchTemplate: "https://www.metro.ca/en/online-grocery/search?filter={q}" },
  { id: "sobeys", name: "Sobeys", searchTemplate: "https://www.sobeys.com/?query={q}&tab=products" },
  { id: "freshco", name: "FreshCo", searchTemplate: "https://www.freshco.com/?query={q}&tab=products" },
  { id: "walmart", name: "Walmart", searchTemplate: "https://www.walmart.ca/en/search?q={q}" },
  { id: "costco", name: "Costco", searchTemplate: "https://www.costco.ca/s?keyword={q}" },
  { id: "longos", name: "Longo's" },
  { id: "farmboy", name: "Farm Boy", searchTemplate: "https://www.farmboy.ca/?s={q}" },
  { id: "tt", name: "T&T", searchTemplate: "https://www.tntsupermarket.com/eng/search.html?query={q}" },
  { id: "adonis", name: "Adonis" },
  { id: "nations", name: "Nations Fresh Foods" },
  { id: "iqbal", name: "Iqbal Foods", searchTemplate: "https://iqbalfoods.ca/shop?query={q}" },
  // Btrust's own search only returns flyers, so it uses the web search fallback.
  { id: "btrust", name: "Btrust" },
];

export const DEFAULT_FAVOURITES = ["loblaws", "foodbasics", "nofrills", "metro", "iqbal"];

/** Kept for older tests and docs. */
export const LOBLAWS_SEARCH = "https://www.loblaws.ca/en/search?search-bar=";
export const FOOD_BASICS_SEARCH = "https://www.foodbasics.ca/search?filter=";

export function findStore(stores: SavedStore[], id: string): SavedStore {
  return stores.find((s) => s.id === id) ?? BUILTIN_STORES.find((s) => s.id === id) ?? BUILTIN_STORES[0]!;
}

/** Accepts only http(s) links. A bare domain gets https:// in front. */
export function normalizeSearchTemplate(raw: string | undefined): string | undefined {
  const text = raw?.trim().replace(/^\/\//, "https://");
  if (!text) return undefined;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+:\d+(?:[/?#]|$)/.test(text);
  if (hasScheme && !/^https?:\/\//i.test(text)) return undefined;
  const candidate = hasScheme ? text : `https://${text}`;
  try {
    const url = new URL(candidate.replaceAll("{q}", "item"));
    if (!url.hostname.includes(".")) return undefined;
    return candidate;
  } catch {
    return undefined;
  }
}

export function hasStoreSearch(store: SavedStore): boolean {
  return Boolean(normalizeSearchTemplate(store.searchTemplate));
}

export function storeSearchUrl(store: SavedStore | string, item: string): string {
  const resolved = typeof store === "string" ? findStore(BUILTIN_STORES, store) : store;
  const q = encodeURIComponent(item.trim());
  const template = normalizeSearchTemplate(resolved.searchTemplate);
  if (template?.includes("{q}")) return template.replaceAll("{q}", q);
  if (template) {
    const [base = "", hash] = template.split("#", 2);
    const joined = base.endsWith("=") ? `${base}${q}` : `${base}${/[?&]$/.test(base) ? "" : base.includes("?") ? "&" : "?"}q=${q}`;
    return hash === undefined ? joined : `${joined}#${hash}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${item.trim()} ${resolved.name}`)}`;
}

export function mapsSearchUrl(lat?: number, lng?: number): string {
  if (lat != null && lng != null) return `https://www.google.com/maps/search/grocery+stores/@${lat},${lng},14z`;
  return "https://www.google.com/maps/search/grocery+stores+near+me";
}

export function mapsDirectionsUrl(place: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
}

export function monogram(name: string): string {
  const parts = name.replace(/['’]/g, "").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return [...parts[0]!].slice(0, 2).join("").toUpperCase();
  return `${[...parts[0]!][0] ?? ""}${[...parts[1]!][0] ?? ""}`.toUpperCase();
}

export function mergeStores(custom: SavedStore[]): SavedStore[] {
  const ids = new Set(BUILTIN_STORES.map((s) => s.id));
  return [...BUILTIN_STORES, ...custom.filter((s) => !ids.has(s.id))];
}
