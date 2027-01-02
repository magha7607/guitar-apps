import { itemById, PAINTS, UPGRADES } from "./catalog";
import { LOC, nearestFree, RACES, SPARKS, SPAWN_YAW, STATIONS } from "./map";
import { puzzlesFor } from "./puzzles";
import { randomSeed } from "./rng";
import {
  CLUE_IDS, DIFFICULTIES, EMOTES, FILTERS, HAIR_STYLES, MISSIONS, SPOT_IDS, STOP_IDS,
  type Difficulty, type Gig, type Look, type MissionId, type Photo, type SaveData, type Slot, type Stage, type Stats, type Vec2,
} from "./types";

export const LEGACY_KEY = "toronto-dreams-v1";
export const MIGRATED_KEY = "toronto-dreams-migrated";
export const SLOTS = 3;
export const slotKey = (i: number) => `toronto-dreams-save-${i + 1}`;
export const START_MONEY = 100;
export const START_FOLLOWERS = 20;
export const DEFAULT_LOOK: Look = { skin: "#d9a273", hair: "#3b2416", top: "#ff6fae", bottom: "#3d5a80", style: "long" };
export const RISING_GAP: Record<Difficulty, number> = { relaxed: 60, classic: 100, expert: 140 };

const zeroStats = (): Stats => ({ gigs: 0, trends: 0, expresses: 0, quizzes: 0, flashes: 0, photos: 0, hints: 0, mistakes: 0, perfect: 0, lanternBest: 0, remixes: 0, concertBest: 0, jumps: 0, trains: 0, spent: 0, earned: 0 });

export function newGame(look: Look = DEFAULT_LOOK, difficulty: Difficulty = "classic", seed = randomSeed()): SaveData {
  return {
    version: 3, seed, difficulty, money: START_MONEY, followers: START_FOLLOWERS, stage: "outfit", completed: [], briefed: false,
    look: { ...look }, x: LOC.spawn.x, z: LOC.spawn.z, yaw: SPAWN_YAW, ride: "none", scooter: { ...LOC.scooter }, car: { ...LOC.car },
    owned: [], worn: { top: null, bottom: null, shoes: null, extra: null }, upgrades: [], paint: "mint",
    filmed: [], delivered: [], tvStep: 0, clues: [], goal: 0, sparks: [], gig: null, gigCount: 0, hinted: [], missionMistakes: 0,
    photos: [], badges: [], races: {}, remix: 0, stats: zeroStats(), playTime: 0, savedAt: 0,
  };
}

/* ---------- validation ---------- */
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown, d: number, min = 0, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const isIn = <T extends string>(v: unknown, list: readonly T[]): v is T => list.includes(v as T);
const strs = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : []);
const subset = <T extends string>(v: unknown, list: readonly T[]): T[] => strs(v).filter((x): x is T => isIn(x, list));
const color = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const vec = (v: unknown, d: Vec2): Vec2 => nearestFree({ x: num(obj(v).x, d.x, -1e4), z: num(obj(v).z, d.z, -1e4) });
const safeId = (v: string) => /^[a-z0-9:-]{1,40}$/.test(v);

