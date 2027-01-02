import type { Ingredient, Recipe } from "../lib/types";

/**
 * Approximate calories and protein for one unit of each ingredient, drawn from
 * typical Canadian Nutrient File / USDA values. Keys are `name|unit`.
 * Spices, aromatics, and other trace ingredients are listed with small values.
 */
type Facts = readonly [kcal: number, proteinG: number];

const TRACE: Facts = [5, 0.2];
const NONE: Facts = [0, 0];

export const NUTRITION: Record<string, Facts> = {
  // Pulses
  "red lentils (masoor daal)|cup": [680, 47],
  "brown lentils|cup": [680, 47],
  "white urad daal (dhuli mash)|cup": [700, 52],
  "split yellow moong daal|cup": [700, 48],
  "split green peas|cup": [670, 48],
  "chickpeas|can (540 ml)": [450, 24],
  "kidney beans|can (540 ml)": [400, 26],
  "cannellini beans|can (540 ml)": [400, 27],
  "black beans|can (540 ml)": [400, 26],
  "fava beans|can (540 ml)": [340, 22],
  "canned lentils|can (540 ml)": [380, 28],
  "frozen shelled edamame|cup": [190, 18],
  // Grains and bread
  "basmati rice|cup": [670, 13],
  "jasmine rice|cup": [670, 13],
  "white rice|cup": [670, 13],
  "microwave brown rice|pouch (250 g)": [400, 9],
  "microwave jasmine rice|pouch (250 g)": [400, 8],
  "cracked wheat (dalia)|cup": [560, 20],
  "couscous|cup": [650, 22],
  "pasta|g": [3.7, 0.13],
  "small pasta|cup": [370, 13],
  "breadcrumbs|cup": [420, 14],
  "flour|tbsp": [28, 0.8],
  "cornstarch|tbsp": [30, 0],
  "cornstarch|tsp": [10, 0],
  "burger buns|whole": [150, 6],
  "whole wheat bread|slice": [90, 4],
  "crusty bread|slice": [110, 4],
  "corn tortillas|whole": [55, 1.4],
  "pita|whole": [170, 6],
  "whole wheat roti|whole": [110, 3.5],
  // Meat, fish, soy, dairy, eggs
  "lean ground beef|g": [2.15, 0.19],
  "boneless chicken thighs|g": [1.45, 0.19],
  "chicken breast|g": [1.2, 0.225],
  "ground chicken|g": [1.45, 0.175],
  "salmon fillets|whole": [300, 31],
  "cod fillets|whole": [125, 27],
  "cod or haddock fillets|g": [0.85, 0.18],
  "raw shrimp|g": [0.85, 0.2],
  "canned tuna|can (170 g)": [140, 30],
  "extra-firm tofu|g": [1.2, 0.13],
  "firm tofu|g": [1.0, 0.11],
  "eggs|large": [72, 6.3],
  "paneer|g": [3.0, 0.19],
  "plain yogurt|cup": [150, 10],
  "plain Greek yogurt|cup": [170, 23],
  "milk|cup": [120, 8],
  "parmesan|cup": [400, 36],
  "cheddar|cup": [450, 27],
  "feta|g": [2.65, 0.14],
  "butter|tbsp": [100, 0.1],
  // Fats
  "canola oil|tbsp": [120, 0],
  "canola oil|tsp": [40, 0],
  "olive oil|tbsp": [120, 0],
  "olive oil|tsp": [40, 0],
  "ghee or canola oil|tbsp": [120, 0],
  // Produce
  "yellow onion|medium": [44, 1.2],
  "red onion|whole": [44, 1.2],
  "tomato|medium": [22, 1.1],
  "cherry tomatoes|g": [0.18, 0.009],
  "garlic|clove": [4, 0.2],
  "fresh ginger|tbsp": [5, 0.1],
  "fresh ginger|tsp": [2, 0],
  "green chili|whole": [2, 0.1],
  "lemon|whole": [10, 0.2],
  "lime|whole": [8, 0.1],
  "fresh cilantro|cup": [4, 0.3],
  "fresh cilantro|tbsp": NONE,
  "fresh mint|cup": [10, 0.8],
  "fresh parsley|cup": [20, 1.8],
  "fresh dill|tbsp": NONE,
  "potato|medium": [160, 4.3],
  "baby potatoes|g": [0.77, 0.02],
  "cauliflower|small head": [110, 8.5],
  "baby spinach|g": [0.23, 0.029],
  "carrot|medium": [25, 0.6],
  "celery|stalk": [6, 0.3],
  "eggplant|large": [135, 5.4],
  "cucumber|whole": [45, 2],
  "lettuce|leaf": [2, 0.1],
  "lettuce|cup": [8, 0.6],
  "mixed greens|cup": [7, 0.6],
  "okra (bhindi)|g": [0.33, 0.019],
  "green beans|g": [0.31, 0.018],
  "cremini mushrooms|g": [0.22, 0.025],
  "shiitake or cremini mushrooms|g": [0.28, 0.024],
  "shredded cabbage|cup": [20, 1],
  "green cabbage|head": [225, 11.5],
  "avocado|whole": [240, 3],
  "bell pepper|medium": [30, 1.2],
  "green onion|stalk": [5, 0.3],
  "stir-fry vegetable mix|g": [0.35, 0.018],
  "baby bok choy|head": [15, 1.7],
  "broccoli|head": [100, 8.5],
  "frozen peas|cup": [110, 7.5],
  "frozen peas and carrots|cup": [75, 4.5],
  // Pantry
  "tomato passata|cup": [80, 3.5],
  "crushed tomatoes|can (796 ml)": [250, 13],
  "tomato paste|tbsp": [13, 0.7],
  "vegetable broth|cup": [12, 0.5],
  "chicken broth|cup": [15, 2],
  "salsa|cup": [80, 3.5],
  "fried onion|cup": [360, 4],
  "low-sodium soy sauce|tbsp": [9, 1.3],
  "low-sodium soy sauce|tsp": [3, 0.4],
  "doubanjiang or chili garlic sauce|tbsp": [20, 1],
  "white miso|tbsp": [35, 2],
  "mustard|tbsp": [10, 0.6],
  "mustard|tsp": [3, 0.2],
  "capers|tbsp": [2, 0.2],
  "rice vinegar|tsp": [1, 0],
  "red wine vinegar|tbsp": [3, 0],
  // Spices
  "salt|tsp": NONE,
  "bay leaf|whole": NONE,
  "dried red chili|whole": [3, 0.1],
  "biryani masala|tbsp": [20, 0.8],
  "ground cumin|tsp": TRACE,
  "cumin seeds|tsp": TRACE,
  "ground turmeric|tsp": TRACE,
  "ground coriander|tsp": TRACE,
  "garam masala|tsp": TRACE,
  "Kashmiri chili powder|tsp": TRACE,
  "chili powder|tsp": TRACE,
  "chili flakes|tsp": TRACE,
  "smoked paprika|tsp": TRACE,
  "paprika|tsp": TRACE,
  "amchur or lemon|tsp": TRACE,
  "dried oregano|tsp": [3, 0.1],
  "dried rosemary|tsp": [3, 0.1],
  "black pepper|tsp": TRACE,
};

export function ingredientFacts(ing: Pick<Ingredient, "name" | "unit">): Facts | undefined {
  return NUTRITION[`${ing.name}|${ing.unit}`];
}

/** Estimated calories and protein per serving, rounded for display. */
export function estimateNutrition(recipe: Pick<Recipe, "ingredients" | "servings">): { kcal: number; proteinG: number } {
  let kcal = 0;
  let protein = 0;
  for (const ing of recipe.ingredients) {
    const facts = ingredientFacts(ing);
    if (!facts) continue;
    kcal += facts[0] * ing.qty;
    protein += facts[1] * ing.qty;
  }
  return {
    kcal: Math.round(kcal / recipe.servings / 10) * 10,
    proteinG: Math.round(protein / recipe.servings),
  };
}
