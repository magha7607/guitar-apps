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
const OTHER_POULTRY = ["turkey", "duck", "goose", "hen", "cornish"];
const SEAFOOD_TERMS = SEAFOOD_AND_POULTRY.filter((term) => !CHICKEN_TERMS.includes(term) && !OTHER_POULTRY.includes(term));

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

const ALLOWED_MEAT = ["ground beef", "beef mince", "minced beef", "beef keema", "beef burger", "beef burgers", "beef patty", "beef patties"];

/** Ingredients that prove each vegetarian tag. */
const VEG_TAG_TERMS: Record<string, RegExp> = {
  lentils: /lentil|daal|\bdal\b|urad/,
  beans: /chickpea|beans|split .*peas/,
  paneer: /paneer/,
  eggs: /\beggs?\b/,
  tofu: /\btofu\b/,
};

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9+\s-]/g, " ");
}

const phraseCache = new Map<string, RegExp>();

function hasPhrase(text: string, phrase: string): boolean {
  let re = phraseCache.get(phrase);
  if (!re) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?:^|[^a-z])${escaped}(?:$|[^a-z])`, "i");
    phraseCache.set(phrase, re);
  }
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
  if (/\bburger buns?\b/.test(n)) return false;
  return /\b(beef|lamb|goat|mutton|pork|meat|keema|mince|burger|patty|patties)\b/.test(n);
}

export function ingredientIsAllowedMeat(name: string): boolean {
  const n = normalize(name);
  return ALLOWED_MEAT.some((term) => hasPhrase(n, term));
}

function recipeBlob(recipe: Recipe): string {
  return normalize([recipe.title, recipe.leftoverNote ?? "", ...recipe.tags, ...recipe.steps, ...recipe.ingredients.map((i) => i.name)].join(" "));
}

export function recipeViolations(recipe: Recipe): string[] {
  const hits = new Set<string>();
  if (!isProteinTag(recipe.protein)) hits.add(`invalid-protein:${recipe.protein}`);
  const group = proteinGroup(recipe.protein);
  const blob = recipeBlob(recipe);
  const names = recipe.ingredients.map((i) => normalize(i.name));
  const hasIngredient = (terms: string[]) => names.some((name) => terms.some((term) => hasPhrase(name, term)));
  const mentionsChicken = CHICKEN_TERMS.some((term) => hasPhrase(blob, term));
  const mentionsSeafood = SEAFOOD_TERMS.some((term) => hasPhrase(blob, term));
  const meatIngredients = recipe.ingredients.filter((i) => ingredientLooksLikeMeat(i.name));

  const tagTerms = VEG_TAG_TERMS[recipe.protein];
  if (tagTerms && !names.some((name) => tagTerms.test(name.replace("green beans", "")))) hits.add(`missing-${recipe.protein}`);

  if (group === "vegetarian" || group === "tofu") {
    for (const term of textViolations(blob, false)) hits.add(term);
    for (const ing of recipe.ingredients) {
      for (const hit of textViolations(ing.name, true)) hits.add(hit);
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`meat:${ing.name}`);
    }
  }

  if (group === "vegetarian" && hasIngredient(["tofu"])) hits.add("tofu-tagged-as-vegetarian");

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
    if (recipe.protein === "burger" && !/burger/.test(blob)) hits.add("missing-burger");
  }

  if (group === "chicken" || group === "seafood") {
    for (const term of OTHER_POULTRY) if (hasPhrase(blob, term)) hits.add(term);
  }

  if (group === "chicken") {
    if (!names.some((name) => hasPhrase(name, "chicken") && !/broth|stock/.test(name))) hits.add("missing-chicken");
    if (mentionsSeafood) hits.add("seafood-in-chicken-recipe");
    for (const ing of recipe.ingredients) {
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`beef-in-chicken-recipe:${ing.name}`);
      for (const term of WHOLE_CUTS) {
        if (!CHICKEN_CUTS.has(term) && hasPhrase(normalize(ing.name), term)) hits.add(term);
      }
    }
  }

  if (group === "seafood") {
    if (!hasIngredient(SEAFOOD_TERMS)) hits.add("missing-seafood");
    if (mentionsChicken) hits.add("chicken-in-seafood-recipe");
    for (const ing of recipe.ingredients) {
      if (ingredientLooksLikeMeat(ing.name)) hits.add(`meat-in-seafood-recipe:${ing.name}`);
      for (const term of WHOLE_CUTS) {
        if (term !== "steak" && term !== "loin" && hasPhrase(normalize(ing.name), term)) hits.add(term);
      }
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
