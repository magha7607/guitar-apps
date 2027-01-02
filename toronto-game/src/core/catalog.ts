import type { Slot } from "./types";

export type Shape =
  | "tee" | "hoodie" | "jacket" | "sequin"
  | "pants" | "skirt" | "shorts"
  | "sneakers" | "boots" | "flats"
  | "clip" | "shades" | "headphones" | "backpack" | "crown" | "beret" | "wings";

export type Item = {
  id: string;
  name: string;
  slot: Slot;
  shape: Shape;
  color: string;
  accent: string;
  price: number;
  style: number;
  starlight: boolean;
  /** starter items appear in the budget puzzle; boutique later; reward items are earned. */
  tier: "starter" | "boutique" | "reward";
};

const it = (id: string, name: string, slot: Slot, shape: Shape, color: string, accent: string, price: number, style: number, starlight: boolean, tier: Item["tier"] = "starter"): Item =>
  ({ id, name, slot, shape, color, accent, price, style, starlight, tier });

export const ITEMS: Item[] = [
  it("cloud-tee", "Cloud Tee", "top", "tee", "#f4f7ff", "#8ecae6", 20, 1, false),
  it("star-tee", "Starlight Tee", "top", "tee", "#6c4bd8", "#ffd84d", 32, 2, true),
  it("moon-jacket", "Moon Jacket", "top", "jacket", "#23306b", "#e8ecff", 48, 4, true),
  it("mint-hoodie", "Mint Hoodie", "top", "hoodie", "#5fd3b0", "#ffffff", 28, 2, false),
  it("city-jeans", "City Jeans", "bottom", "pants", "#3f6fb5", "#f0c060", 28, 2, false),
  it("spark-skirt", "Spark Skirt", "bottom", "skirt", "#ff5fa2", "#ffe066", 36, 3, true),
  it("weekend-shorts", "Weekend Shorts", "bottom", "shorts", "#e9b872", "#8a5a2b", 16, 1, false),
  it("comet-pants", "Comet Pants", "bottom", "pants", "#2b2d5c", "#7ef9ff", 40, 3, true),
  it("street-sneakers", "Street Sneakers", "shoes", "sneakers", "#ff7a59", "#ffffff", 32, 3, false),
  it("star-boots", "Star Boots", "shoes", "boots", "#8f6bff", "#ffd84d", 44, 4, true),
  it("ribbon-flats", "Ribbon Flats", "shoes", "flats", "#ff9ec4", "#d6336c", 20, 1, false),
  it("star-clip", "Star Clip", "extra", "clip", "#ffd84d", "#fff6c2", 12, 1, true),
  it("heart-shades", "Heart Shades", "extra", "shades", "#ff3d7f", "#3a1030", 16, 2, false),

  it("disco-top", "Disco Sequin Top", "top", "sequin", "#e84fd0", "#ffe066", 60, 6, true, "boutique"),
  it("aurora-jacket", "Aurora Jacket", "top", "jacket", "#1fb5a8", "#c77dff", 55, 5, true, "boutique"),
  it("sunset-hoodie", "Sunset Hoodie", "top", "hoodie", "#ff8c42", "#ffd166", 40, 4, false, "boutique"),
  it("galaxy-skirt", "Galaxy Skirt", "bottom", "skirt", "#3a2a8c", "#ff8fab", 50, 5, true, "boutique"),
  it("gold-pants", "Gold Rush Pants", "bottom", "pants", "#e6b422", "#fff3b0", 45, 5, false, "boutique"),
  it("glow-sneakers", "Glow Sneakers", "shoes", "sneakers", "#39e6c4", "#ff4fa3", 45, 5, true, "boutique"),
  it("ruby-boots", "Ruby Boots", "shoes", "boots", "#d6284f", "#ffd166", 40, 4, false, "boutique"),
  it("beat-phones", "Beat Headphones", "extra", "headphones", "#ff4f8b", "#ffffff", 35, 4, false, "boutique"),
  it("berry-beret", "Berry Beret", "extra", "beret", "#b5179e", "#ffd166", 25, 3, false, "boutique"),
  it("cat-pack", "Kitty Backpack", "extra", "backpack", "#ffb3c6", "#7a3e65", 30, 3, false, "boutique"),
  it("fairy-wings", "Firefly Wings", "extra", "wings", "#a0f0ff", "#ffb3f0", 90, 8, true, "boutique"),

  it("encore-crown", "Encore Crown", "extra", "crown", "#ffcc33", "#ff3d7f", 0, 10, true, "reward"),
  it("director-jacket", "Director's Jacket", "top", "jacket", "#d62839", "#ffffff", 0, 5, false, "reward"),
  it("legend-top", "Legend Top", "top", "sequin", "#ffcc33", "#ffffff", 0, 10, true, "reward"),
];
export const itemById = (id: string | null | undefined) => ITEMS.find((i) => i.id === id);
export const SLOT_NAMES: Record<Slot, string> = { top: "Tops", bottom: "Bottoms", shoes: "Shoes", extra: "Accessories" };

export type Upgrade = { id: string; name: string; icon: string; price: number; desc: string };
export const UPGRADES: Upgrade[] = [
  { id: "turbo", name: "Turbo Scooter", icon: "🛴", price: 30, desc: "Your scooter goes 35% faster." },
  { id: "ringlight", name: "Ring Light", icon: "💡", price: 35, desc: "Earn 50% more followers from every gig." },
  { id: "springs", name: "Spring Soles", icon: "🦘", price: 20, desc: "Jump much higher." },
  { id: "summon", name: "Ride Whistle", icon: "📣", price: 25, desc: "Call your scooter or car to you from the phone." },
  { id: "finder", name: "Spark Finder", icon: "🧭", price: 25, desc: "Shows every hidden spark on your map." },
  { id: "nitro", name: "Zoom Engine", icon: "⚡", price: 40, desc: "Your car goes 30% faster." },
  { id: "buddy", name: "Pixel the Drone", icon: "🛸", price: 50, desc: "A friendly drone that follows you and grabs nearby sparks." },
  { id: "trail", name: "Rainbow Trail", icon: "🌈", price: 30, desc: "Leave a trail of sparkles wherever you go." },
];

export const PAINTS = [
  { id: "mint", name: "Mint", color: "#3ccfc0", price: 0 },
  { id: "berry", name: "Berry", color: "#ff4f8b", price: 10 },
  { id: "sun", name: "Sunshine", color: "#ffc93c", price: 10 },
  { id: "grape", name: "Grape", color: "#8f6bff", price: 10 },
  { id: "sky", name: "Sky", color: "#3a9bff", price: 15 },
  { id: "pearl", name: "Pearl", color: "#f2f2f7", price: 20 },
];

export const SKINS = ["#fbe0cc", "#f1c7a5", "#d9a273", "#c68642", "#a0663a", "#7a4a2a", "#5a3620"];
export const HAIRS = ["#1f1a1a", "#3b2416", "#7a4a24", "#c9a227", "#f2e6d8", "#c2456b", "#7c5cff", "#2bb3a3"];
export const TOPS = ["#ff6fae", "#3ccfc0", "#7c6cff", "#ffc93c", "#ffffff", "#ff7a59", "#4caf6a"];
export const BOTTOMS = ["#3d5a80", "#2c3446", "#7a2d5a", "#3f8f4a", "#e0b860", "#e8e8f0"];