function readLook(v: unknown): Look {
  const o = obj(v);
  return { skin: color(o.skin, DEFAULT_LOOK.skin), hair: color(o.hair, DEFAULT_LOOK.hair), top: color(o.top, DEFAULT_LOOK.top), bottom: color(o.bottom, DEFAULT_LOOK.bottom), style: oneOf(o.style, HAIR_STYLES, "long") };
}
function readGig(v: unknown): Gig | null {
  const o = obj(v);
  const limit = num(o.limit, 60, 1, 600);
  const left = num(o.left, limit, 0, limit);
  if (o.kind === "trend" && isIn(o.spot, SPOT_IDS) && isIn(o.emote, EMOTES) && isIn(o.filter, FILTERS)) return { kind: "trend", spot: o.spot, emote: o.emote, filter: o.filter };
  if (o.kind === "express" && isIn(o.stop, STOP_IDS)) return { kind: "express", stop: o.stop, left, limit };
  if (o.kind === "race") {
    const race = RACES.find((r) => r.id === o.race);
    if (race) return { kind: "race", race: race.id, next: Math.floor(num(o.next, 0, 0, race.gates.length - 1)), left, limit };
  }
  return null;
}
function readPhotos(v: unknown): Photo[] {
  if (!Array.isArray(v)) return [];
  return v.map(obj).filter((o) => isIn(o.spot, SPOT_IDS)).slice(0, 12).map((o, i) => ({
    id: num(o.id, i), spot: o.spot as Photo["spot"], emote: isIn(o.emote, EMOTES) ? o.emote : null,
    filter: oneOf(o.filter, FILTERS, "clear"), likes: Math.floor(num(o.likes, 0)), caption: Math.floor(num(o.caption, 0, 0, 99)),
  }));
}
const prefix = <T>(given: T[], order: T[], finished: boolean) => {
  const out: T[] = [];
  for (let i = 0; i < given.length && given[i] === order[i] && i < order.length - (finished ? 0 : 1); i += 1) out.push(given[i]);
  return out;
};

export function sanitize(raw: unknown): SaveData | null {
  const o = obj(raw);
  if (o.version !== 3) return null;
  const d = newGame(readLook(o.look), oneOf(o.difficulty, DIFFICULTIES, "classic"), Math.floor(num(o.seed, 1, 0, 2 ** 32)));
  const p = puzzlesFor(d.seed, d.difficulty);
  const stage: Stage = oneOf<Stage>(o.stage, [...MISSIONS, "done"], "outfit");
  const idx = stage === "done" ? MISSIONS.length : MISSIONS.indexOf(stage);
  const pos = vec(o, LOC.spawn);
  const owned = strs(o.owned).filter((id) => itemById(id));
  const worn = { ...d.worn };
  for (const slot of Object.keys(worn) as Slot[]) {
    const id = obj(o.worn)[slot];
    if (typeof id === "string" && owned.includes(id) && itemById(id)?.slot === slot) worn[slot] = id;
  }
  const stats = zeroStats();
  for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] = num(obj(o.stats)[k], 0);
  const races: Record<string, number> = {};
  for (const r of RACES) if (typeof obj(o.races)[r.id] === "number") races[r.id] = num(obj(o.races)[r.id], 0);
  const followers = Math.floor(num(o.followers, START_FOLLOWERS));
  return {
    ...d, stage, completed: MISSIONS.slice(0, idx), briefed: o.briefed === true,
    money: Math.max(Math.floor(num(o.money, START_MONEY)), stage === "outfit" ? p.outfit.budget : 0), followers,
    x: pos.x, z: pos.z, yaw: num(o.yaw, SPAWN_YAW, -1e6), ride: oneOf(o.ride, ["none", "scooter", "car"] as const, "none"),
    scooter: vec(o.scooter, LOC.scooter), car: vec(o.car, LOC.car), owned, worn,
    upgrades: strs(o.upgrades).filter((id) => UPGRADES.some((u) => u.id === id) || PAINTS.some((c) => `paint-${c.id}` === id)),
    paint: oneOf(o.paint, PAINTS.map((c) => c.id), "mint"),
    filmed: prefix(subset(o.filmed, SPOT_IDS), p.viral.order, idx > 1), delivered: prefix(subset(o.delivered, STOP_IDS), p.route.order, idx > 2),
    tvStep: Math.floor(num(o.tvStep, 0, 0, 1)), clues: subset(o.clues, CLUE_IDS),
    goal: stage === "rising" ? Math.floor(num(o.goal, 0)) || followers + RISING_GAP[d.difficulty] : Math.floor(num(o.goal, 0)),
    sparks: strs(o.sparks).filter((id) => SPARKS.some((s) => s.id === id)), gig: readGig(o.gig), gigCount: Math.floor(num(o.gigCount, 0)),
    hinted: strs(o.hinted).filter(safeId), missionMistakes: Math.floor(num(o.missionMistakes, 0)), photos: readPhotos(o.photos),
    badges: strs(o.badges).filter(safeId), races, remix: Math.floor(num(o.remix, 0)), stats,
    playTime: num(o.playTime, 0), savedAt: num(o.savedAt, 0, 0, 1e14),
  };
}

