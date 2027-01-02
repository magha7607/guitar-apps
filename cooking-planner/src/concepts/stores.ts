export interface ConceptStore {
  id: string;
  name: string;
  searchTemplate?: string;
  verified: "live" | "pattern" | "fallback";
  note: string;
}

export const CONCEPT_STORES: ConceptStore[] = [
  { id: "loblaws", name: "Loblaws", searchTemplate: "https://www.loblaws.ca/en/search?search-bar={q}", verified: "pattern", note: "PC Express search. /search?search-bar= redirects to /en/search." },
  { id: "nofrills", name: "No Frills", searchTemplate: "https://www.nofrills.ca/en/search?search-bar={q}", verified: "pattern", note: "Same PC Express search path as Loblaws; host returned 200." },
  { id: "superstore", name: "Real Canadian Superstore", searchTemplate: "https://www.realcanadiansuperstore.ca/en/search?search-bar={q}", verified: "pattern", note: "PC Express search; host returned 200." },
  { id: "fortinos", name: "Fortinos", searchTemplate: "https://www.fortinos.ca/en/search?search-bar={q}", verified: "pattern", note: "PC Express search; host returned 200." },
  { id: "foodbasics", name: "Food Basics", searchTemplate: "https://www.foodbasics.ca/search?filter={q}", verified: "live", note: "Live results for chickpeas." },
  { id: "metro", name: "Metro", searchTemplate: "https://www.metro.ca/en/online-grocery/search?filter={q}", verified: "live", note: "Live results for chickpeas." },
  { id: "sobeys", name: "Sobeys", searchTemplate: "https://voila.ca/search?q={q}", verified: "live", note: "Sobeys online grocery search is on Voilà." },
  { id: "freshco", name: "FreshCo", searchTemplate: "https://voila.ca/search?q={q}", verified: "live", note: "FreshCo delivery search runs on Voilà. freshco.com/?q= is not a product search." },
  { id: "walmart", name: "Walmart", searchTemplate: "https://www.walmart.ca/en/search?q={q}", verified: "pattern", note: "Documented walmart.ca search. Site blocks automated fetches." },
  { id: "costco", name: "Costco", searchTemplate: "https://www.costco.ca/s?keyword={q}", verified: "pattern", note: "Costco.ca search page loads for keyword=." },
  { id: "longos", name: "Longo's", verified: "fallback", note: "No public product-search URL found. Falls back to Google." },
  { id: "farmboy", name: "Farm Boy", searchTemplate: "https://www.farmboy.ca/?s={q}", verified: "live", note: "WordPress search returns Farm Boy chickpea products." },
  { id: "tt", name: "T&T", searchTemplate: "https://www.tntsupermarket.com/eng/search.html?query={q}", verified: "pattern", note: "Search page lists products for a query." },
  { id: "adonis", name: "Adonis", verified: "fallback", note: "No public product-search URL found. Falls back to Google." },
  { id: "nations", name: "Nations Fresh Foods", verified: "fallback", note: "Site search returned no product hits. Falls back to Google." },
  { id: "iqbal", name: "Iqbal Foods", verified: "fallback", note: "Online shop did not honour a search query. Falls back to Google." },
  { id: "btrust", name: "Btrust", searchTemplate: "https://www.btrustsupermarket.com/search?q={q}", verified: "live", note: "Search page responds; catalogue is thin, so Google is offered too." },
];

export function storeSearchUrl(store: ConceptStore, item: string): string {
  const q = encodeURIComponent(item.trim());
  if (store.searchTemplate) return store.searchTemplate.replace("{q}", q);
  return `https://www.google.com/search?q=${encodeURIComponent(`${item} ${store.name}`)}`;
}

export function mapsSearchUrl(lat?: number, lng?: number): string {
  if (lat != null && lng != null) {
    return `https://www.google.com/maps/search/grocery+stores/@${lat},${lng},14z`;
  }
  return "https://www.google.com/maps/search/grocery+stores+near+me";
}

export function mapsDirectionsUrl(place: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
}
