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

export function recipeViolations(recipe: Recipe): string[] {
  const hits = new Set<string>();
  const blobs = [recipe.title, recipe.leftoverNote ?? "", ...recipe.tags, ...recipe.steps];
  for (const blob of blobs) {
    for (const hit of textViolations(blob, false)) hits.add(hit);
  }
  for (const ing of recipe.ingredients) {
    for (const hit of textViolations(ing.name, true)) hits.add(hit);
    if (ingredientLooksLikeMeat(ing.name) && !ingredientIsAllowedMeat(ing.name)) {
      hits.add(`whole-cut-or-unspecified-meat:${ing.name}`);
    }
  }
  if (recipe.protein === "mince" || recipe.protein === "burger") {
    const meat = recipe.ingredients.filter((i) => ingredientLooksLikeMeat(i.name));
    if (meat.length === 0) hits.add("missing-mince-or-burger");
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
