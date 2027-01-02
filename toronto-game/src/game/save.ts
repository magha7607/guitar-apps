import { recoverMission } from "./progress";
import { START_FOLLOWERS, START_MONEY } from "./puzzles";
import { LOC } from "./locations";
import { SAVE_KEY, type Look, type SaveData } from "./types";

export const DEFAULT_LOOK: Look = {
  skin: "#f1c7a5",
  hair: "#3b2416",
  top: "#ff6fae",
  bottom: "#3d5a80",
};

export function defaultSave(): SaveData {
  return {
    version: 2,
    money: START_MONEY,
    followers: START_FOLLOWERS,
    mission: "outfit",
    completed: [],
    look: { ...DEFAULT_LOOK },
    x: LOC.spawn.x,
    z: LOC.spawn.z,
    yaw: -0.35,
    wearingOutfit: false,
    cart: [],
    filmed: [],
    clues: [],
    delivered: [],
    carrying: null,
    sparks: [],
    riding: "none",
    patternCleared: false,
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Omit<SaveData, "version"> & { version: number };
    if (parsed.version !== 1 && parsed.version !== 2) return null;
    const data: SaveData = { ...defaultSave(), ...parsed, version: 2, look: { ...DEFAULT_LOOK, ...parsed.look } };
    if (parsed.version === 1) {
      // Version 1 stored positions in the old, mirrored layout.
      if (typeof parsed.x === "number") data.x = -parsed.x;
      if (typeof parsed.yaw === "number") data.yaw = -parsed.yaw;
    }
    return recoverMission(data);
  } catch {
    return null;
  }
}

export function writeSave(data: SaveData): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}

export function hasSave(): boolean {
  return loadSave() !== null;
}
