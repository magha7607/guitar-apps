export type Vec2 = { x: number; z: number };

export const MISSIONS = ["outfit", "viral", "route", "tv", "backstage", "pattern", "rising", "finale"] as const;
export type MissionId = (typeof MISSIONS)[number];
export type Stage = MissionId | "done";

export const DIFFICULTIES = ["relaxed", "classic", "expert"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const STATION_IDS = ["downtown", "ridge", "whitby"] as const;
export type StationId = (typeof STATION_IDS)[number];
export type Region = StationId;

export const SPOT_IDS = ["needle", "square", "pier", "sign", "wheel", "mural"] as const;
export type SpotId = (typeof SPOT_IDS)[number];

export const STOP_IDS = ["ridge", "whitby", "arena", "studio"] as const;
export type StopId = (typeof STOP_IDS)[number];

export const CLUE_IDS = ["square", "mall", "needle"] as const;
export type ClueId = (typeof CLUE_IDS)[number];

export const EMOTES = ["wave", "dance", "spin", "cheer"] as const;
export type Emote = (typeof EMOTES)[number];

export const FILTERS = ["clear", "golden", "mint", "mono"] as const;
export type Filter = (typeof FILTERS)[number];

export const HAIR_STYLES = ["long", "bob", "buns", "ponytail", "curly", "short", "scarf"] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export type Look = { skin: string; hair: string; top: string; bottom: string; style: HairStyle };

export type Slot = "top" | "bottom" | "shoes" | "extra";
export type Worn = Record<Slot, string | null>;

export type Ride = "none" | "scooter" | "car";

export type Gig =
  | { kind: "trend"; spot: SpotId; emote: Emote; filter: Filter }
  | { kind: "express"; stop: StopId; left: number; limit: number }
  | { kind: "race"; race: string; next: number; left: number; limit: number };

export type Photo = { id: number; spot: SpotId; emote: Emote | null; filter: Filter; likes: number; caption: number };

export type Stats = {
  gigs: number;
  trends: number;
  expresses: number;
  quizzes: number;
  flashes: number;
  photos: number;
  hints: number;
  mistakes: number;
  perfect: number;
  lanternBest: number;
  remixes: number;
  concertBest: number;
  jumps: number;
  trains: number;
  spent: number;
  earned: number;
};

export type SaveData = {
  version: 3;
  seed: number;
  difficulty: Difficulty;
  money: number;
  followers: number;
  stage: Stage;
  completed: MissionId[];
  /** Has the player picked up the briefing for the current mission? */
  briefed: boolean;
  look: Look;
  x: number;
  z: number;
  yaw: number;
  ride: Ride;
  scooter: Vec2;
  car: Vec2;
  owned: string[];
  worn: Worn;
  upgrades: string[];
  paint: string;
  filmed: SpotId[];
  delivered: StopId[];
  tvStep: number;
  clues: ClueId[];
  goal: number;
  sparks: string[];
  gig: Gig | null;
  gigCount: number;
  hinted: string[];
  missionMistakes: number;
  photos: Photo[];
  badges: string[];
  races: Record<string, number>;
  remix: number;
  stats: Stats;
  playTime: number;
  savedAt: number;
};

export type Result<T = object> = ({ ok: true } & T) | { ok: false; reason: string };
