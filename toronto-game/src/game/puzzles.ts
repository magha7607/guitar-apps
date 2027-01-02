import type { PhotoSpotId, ShopItem, ShopKind } from "./types";

export const START_MONEY = 80;
export const START_FOLLOWERS = 18;
export const OUTFIT_BUDGET = 72;
export const FINALE_FOLLOWERS = 100;

export const SHOP_ITEMS: ShopItem[] = [
  { id: "cloud-tee", name: "Cloud Tee", kind: "top", price: 18, discount: 0, starlight: false },
  { id: "star-tee", name: "Starlight Tee", kind: "top", price: 32, discount: 0.25, starlight: true },
  { id: "moon-jacket", name: "Moon Jacket", kind: "top", price: 48, discount: 0, starlight: true },
  { id: "city-jeans", name: "City Jeans", kind: "bottom", price: 28, discount: 0, starlight: false },
  { id: "spark-skirt", name: "Spark Skirt", kind: "bottom", price: 36, discount: 0.1, starlight: true },
  { id: "weekend-shorts", name: "Weekend Shorts", kind: "bottom", price: 16, discount: 0, starlight: false },
  { id: "street-sneakers", name: "Street Sneakers", kind: "shoes", price: 34, discount: 0, starlight: false },
  { id: "star-boots", name: "Star Boots", kind: "shoes", price: 50, discount: 0.2, starlight: true },
  { id: "ribbon-flats", name: "Ribbon Flats", kind: "shoes", price: 22, discount: 0, starlight: false },
  { id: "star-clip", name: "Star Clip", kind: "extra", price: 8, discount: 0, starlight: true },
];

export const VIRAL_ORDER: PhotoSpotId[] = ["needle", "square", "pier"];

export const DELIVERIES = [
  { id: "ridge", bag: "Pink bag", place: "Ridge Hill cafe", show: "4:00" },
  { id: "whitby", bag: "Gold bag", place: "Whitby pier", show: "4:30" },
  { id: "arena", bag: "Teal bag", place: "Lakeside Arena", show: "5:00" },
] as const;

export const BACKSTAGE_CLUES = {
  members: 4,
  lights: 2,
  encore: 3,
} as const;

export const BACKSTAGE_ANSWER =
  BACKSTAGE_CLUES.members * BACKSTAGE_CLUES.lights + BACKSTAGE_CLUES.encore;

export const PATTERN_ROUNDS = [
  [0, 2, 1],
  [1, 1, 3, 0],
  [2, 0, 3, 1, 2],
];

export function salePrice(item: ShopItem): number {
  const raw = item.price * (1 - item.discount);
  return Math.round(raw * 100) / 100;
}

export function cartTotal(ids: string[]): number {
  const total = ids.reduce((sum, id) => {
    const item = SHOP_ITEMS.find((entry) => entry.id === id);
    return item ? sum + salePrice(item) : sum;
  }, 0);
  return Math.round(total * 100) / 100;
}

export type OutfitCheck =
  | { ok: true; total: number }
  | { ok: false; reason: string; total: number };

function countKind(ids: string[], kind: ShopKind): number {
  return ids.filter((id) => SHOP_ITEMS.find((item) => item.id === id)?.kind === kind).length;
}

export function checkOutfit(ids: string[], money: number, budget = OUTFIT_BUDGET): OutfitCheck {
  const total = cartTotal(ids);
  if (countKind(ids, "top") !== 1) {
    return { ok: false, reason: "Pick exactly one top.", total };
  }
  if (countKind(ids, "bottom") !== 1) {
    return { ok: false, reason: "Pick exactly one pair of bottoms.", total };
  }
  if (countKind(ids, "shoes") !== 1) {
    return { ok: false, reason: "Pick exactly one pair of shoes.", total };
  }
  if (countKind(ids, "extra") > 1) {
    return { ok: false, reason: "One extra accessory is enough.", total };
  }
  const unique = new Set(ids);
  if (unique.size !== ids.length) {
    return { ok: false, reason: "Each piece can only go in the bag once.", total };
  }
  const hasSparkle = ids.some((id) => SHOP_ITEMS.find((item) => item.id === id)?.starlight);
  if (!hasSparkle) {
    return { ok: false, reason: "The dress code needs at least one Starlight piece.", total };
  }
  if (total > budget) {
    const over = Math.round((total - budget) * 100) / 100;
    return { ok: false, reason: `That's $${over.toFixed(2)} over the $${budget} budget.`, total };
  }
  if (total > money) {
    return { ok: false, reason: "You do not have enough money for that bag.", total };
  }
  return { ok: true, total };
}

