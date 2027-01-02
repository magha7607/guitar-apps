import { describe, expect, it } from "vitest";
import { migrateStore } from "../src/lib/storage";
import { storeSearchUrl } from "../src/lib/stores";

describe("storage migration", () => {
  it("keeps an existing plan and maps the old Food Basics choice", () => {
    const migrated = migrateStore({
      store: "foodbasics",
      plan: [{ date: "2027-01-02", weekday: 6, recipeId: "chana-masala", locked: true, cooked: false, servings: 2 }],
      groceryChecked: { "eggs|large": true },
      theme: "light",
      textSize: "large",
    });
    expect(migrated.plan).toHaveLength(1);
    expect(migrated.plan[0]?.locked).toBe(true);
    expect(migrated.defaultStoreId).toBe("foodbasics");
    expect(migrated.favouriteStoreIds).toContain("foodbasics");
    expect(migrated.groceryChecked["eggs|large"]).toBe(true);
    expect(migrated.theme).toBe("light");
    expect(migrated.onboarded).toBe(true);
    expect(migrated.shopView).toBe("aisles");
    expect(migrated.lastPrefs.proteins).toEqual(["vegetarian", "tofu", "beef"]);
  });

  it("builds store search links and Google fallbacks", () => {
    expect(storeSearchUrl("loblaws", "red lentils")).toBe("https://www.loblaws.ca/en/search?search-bar=red%20lentils");
    expect(storeSearchUrl("foodbasics", "paneer")).toBe("https://www.foodbasics.ca/search?filter=paneer");
    expect(storeSearchUrl("longos", "paneer")).toContain("google.com/search");
  });
});
