import type { Aisle, Ingredient } from "../lib/types";

export interface Side {
  id: string;
  label: string;
  /** Words used to skip a side that clashes with a dislike. The first is the main vegetable. */
  words: string[];
  /** Amounts per serving. */
  ingredients: Ingredient[];
}

const per = (name: string, qty: number, unit: string, aisle: Aisle, extra: Partial<Ingredient> = {}): Ingredient => ({ name, qty, unit, aisle, ...extra });

const cucumber = per("cucumber", 0.25, "whole", "produce");
const tomato = per("tomato", 0.5, "medium", "produce");
const lemon = per("lemon", 0.25, "whole", "produce");
const greens = per("mixed greens", 1.5, "cup", "produce", { search: "spring mix" });
const oil = per("olive oil", 1, "tsp", "pantry", { staple: true });

/** Ids are saved with plans, so keep them stable. */
export const SIDES: Side[] = [
  { id: "kachumber", label: "sliced cucumber and tomato with lemon", words: ["cucumber", "tomato", "lemon"], ingredients: [cucumber, tomato, lemon] },
  { id: "carrots", label: "a handful of baby carrots", words: ["carrot"], ingredients: [per("baby carrots", 100, "g", "produce")] },
  { id: "greens-oil", label: "bagged greens with olive oil and lemon", words: ["greens", "lettuce", "lemon"], ingredients: [greens, oil, lemon] },
  { id: "greens", label: "bagged greens with a squeeze of lemon", words: ["greens", "lettuce", "lemon"], ingredients: [greens, lemon] },
  { id: "broccoli", label: "steamed frozen broccoli", words: ["broccoli"], ingredients: [per("frozen broccoli", 1, "cup", "frozen")] },
  { id: "slaw", label: "bagged coleslaw mix with lime", words: ["coleslaw", "cabbage", "lime"], ingredients: [per("cabbage", 1, "cup", "produce", { search: "coleslaw mix" }), per("lime", 0.25, "whole", "produce")] },
  { id: "pepper", label: "sliced bell pepper", words: ["pepper"], ingredients: [per("bell pepper", 0.75, "whole", "produce")] },
  { id: "chopped", label: "chopped cucumber and tomato", words: ["cucumber", "tomato"], ingredients: [cucumber, tomato] },
  { id: "smashed", label: "smashed cucumber with rice vinegar", words: ["cucumber"], ingredients: [per("cucumber", 0.5, "whole", "produce"), per("rice vinegar", 1, "tsp", "pantry")] },
  { id: "peas", label: "steamed frozen peas", words: ["pea"], ingredients: [per("frozen peas", 0.75, "cup", "frozen")] },
  { id: "cherry", label: "a handful of cherry tomatoes", words: ["tomato"], ingredients: [per("cherry tomatoes", 100, "g", "produce")] },
];

export function sideById(id: unknown): Side | undefined {
  return SIDES.find((s) => s.id === id);
}
