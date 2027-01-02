export type Cuisine =
  | "pakistani"
  | "indian"
  | "italian"
  | "mexican"
  | "middle-eastern"
  | "east-asian"
  | "mediterranean"
  | "american"
  | "canadian";

export type Protein = "lentils" | "beans" | "paneer" | "tofu" | "eggs" | "mince" | "burger" | "veg" | "chicken" | "seafood";

export type ProteinGroup = "vegetarian" | "tofu" | "beef" | "chicken" | "seafood";

export type Aisle = "produce" | "dairy" | "meat" | "seafood" | "pantry" | "spices" | "frozen" | "bakery";

export type StoreId = string;

export type ShopView = "aisles" | "list";

export interface SavedStore {
  id: string;
  name: string;
  address?: string;
  searchTemplate?: string;
  custom?: boolean;
}

export type ThemePref = "light" | "dark" | "system";

export type TextSize = "small" | "medium" | "large" | "xlarge";

export type PlanScope = "week" | "today";

export interface Ingredient {
  name: string;
  qty: number;
  unit: string;
  aisle: Aisle;
  staple?: boolean;
  search?: string;
}

export interface Recipe {
  id: string;
  title: string;
  cuisine: Cuisine;
  protein: Protein;
  totalMin: number;
  activeMin: number;
  servings: number;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  nutrition: { kcal: number; proteinG: number; note: string };
  batchFriendly: boolean;
  leftoverNote?: string;
}

export interface Preferences {
  scope: PlanScope;
  cuisines: Cuisine[];
  proteins: ProteinGroup[];
  servings: number;
  cookingDays: number[];
  dislikes: string[];
  workHomeTime: string;
  offHomeTime: string;
  workDays: number[];
  shopDay: number;
  shopTime: string;
  dinnerTime: string;
}

export interface DayPlan {
  date: string;
  weekday: number;
  recipeId: string;
  locked: boolean;
  cooked: boolean;
  servings: number;
  leftoverFrom?: string;
  batchCook?: boolean;
  /** Extra portions cooked for tomorrow's lunch. */
  extraServings?: number;
  /** Easy side added to the grocery list for this night. */
  sideId?: string;
}

export interface GroceryItem {
  key: string;
  name: string;
  qty: number;
  unit: string;
  aisle: Aisle;
  staple: boolean;
  search: string;
}

export interface AppStore {
  prefs: Preferences | null;
  lastPrefs: Preferences;
  plan: DayPlan[];
  groceryChecked: Record<string, boolean>;
  pantryHave: Record<string, boolean>;
  store: StoreId;
  stores: SavedStore[];
  favouriteStoreIds: string[];
  defaultStoreId: string;
  shopView: ShopView;
  onboarded: boolean;
  theme: ThemePref;
  textSize: TextSize;
  /** Recipe ids from recent plans, newest first, so the next plan feels different. */
  recentRecipeIds: string[];
}

export const CUISINES: { id: Cuisine; label: string }[] = [
  { id: "pakistani", label: "Pakistani / Desi" },
  { id: "indian", label: "Indian" },
  { id: "italian", label: "Italian" },
  { id: "mexican", label: "Mexican" },
  { id: "middle-eastern", label: "Middle Eastern" },
  { id: "east-asian", label: "East Asian" },
  { id: "mediterranean", label: "Mediterranean" },
  { id: "american", label: "American" },
  { id: "canadian", label: "Canadian comfort" },
];

export const AISLES: { id: Aisle; label: string }[] = [
  { id: "produce", label: "Produce" },
  { id: "dairy", label: "Dairy & eggs" },
  { id: "meat", label: "Meat" },
  { id: "seafood", label: "Seafood" },
  { id: "bakery", label: "Bakery" },
  { id: "pantry", label: "Pantry" },
  { id: "spices", label: "Spices" },
  { id: "frozen", label: "Frozen" },
];

export const PROTEIN_GROUPS: { id: ProteinGroup; label: string; hint: string }[] = [
  { id: "vegetarian", label: "Vegetarian", hint: "Paneer, eggs, lentils, beans" },
  { id: "tofu", label: "Tofu", hint: "Tofu-led dishes" },
  { id: "beef", label: "Beef", hint: "Mince and burgers" },
  { id: "chicken", label: "Chicken", hint: "Chicken breast and thighs" },
  { id: "seafood", label: "Seafood", hint: "Fish and shrimp" },
];

export const DEFAULT_PROTEINS: ProteinGroup[] = ["vegetarian", "tofu", "beef"];

export const RECIPE_PROTEINS: Protein[] = ["lentils", "beans", "paneer", "tofu", "eggs", "mince", "burger", "veg", "chicken", "seafood"];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const DEFAULT_PREFS: Preferences = {
  scope: "week",
  cuisines: ["pakistani", "indian", "mediterranean", "italian"],
  proteins: [...DEFAULT_PROTEINS],
  servings: 2,
  cookingDays: [0, 1, 2, 3, 4, 5, 6],
  dislikes: [],
  workHomeTime: "19:15",
  offHomeTime: "18:00",
  workDays: [1, 2, 3, 4],
  shopDay: 0,
  shopTime: "11:00",
  dinnerTime: "20:00",
};
