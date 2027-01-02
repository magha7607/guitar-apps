import type { SavedStore } from "./types";

/**
 * Stores without a template have no useful online product search (their site
 * search covers recipes, flyers, or a few house products), so they fall back
 * to a web search.
 */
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
  { id: "farmboy", name: "Farm Boy", searchTemplate: "https://www.farmboy.ca/search/{q}/?search_type=farmboy_products" },
  { id: "tt", name: "T&T", searchTemplate: "https://www.tntsupermarket.com/eng/search.html?query={q}" },
  { id: "adonis", name: "Adonis" },
  { id: "nations", name: "Nations Fresh Foods" },
  { id: "iqbal", name: "Iqbal Foods", searchTemplate: "https://iqbalfoods.ca/shop?query={q}" },
  { id: "btrust", name: "Btrust" },
];

export const DEFAULT_FAVOURITES = ["loblaws", "foodbasics", "nofrills", "metro", "iqbal"];

/** Kept for older tests and docs. */
export const LOBLAWS_SEARCH = "https://www.loblaws.ca/en/search?search-bar=";
export const FOOD_BASICS_SEARCH = "https://www.foodbasics.ca/search?filter=";

export function findStore(stores: SavedStore[], id: string): SavedStore {
  return stores.find((s) => s.id === id) ?? BUILTIN_STORES.find((s) => s.id === id) ?? BUILTIN_STORES[0]!;
}

/**
 * Accept only web addresses. A bare "example.com/search?q=" gets https://.
 * Returns null when the text cannot be a safe link.
 */
export function normalizeTemplate(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^[^/:]+:\d+/.test(raw);
  if (hasScheme && !/^https?:\/\//i.test(raw)) return null;
  const url = hasScheme ? raw : `https://${raw}`;
  try {
    const parsed = new URL(url.replaceAll("{q}", "x"));
    if (!parsed.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
}

export function hasStoreSearch(store: SavedStore): boolean {
  return normalizeTemplate(store.searchTemplate) !== null;
}

export function storeSearchUrl(store: SavedStore | string, item: string): string {
  const resolved = typeof store === "string" ? findStore(BUILTIN_STORES, store) : store;
  const term = item.trim();
  const q = encodeURIComponent(term);
  const template = normalizeTemplate(resolved.searchTemplate);
  if (template) {
    if (template.includes("{q}")) return template.replaceAll("{q}", q);
    if (/[=/]$/.test(template) && template.includes("?")) return `${template}${q}`;
    const [beforeHash, hash] = template.split("#", 2);
    const joined = `${beforeHash}${beforeHash!.includes("?") ? (/[?&]$/.test(beforeHash!) ? "" : "&") : "?"}q=${q}`;
    return hash === undefined ? joined : `${joined}#${hash}`;
  }
  return `https://www.google.com/search?q=${encodeURIComponent(`${term} ${resolved.name}`)}`;
}

export function storeLabel(store: SavedStore | string): string {
  if (typeof store === "string") return findStore(BUILTIN_STORES, store).name;
  return store.name;
}

export function mapsSearchUrl(lat?: number, lng?: number): string {
  if (lat != null && lng != null) return `https://www.google.com/maps/search/grocery+stores/@${lat.toFixed(5)},${lng.toFixed(5)},14z`;
  return "https://www.google.com/maps/search/?api=1&query=grocery+stores+near+me";
}

export function mapsDirectionsUrl(place: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
}

export function monogram(name: string): string {
  const parts = name.replace(/['’]/g, "").split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return [...parts[0]!].slice(0, 2).join("").toUpperCase();
  return `${[...parts[0]!][0]}${[...parts[1]!][0]}`.toUpperCase();
}

export function mergeStores(custom: SavedStore[]): SavedStore[] {
  const ids = new Set(BUILTIN_STORES.map((s) => s.id));
  return [...BUILTIN_STORES, ...custom.filter((s) => !ids.has(s.id))];
}
