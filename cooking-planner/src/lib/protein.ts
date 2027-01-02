import { DEFAULT_PROTEINS, PROTEIN_GROUPS, RECIPE_PROTEINS, type Protein, type ProteinGroup, type Recipe } from "./types";

const GROUP_IDS = new Set(PROTEIN_GROUPS.map((group) => group.id));

export function proteinGroup(protein: Protein): ProteinGroup {
  if (protein === "tofu") return "tofu";
  if (protein === "mince" || protein === "burger") return "beef";
  if (protein === "chicken") return "chicken";
  if (protein === "seafood") return "seafood";
  return "vegetarian";
}

export function proteinGroupLabel(group: ProteinGroup): string {
  return PROTEIN_GROUPS.find((item) => item.id === group)?.label ?? group;
}

export function isProteinTag(value: string): value is Protein {
  return (RECIPE_PROTEINS as string[]).includes(value);
}

export function normalizeProteins(value: unknown): ProteinGroup[] {
  if (!Array.isArray(value)) return [...DEFAULT_PROTEINS];
  const next = value.filter((item): item is ProteinGroup => typeof item === "string" && GROUP_IDS.has(item as ProteinGroup));
  return next.length > 0 ? [...new Set(next)] : [...DEFAULT_PROTEINS];
}

export function recipeMatchesProteins(recipe: Recipe, groups: ProteinGroup[]): boolean {
  return groups.includes(proteinGroup(recipe.protein));
}

export function toggleProtein(list: ProteinGroup[], value: ProteinGroup): ProteinGroup[] {
  if (list.includes(value)) {
    const next = list.filter((item) => item !== value);
    return next.length > 0 ? next : list;
  }
  return [...list, value];
}
