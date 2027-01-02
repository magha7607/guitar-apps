export type Dest = "tonight" | "week" | "shop" | "recipes" | "settings" | "cook" | "plan" | "add-store";

export interface Route {
  dest: Dest;
  recipeId: string | null;
  /** Planned date the recipe or cook screen was opened from. */
  date: string | null;
}

const SIMPLE: Dest[] = ["week", "shop", "settings", "plan", "add-store"];

export function parseHash(hash: string): Route {
  const [head = "", id, date] = hash.replace(/^#\/?/, "").split("/");
  if (head === "recipes" || head === "cook" || (head === "recipe" && id)) {
    return { dest: head === "cook" ? "cook" : "recipes", recipeId: id || null, date: date || null };
  }
  const dest = SIMPLE.find((d) => d === head) ?? "tonight";
  return { dest, recipeId: null, date: null };
}

export function routeHash(dest: Dest, id?: string, date?: string): string {
  return `#/${[dest, id, id ? date : undefined].filter(Boolean).join("/")}`;
}

export const TITLES: Record<Dest, string> = {
  tonight: "Tonight",
  week: "Week",
  shop: "Shop",
  "add-store": "Shop",
  recipes: "Recipes",
  settings: "Settings",
  cook: "Cook mode",
  plan: "Plan",
};