/** Convert a save from the first release (schema 1 or 2). */
export function migrateLegacy(raw: unknown, seed = randomSeed()): SaveData | null {
  const o = obj(raw);
  if (o.version !== 1 && o.version !== 2) return null;
  const d = newGame(readLook(o.look), "classic", seed);
  const old: MissionId[] = ["outfit", "viral", "route", "backstage", "pattern", "finale"];
  const done = new Set(strs(o.completed));
  // Furthest point reached, which also repairs saves stuck by the old outfit bug.
  let reached = Math.max(0, old.indexOf(o.mission as MissionId));
  old.forEach((m, i) => { if (done.has(m)) reached = Math.max(reached, i + 1); });
  if (o.wearingOutfit === true) reached = Math.max(reached, 1);
  const legacyStage = reached >= old.length ? "done" : old[reached];
  // Nobody loses progress. Players already past the route can try the TV puzzles as post-game remixes.
  const stage: Stage = legacyStage === "finale" ? "rising" : legacyStage;
  const idx = stage === "done" ? MISSIONS.length : MISSIONS.indexOf(stage);
  d.stage = stage;
  d.completed = MISSIONS.slice(0, idx);
  d.money = Math.round(num(o.money, 80));
  if (stage === "outfit") d.money = Math.max(d.money, START_MONEY);
  d.followers = Math.round(num(o.followers, START_FOLLOWERS));
  if (stage === "rising") d.goal = d.followers + RISING_GAP[d.difficulty];
  d.owned = strs(o.cart).filter((id) => itemById(id)?.tier === "starter");
  if (idx > 0 && !d.owned.length) d.owned = [...puzzlesFor(seed, d.difficulty).outfit.example];
  if (stage === "done") d.owned.push("encore-crown");
  for (const id of d.owned) d.worn[itemById(id)!.slot] = id;
  d.sparks = strs(o.sparks).filter((id) => SPARKS.some((s) => s.id === id));
  // The map changed, so arrive at the station for the same part of the region.
  const x = num(o.x, 0, -1e4) * (o.version === 2 ? -1 : 1);
  const z = num(o.z, 0, -1e4);
  const st = x > 110 ? STATIONS[2] : z > 130 ? STATIONS[1] : null;
  if (st) Object.assign(d, { x: st.x, z: st.z, yaw: st.yaw });
  return d;
}

/* ---------- storage ---------- */
export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const memory = new Map<string, string>();
const memStore: Store = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: (k) => void memory.delete(k) };
let persistent = true;

export function getStore(): Store {
  try {
    const s = globalThis.localStorage;
    s.setItem("toronto-dreams-probe", "1");
    s.removeItem("toronto-dreams-probe");
    persistent = true;
    return s;
  } catch {
    persistent = false;
    return memStore;
  }
}
export const canPersist = () => persistent;

function parse(store: Store, key: string): unknown {
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadSlot(i: number, store = getStore()): SaveData | null {
  return sanitize(parse(store, slotKey(i)));
}
export function writeSlot(i: number, data: SaveData, store = getStore()): boolean {
  try {
    data.savedAt = Date.now();
    store.setItem(slotKey(i), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export function clearSlot(i: number, store = getStore()) {
  try { store.removeItem(slotKey(i)); } catch { /* storage unavailable */ }
}

/** Import a first-release save into a free slot once. The original is left untouched. */
export function importLegacy(store = getStore()): number | null {
  try {
    if (store.getItem(MIGRATED_KEY)) return null;
    const data = migrateLegacy(parse(store, LEGACY_KEY));
    if (!data) return null;
    for (let i = 0; i < SLOTS; i += 1) {
      if (!loadSlot(i, store)) {
        writeSlot(i, data, store);
        store.setItem(MIGRATED_KEY, "1");
        return i;
      }
    }
  } catch { /* ignore */ }
  return null;
}
