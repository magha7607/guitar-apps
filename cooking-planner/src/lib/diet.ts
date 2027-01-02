import { isProteinTag, proteinGroup } from "./protein";
import type { Recipe } from "./types";

const SEAFOOD_AND_POULTRY = [
  "chicken",
  "poultry",
  "turkey",
  "duck",
  "goose",
  "hen",
  "cornish",
  "fish",
  "seafood",
  "shrimp",
  "prawn",
  "prawns",
  "crab",
  "lobster",
  "salmon",
  "tuna",
  "cod",
  "tilapia",
  "anchovy",
  "anchovies",
  "sardine",
  "sardines",
  "clam",
  "clams",
  "mussel",
  "mussels",
  "oyster",
  "oysters",
  "scallop",
  "scallops",
  "squid",
  "octopus",
  "haddock",
  "halibut",
  "trout",
  "bass",
  "mackerel",
  "snapper",
  "mahi",
  "calamari",
  "caviar",
  "roe",
  "surimi",
  "eel",
  "swordfish",
  "catfish",
  "hake",
  "pollock",
  "fish sauce",
  "oyster sauce",
  "shrimp paste",
  "worcestershire",
];

const CHICKEN_TERMS = ["chicken", "poultry"];
const SEAFOOD_TERMS = SEAFOOD_AND_POULTRY.filter((term) => !CHICKEN_TERMS.includes(term) && term !== "turkey" && term !== "duck" && term !== "goose" && term !== "hen" && term !== "cornish");

const WHOLE_CUTS = [
  "steak",
  "chop",
  "chops",
  "breast",
  "thigh",
  "thighs",
  "wing",
  "wings",
  "drumstick",
  "drumsticks",
  "cutlet",
  "cutlets",
  "loin",
  "ribs",
  "ribeye",
  "sirloin",
  "brisket",
  "flank",
  "skirt steak",
  "stew meat",
  "stewing beef",
  "beef cubes",
  "lamb cubes",
  "lamb shoulder",
  "lamb leg",
  "goat cubes",
  "mutton",
  "bacon",
  "ham",
  "sausage",
  "sausages",
  "pepperoni",
  "salami",
  "prosciutto",
  "pancetta",
  "deli meat",
  "hot dog",
  "hotdog",
  "pork belly",
  "pork loin",
  "pork chop",
  "lamb chop",
  "veal",
  "venison",
];

const CHICKEN_CUTS = new Set(["breast", "thigh", "thighs", "wing", "wings", "drumstick", "drumsticks", "cutlet", "cutlets"]);

const ALLOWED_MEAT = [
  "ground beef",
  "ground lamb",
  "beef mince",
  "lamb mince",
  "minced beef",
  "minced lamb",
  "keema",
  "mince",
  "minced",
  "burger",
  "burgers",
  "patty",
  "patties",
  "extra-lean ground beef",
  "lean ground beef",
  "lean ground lamb",
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9+\s-]/g, " ");
}

function hasPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|[^a-z])${escaped}(?:$|[^a-z])`, "i");
  return re.test(text);
}

export function textViolations(text: string, includeWholeCuts: boolean): string[] {
  const n = normalize(text);
  const hits: string[] = [];
  for (const term of SEAFOOD_AND_POULTRY) {
    if (hasPhrase(n, term)) hits.push(term);
  }
  if (includeWholeCuts) {
    for (const term of WHOLE_CUTS) {
      if (hasPhrase(n, term)) hits.push(term);
    }
  }
  return hits;
}

export function ingredientLooksLikeMeat(name: string): boolean {
  const n = normalize(name);
  return /\b(beef|lamb|goat|mutton|pork|meat|keema|mince|burger|patty|patties)\b/.test(n);
}

export function ingredientIsAllowedMeat(name: string): boolean {
  const n = normalize(name);
  return ALLOWED_MEAT.some((term) => n.includes(term));
}

function recipeBlob(recipe: Recipe): string {
  return normalize([recipe.title, recipe.leftoverNote ?? "", ...recipe.tags, ...recipe.steps, ...recipe.ingredients.map((i) => i.name)].join(" "));
}

export function recipeViolations(recipe: Recipe): string[] {
  const hits = new Set<string>();
  if (!isProteinTag(recipe.protein)) hits.add(`invalid-protein:${recipe.protein}`);
  const group = proteinGroup(recipe.protein);
  const blob = recipeBlob(recipe);
  const mentionsChicken = CHICKEN_TERMS.some((term) => hasPhrase(blob, term));
  const mentionsSeafood = SEAFOOD_TERMS.some((term) => hasPhrase(blob, term));
  const mentionsTofu = hasPhrase(blob, "tofu");
  const meatIngredients = recipe.ingredients.filter((i) => ingredientLooksLikeMeat(i.name));

  if (group === "vegetarian" || group === "tofu") {
    for (const term of textViolations(blob, false)) hits.add(term);
    for (const ing of recipe.ingredients) {
      for (const hit of textViolations(ing.name, true)) hits.add(hit);
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`meat:${ing.name}`);
    }
  }

  if (group === "tofu" && !mentionsTofu) hits.add("missing-tofu");
  if (group === "vegetarian" && recipe.protein === "tofu") hits.add("tofu-tagged-as-vegetarian");

  if (group === "beef") {
    for (const term of SEAFOOD_AND_POULTRY) {
      if (hasPhrase(blob, term)) hits.add(term);
    }
    for (const ing of recipe.ingredients) {
      for (const hit of textViolations(ing.name, true)) hits.add(hit);
      if (ingredientLooksLikeMeat(ing.name) && !ingredientIsAllowedMeat(ing.name)) {
        hits.add(`whole-cut-or-unspecified-meat:${ing.name}`);
      }
    }
    if (meatIngredients.length === 0) hits.add("missing-mince-or-burger");
  }

  if (group === "chicken") {
    if (!mentionsChicken) hits.add("missing-chicken");
    if (mentionsSeafood) hits.add("seafood-in-chicken-recipe");
    for (const ing of recipe.ingredients) {
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`beef-in-chicken-recipe:${ing.name}`);
      for (const term of WHOLE_CUTS) {
        if (!CHICKEN_CUTS.has(term) && hasPhrase(normalize(ing.name), term)) hits.add(term);
      }
    }
  }

  if (group === "seafood") {
    if (!mentionsSeafood) hits.add("missing-seafood");
    if (mentionsChicken) hits.add("chicken-in-seafood-recipe");
    for (const ing of recipe.ingredients) {
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`meat-in-seafood-recipe:${ing.name}`);
    }
  }

  return [...hits];
}

export function recipeIsDietSafe(recipe: Recipe): boolean {
  return recipeViolations(recipe).length === 0;
}

export function libraryDietReport(recipes: Recipe[]): { id: string; violations: string[] }[] {
  return recipes
    .map((recipe) => ({ id: recipe.id, violations: recipeViolations(recipe) }))
    .filter((row) => row.violations.length > 0);
}
