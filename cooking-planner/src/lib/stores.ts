import type { StoreId } from "./types";

/** Canonical Loblaws search. `/search?search-bar=` 307s to this `/en/search` path. */
export const LOBLAWS_SEARCH = "https://www.loblaws.ca/en/search?search-bar=";

/** Verified Food Basics product search. */
export const FOOD_BASICS_SEARCH = "https://www.foodbasics.ca/search?filter=";

export function storeSearchUrl(store: StoreId, item: string): string {
  const q = encodeURIComponent(item.trim());
  if (store === "loblaws") return `${LOBLAWS_SEARCH}${q}`;
  return `${FOOD_BASICS_SEARCH}${q}`;
}

export function storeLabel(store: StoreId): string {
  return store === "loblaws" ? "Loblaws" : "Food Basics";
}