export function nextViralShot(filmed: PhotoSpotId[]): PhotoSpotId | null {
  return VIRAL_ORDER[filmed.length] ?? null;
}

export function tryFilmShot(
  filmed: PhotoSpotId[],
  spot: PhotoSpotId,
  facingLandmark: boolean,
): { ok: true; filmed: PhotoSpotId[] } | { ok: false; reason: string } {
  const expected = nextViralShot(filmed);
  if (!expected) {
    return { ok: false, reason: "The viral video is already finished." };
  }
  if (spot !== expected) {
    return { ok: false, reason: "That shot is out of order. Follow the clue card." };
  }
  if (!facingLandmark) {
    return { ok: false, reason: "Turn toward the landmark before you film." };
  }
  return { ok: true, filmed: [...filmed, spot] };
}

export function nextDelivery(delivered: string[]): (typeof DELIVERIES)[number] | null {
  return DELIVERIES[delivered.length] ?? null;
}

export function tryDeliver(
  delivered: string[],
  stopId: string,
): { ok: true; delivered: string[] } | { ok: false; reason: string } {
  const expected = nextDelivery(delivered);
  if (!expected) {
    return { ok: false, reason: "Every bag is already delivered." };
  }
  if (stopId !== expected.id) {
    return {
      ok: false,
      reason: `This stop is too early. Next show is ${expected.place} at ${expected.show}.`,
    };
  }
  return { ok: true, delivered: [...delivered, stopId] };
}

export function checkBackstage(answer: number, cluesFound: number): { ok: true } | { ok: false; reason: string } {
  if (cluesFound < 3) {
    return { ok: false, reason: "Find all three clue posters around the city first." };
  }
  if (answer !== BACKSTAGE_ANSWER) {
    return { ok: false, reason: "That beat count does not match the encore formula." };
  }
  return { ok: true };
}

export function checkPattern(round: number, input: number[]): boolean {
  const target = PATTERN_ROUNDS[round];
  if (!target || input.length !== target.length) return false;
  return target.every((value, index) => value === input[index]);
}

export function missionTitle(id: string): string {
  switch (id) {
    case "outfit":
      return "Concert budget";
    case "viral":
      return "Viral video";
    case "route":
      return "Showtime route";
    case "backstage":
      return "Backstage beats";
    case "pattern":
      return "Lantern Grove";
    case "finale":
      return "Starlight Social";
    default:
      return "Explore the city";
  }
}

export function missionHint(id: string): string {
  switch (id) {
    case "outfit":
      return "Talk to Lila, then shop at Sparkle Galleria. Stay within $72 and include sparkle.";
    case "viral":
      return "Film Sky Needle, then Spark Square, then the west pier. Face each landmark.";
    case "route":
      return "Deliver bags in showtime order: Ridge Hill 4:00, Whitby 4:30, Arena 5:00.";
    case "backstage":
      return "Find 3 clue posters, then solve members × lights + encore at Lakeside Arena.";
    case "pattern":
      return "Ride north to Lantern Grove in Ridge Hill and repeat the light pattern.";
    case "finale":
      return "Wear your outfit and enter Lakeside Arena with 100 followers.";
    default:
      return "Walk, ride, or take the Lake Line.";
  }
}
