export type MissionId =
  | "outfit"
  | "viral"
  | "route"
  | "backstage"
  | "pattern"
  | "finale";

export type StationId = "downtown" | "ridge" | "whitby";

export type PhotoSpotId = "needle" | "square" | "pier";

export type ShopKind = "top" | "bottom" | "shoes" | "extra";

export type Look = {
  skin: string;
  hair: string;
  top: string;
  bottom: string;
};

export type ShopItem = {
  id: string;
  name: string;
  kind: ShopKind;
  price: number;
  discount: number;
  starlight: boolean;
};

export type Vec2 = { x: number; z: number };

export type SaveData = {
  version: 1;
  money: number;
  followers: number;
  mission: MissionId;
  completed: MissionId[];
  look: Look;
  x: number;
  z: number;
  yaw: number;
  wearingOutfit: boolean;
  cart: string[];
  filmed: PhotoSpotId[];
  clues: string[];
  delivered: string[];
  carrying: string | null;
  sparks: string[];
  riding: "none" | "scooter" | "car";
  patternCleared: boolean;
};

export const MISSION_ORDER: MissionId[] = [
  "outfit",
  "viral",
  "route",
  "backstage",
  "pattern",
  "finale",
];

export const SAVE_KEY = "toronto-dreams-v1";
