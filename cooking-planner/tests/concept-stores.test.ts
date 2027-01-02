import { describe, expect, it } from "vitest";
import { CONCEPT_STORES, storeSearchUrl } from "../src/concepts/stores";

describe("concept store search URLs", () => {
  it("includes the requested GTA chains", () => {
    const names = CONCEPT_STORES.map((s) => s.name);
    for (const name of ["Loblaws", "No Frills", "Real Canadian Superstore", "Fortinos", "Food Basics", "Metro", "Sobeys", "FreshCo", "Walmart", "Costco", "Longo's", "Farm Boy", "T&T", "Adonis", "Nations Fresh Foods", "Iqbal Foods", "Btrust"]) {
      expect(names).toContain(name);
    }
  });

  it("builds verified templates and Google fallbacks", () => {
    const loblaws = CONCEPT_STORES.find((s) => s.id === "loblaws")!;
    const metro = CONCEPT_STORES.find((s) => s.id === "metro")!;
    const longos = CONCEPT_STORES.find((s) => s.id === "longos")!;
    expect(storeSearchUrl(loblaws, "red lentils")).toBe("https://www.loblaws.ca/en/search?search-bar=red%20lentils");
    expect(storeSearchUrl(metro, "paneer")).toBe("https://www.metro.ca/en/online-grocery/search?filter=paneer");
    expect(storeSearchUrl(longos, "paneer")).toContain("google.com/search");
  });
});
