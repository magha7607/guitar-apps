import { LOC } from "./locations";
import { VIRAL_ORDER } from "./puzzles";
import { MISSION_ORDER, type MissionId, type SaveData, type Vec2 } from "./types";

/** The outfit can be bought once, during the concert budget mission. */
export function canBuyOutfit(data: SaveData): boolean {
  return data.mission === "outfit" && !data.completed.includes("outfit") && !data.wearingOutfit;
}

/**
 * Moves a save off a mission it has already finished. Older builds sent
 * players back to the viral mission when they bought a second outfit.
 */
export function recoverMission(data: SaveData): SaveData {
  const completed = [...data.completed];
  if (data.mission === "viral" && data.filmed.length >= VIRAL_ORDER.length && !completed.includes("viral")) {
    completed.push("viral");
  }
  if (data.mission === "finale" || !completed.includes(data.mission)) return data;
  const mission: MissionId = MISSION_ORDER.find((id) => !completed.includes(id)) ?? "finale";
  return { ...data, completed, mission };
}

const near = (a: Vec2, b: Vec2, radius: number) => Math.hypot(a.x - b.x, a.z - b.z) < radius;

/** One shared area for the arena door and the arena delivery stop. */
export function atArena(pos: Vec2): boolean {
  return near(pos, LOC.arenaDoor, 3.4) || near(pos, LOC.arenaDrop, 3.2);
}

/** Delivery stop in range. Outside the route mission the arena is left to its door. */
export function deliveryStopAt(pos: Vec2, mission: MissionId): string | null {
  if (near(pos, LOC.ridgeDrop, 3.2)) return "ridge";
  if (near(pos, LOC.whitbyDrop, 3.2)) return "whitby";
  if (mission === "route" && atArena(pos)) return "arena";
  return null;
}
