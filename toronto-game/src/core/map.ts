import { makeRng } from "./rng";
import type { ClueId, Region, SpotId, StationId, StopId, Vec2 } from "./types";

/** World axes: +x is east, -z is north. yaw 0 faces +z (south). */

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Collider = Rect & { h: number };
export type BuildingKind = "glass" | "brick" | "condo" | "shop" | "house" | "mall" | "arena" | "studio" | "hall" | "cafe" | "station" | "lighthouse";
export type Building = { x: number; z: number; w: number; d: number; h: number; kind: BuildingKind; color: string; seed: number };
export type Road = { x1: number; z1: number; x2: number; z2: number; w: number; highway?: boolean };

export const rect = (x: number, z: number, w: number, d: number): Rect => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
export const inRect = (r: Rect, x: number, z: number, pad = 0) => x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

export const BOUNDS: Rect = { minX: -130, maxX: 290, minZ: -260, maxZ: 100 };
export const SHORE_Z = 64;

/** Water regions. Piers cut walkable strips back out of them. */
export const WATER: Rect[] = [
  { minX: -2000, maxX: 2000, minZ: SHORE_Z, maxZ: 2000 },
  { minX: 130, maxX: 2000, minZ: -40, maxZ: 2000 },
  { minX: 268, maxX: 2000, minZ: -2000, maxZ: 2000 },
  { minX: -84, maxX: -44, minZ: -244, maxZ: -212 }, // Willow Pond, Ridge Hill
];
export const PIERS: Rect[] = [
  { minX: -4, maxX: 4, minZ: 60, maxZ: 96 },
  { minX: 222, maxX: 230, minZ: -44, maxZ: -10 },
];

export const ROADS: Road[] = [
  { x1: -15, z1: -250, x2: -15, z2: 56, w: 10 },
  { x1: -15, z1: -160, x2: -15, z2: -80, w: 14, highway: true },
  { x1: -125, z1: -110, x2: 250, z2: -110, w: 16, highway: true },
  { x1: -72, z1: -110, x2: -72, z2: 56, w: 9 },
  { x1: 58, z1: -110, x2: 58, z2: 56, w: 9 },
  { x1: -125, z1: -66, x2: 122, z2: -66, w: 9 },
  { x1: -125, z1: 8, x2: 122, z2: 8, w: 9 },
  { x1: -60, z1: -200, x2: 70, z2: -200, w: 8 },
  { x1: 200, z1: -110, x2: 200, z2: -48, w: 8 },
  { x1: 160, z1: -70, x2: 262, z2: -70, w: 8 },
];

export const PLAZAS: (Rect & { kind: "stone" | "wood" | "park" | "sand" })[] = [
  { ...rect(21, -14, 58, 30), kind: "stone" },
  { ...rect(-43, -12, 44, 26), kind: "stone" },
  { ...rect(0, 59.5, 260, 9), kind: "wood" },
  { ...rect(-100, -28, 44, 60), kind: "park" },
  { ...rect(40, -228, 44, 40), kind: "park" },
  { ...rect(200, -45, 136, 10), kind: "sand" },
  { ...rect(18, -178, 44, 30), kind: "stone" },
];

export const LANDMARKS = {
  needle: { x: -43, z: 34 },
  arena: { x: -101, z: 34 },
  square: { x: 22, z: -24 },
  sign: { x: -43, z: -20 },
  hall: { x: -43, z: -44 },
  wheel: { x: 36, z: 38 },
  mural: { x: -100, z: -34 },
  mall: { x: 93, z: -34 },
  studio: { x: 94, z: 30 },
  grove: { x: 40, z: -236 },
  cafe: { x: 22, z: -186 },
  lighthouse: { x: 226, z: -6 },
  harbour: { x: 240, z: -58 },
  garage: { x: 112, z: -8 },
} as const;

export const LOC = {
  spawn: { x: 8, z: -4 },
  lila: { x: 12, z: -10 },
  cam: { x: 34, z: -12 },
  mall: { x: 93, z: -14 },
  courier: { x: 76, z: -10 },
  garage: { x: 112, z: -3 },
  producer: { x: 94, z: 46 },
  arena: { x: -101, z: 15.5 },
  grove: { x: 40, z: -227 },
  racer: { x: -30, z: -84 },
  scooter: { x: 2, z: -2 },
  car: { x: -3, z: -82 },
} as const satisfies Record<string, Vec2>;

export const STATIONS: { id: StationId; name: string; x: number; z: number; bx: number; bz: number; yaw: number }[] = [
  { id: "downtown", name: "Downtown", x: 8, z: 40, bx: 8, bz: 28, yaw: Math.PI },
  { id: "ridge", name: "Ridge Hill", x: -36, z: -188, bx: -36, bz: -178, yaw: Math.PI * 0.62 },
  { id: "whitby", name: "Whitby", x: 180, z: -80, bx: 180, bz: -90, yaw: Math.PI * 0.4 },
];

export type Spot = { id: SpotId; x: number; z: number; lookX: number; lookZ: number; lookY: number; title: string; riddles: string[] };
export const SPOT_RADIUS = 3.6;
export const SPOTS: Spot[] = [
  { id: "needle", x: -43, z: 58, lookX: -43, lookZ: 34, lookY: 40, title: "Sky Needle", riddles: ["the tallest thing in the city, with a round pod near its tip", "the concrete spire that seems to stitch the clouds together"] },
  { id: "square", x: 22, z: -6, lookX: 22, lookZ: -30, lookY: 12, title: "Spark Square", riddles: ["the plaza where giant screens glow all day", "the crossroads of billboards in the middle of downtown"] },
  { id: "pier", x: 0, z: 90, lookX: 0, lookZ: 140, lookY: 4, title: "Harbour Pier", riddles: ["the wooden walkway that reaches out over the lake", "the place where you stand above the water and watch the sailboats"] },
  { id: "sign", x: -43, z: -2, lookX: -43, lookZ: -20, lookY: 4, title: "City Letters", riddles: ["seven giant glowing letters in front of the curved towers", "the city's name, spelled out big enough to stand beside"] },
  { id: "wheel", x: 14, z: 56, lookX: 36, lookZ: 38, lookY: 14, title: "Lakeshore Wheel", riddles: ["the ride that turns in a huge circle without going anywhere", "the spinning ring of gondolas by the water"] },
  { id: "mural", x: -100, z: -18, lookX: -100, lookZ: -34, lookY: 5, title: "Rainbow Mural", riddles: ["the painted wall hidden among the trees of the west park", "the outdoor artwork where every colour lives on one wall"] },
];
export const spotById = (id: SpotId) => SPOTS.find((s) => s.id === id)!;

export const STOPS: Record<StopId, { x: number; z: number; name: string; bag: string; color: string; host: string }> = {
  ridge: { x: 22, z: -176, name: "Maple Bean Cafe", bag: "Pink bag", color: "#ff6fae", host: "Barista Noor" },
  whitby: { x: 226, z: -46, name: "Whitby Harbour", bag: "Gold bag", color: "#ffc93c", host: "Captain Rosa" },
  arena: { x: -101, z: 15.5, name: "Lakeside Arena", bag: "Teal bag", color: "#2ec4b6", host: "Stage manager Dee" },
  studio: { x: 94, z: 46, name: "Channel Maple Studios", bag: "Violet bag", color: "#8f6bff", host: "Producer Juno" },
};

export const CLUES: Record<ClueId, { x: number; z: number; name: string }> = {
  square: { x: 44, z: -20, name: "Spark Square poster" },
  mall: { x: 70, z: -40, name: "Galleria side poster" },
  needle: { x: -58, z: 44, name: "Sky Needle plaque" },
};

export const RACES: { id: string; name: string; limit: number; reward: number; post: boolean; gates: Vec2[] }[] = [
  { id: "loop", name: "Downtown Loop", limit: 60, reward: 20, post: false, gates: [[-15, -66], [-72, -66], [-72, 8], [-15, 8], [58, 8], [58, -66], [-15, -66]].map(([x, z]) => ({ x, z })) },
  { id: "north", name: "404 Dash", limit: 40, reward: 25, post: false, gates: [[-15, -110], [-15, -150], [-15, -200], [30, -200], [60, -200], [60, -170], [20, -160]].map(([x, z]) => ({ x, z })) },
  { id: "east", name: "401 Grand Tour", limit: 75, reward: 40, post: true, gates: [[-15, -110], [60, -110], [130, -110], [200, -110], [200, -70], [250, -70], [226, -46], [170, -50], [120, -80], [58, -66], [-15, -66]].map(([x, z]) => ({ x, z })) },
];

export function regionAt(x: number, z: number): Region {
  if (x > 130) return "whitby";
  if (z < -150) return "ridge";
  return "downtown";
}
export const REGION_NAMES: Record<Region, string> = { downtown: "Downtown Toronto", ridge: "Ridge Hill", whitby: "Whitby" };

function buildCity(): Building[] {
  const rng = makeRng(416);
  const out: Building[] = [];
  const add = (x: number, z: number, w: number, d: number, h: number, kind: BuildingKind, color: string) =>
    out.push({ x, z, w, d, h, kind, color, seed: out.length });
  const glass = ["#7fb3d5", "#8ecae6", "#a3b8e8", "#7cc6c0", "#b7c4e8"];
  const brick = ["#d9826b", "#e0a370", "#c9707f", "#e8c07a", "#b98bb5", "#8fb996"];

  add(LANDMARKS.arena.x, LANDMARKS.arena.z, 34, 30, 14, "arena", "#5b7fc7");
  add(LANDMARKS.hall.x, LANDMARKS.hall.z, 34, 14, 30, "hall", "#e9e4da");
  add(LANDMARKS.mall.x, LANDMARKS.mall.z, 36, 34, 13, "mall", "#f6c1dc");
  add(LANDMARKS.studio.x, LANDMARKS.studio.z, 36, 24, 12, "studio", "#ff9f68");
  add(LANDMARKS.cafe.x, LANDMARKS.cafe.z, 14, 10, 6, "cafe", "#c98b6b");
  add(LANDMARKS.harbour.x + 6, LANDMARKS.harbour.z, 12, 8, 5, "cafe", "#7cc6e0");
  for (const s of STATIONS) add(s.bx, s.bz, 14, 8, 6, "station", "#2f9c7a");

  // Skyline behind Spark Square
  add(0, -46, 14, 22, 62, "glass", glass[0]);
  add(22, -46, 18, 22, 40, "glass", glass[2]);
  add(43, -46, 14, 22, 74, "condo", glass[3]);
  // North strip
  for (const x of [-114, -92, -52, 12, 34, 80, 104]) {
    add(x, -86, 13, 14, rng.int(18, 48), rng.pick(["glass", "condo", "brick"] as const), rng.pick([...glass, ...brick]));
  }
  add(-3, 26, 8, 14, 9, "shop", brick[1]);
  add(46, 22, 10, 10, 12, "brick", brick[0]);
  add(-60, 22, 9, 10, 10, "shop", brick[4]);
  add(-26, 22, 9, 10, 8, "shop", brick[5]);
  add(70, 24, 8, 12, 9, "shop", brick[2]);
  add(119, 26, 8, 14, 10, "brick", brick[3]);
  add(-116, -50, 10, 14, 16, "brick", brick[0]);
  add(-86, -52, 10, 12, 12, "brick", brick[3]);
  add(-100, -54, 10, 8, 22, "condo", glass[1]);

  const homes = ["#f2d0a4", "#cfe1b9", "#f4c2c2", "#c9d8f0", "#e6d3f0", "#fff0b3"];
  const house = (x: number, z: number) => add(x, z, 9, 8, 5, "house", rng.pick(homes));
  for (const x of [-70, -56, 52, 80]) house(x, -186);
  for (const x of [-30, 4, 76]) house(x, -214);
  for (const x of [-30, 4, 76]) house(x, -234);
  for (const x of [-70, -54, -38, 4, 40, 76]) house(x, -160);
  for (const x of [158, 216, 234, 252]) house(x, -88);
  for (const x of [160, 180, 212]) house(x, -58);
  for (const x of [150, 168, 186, 204, 222, 240, 256]) house(x, -134);
  return out;
}

export const BUILDINGS = buildCity();

const solid = (x: number, z: number, w: number, d: number, h: number): Collider => ({ ...rect(x, z, w, d), h });
export const COLLIDERS: Collider[] = [
  ...BUILDINGS.map((b) => solid(b.x, b.z, b.w, b.d, b.h)),
  solid(LANDMARKS.needle.x, LANDMARKS.needle.z, 9, 9, 90),
  solid(LANDMARKS.sign.x, LANDMARKS.sign.z, 24, 2, 4),
  solid(LANDMARKS.wheel.x, LANDMARKS.wheel.z, 10, 4, 26),
  solid(LANDMARKS.mural.x, LANDMARKS.mural.z, 16, 1.5, 9),
  solid(LANDMARKS.grove.x, LANDMARKS.grove.z, 16, 8, 6),
  solid(LANDMARKS.garage.x, LANDMARKS.garage.z, 7, 4, 4),
];

export function roadRect(r: Road): Rect {
  return { minX: Math.min(r.x1, r.x2) - r.w / 2, maxX: Math.max(r.x1, r.x2) + r.w / 2, minZ: Math.min(r.z1, r.z2) - r.w / 2, maxZ: Math.max(r.z1, r.z2) + r.w / 2 };
}

export function isLand(x: number, z: number): boolean {
  if (!inRect(BOUNDS, x, z)) return false;
  if (PIERS.some((p) => inRect(p, x, z))) return true;
  return !WATER.some((w) => inRect(w, x, z));
}

export function isFree(x: number, z: number, r = 0.45): boolean {
  if (!isLand(x - r, z) || !isLand(x + r, z) || !isLand(x, z - r) || !isLand(x, z + r)) return false;
  return !COLLIDERS.some((c) => inRect(c, x, z, r - 0.001));
}

/** Move with sliding along walls and shorelines. Never teleports. */
export function moveWithCollision(from: Vec2, dx: number, dz: number, r = 0.45): Vec2 {
  let { x, z } = from;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.4));
  const sx = dx / steps;
  const sz = dz / steps;
  for (let i = 0; i < steps; i += 1) {
    if (isFree(x + sx, z, r)) x += sx;
    if (isFree(x, z + sz, r)) z += sz;
  }
  return { x, z };
}

/** Nearest walkable point, used when loading a save or stepping out of a car. */
export function nearestFree(p: Vec2, r = 0.45): Vec2 {
  if (Number.isFinite(p.x) && Number.isFinite(p.z)) {
    if (isFree(p.x, p.z, r)) return { x: p.x, z: p.z };
    for (let ring = 1; ring < 40; ring += 1) {
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const x = p.x + Math.cos(a) * ring;
        const z = p.z + Math.sin(a) * ring;
        if (isFree(x, z, r)) return { x, z };
      }
    }
  }
  return { ...LOC.spawn };
}

/** Fraction (0..1) of the segment from target to camera that is clear of buildings. */
export function cameraClearance(from: Vec2, to: Vec2, height: number): number {
  const len = dist(from, to);
  const steps = Math.ceil(len / 0.3);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    if (COLLIDERS.some((c) => c.h > height * t + 1 && inRect(c, x, z, 0.35))) return Math.max(0.12, (i - 1) / steps);
  }
  return 1;
}

const sparkSpots: [number, number][] = [
  [-6, -20], [48, -4], [-60, -6], [-26, -30], [-112, -12], [-86, -20], [-100, -42], [-122, 40], [-60, 52], [-26, 44],
  [0, 76], [24, 48], [48, 50], [70, 50], [120, 50], [120, -40], [70, -56], [40, -96], [-60, -96], [-110, -110],
  [-15, -135], [60, -110], [110, -130], [-100, -140], [-60, -206], [-64, -250], [-15, -245], [22, -244], [58, -244], [66, -170],
  [20, -168], [150, -100], [226, -14], [260, -60], [200, -150], [140, -60],
];
export const SPARKS = sparkSpots.map(([x, z], i) => ({ id: `s${i + 1}`, x, z }));

export type Tree = { x: number; z: number; s: number; kind: number };
export const TREES: Tree[] = (() => {
  const rng = makeRng(905);
  const out: Tree[] = [];
  const keepClear: Vec2[] = [...Object.values(LOC), ...SPOTS, ...Object.values(STOPS), ...Object.values(CLUES), ...STATIONS, ...SPARKS, ...RACES.flatMap((r) => r.gates)];
  const ok = (x: number, z: number) =>
    isLand(x, z) && isLand(x + 3, z + 3) && isLand(x - 3, z - 3) &&
    !COLLIDERS.some((c) => inRect(c, x, z, 4)) &&
    !ROADS.some((r) => inRect(roadRect(r), x, z, 3)) &&
    !PLAZAS.some((p) => p.kind !== "park" && inRect(p, x, z, 1)) &&
    !keepClear.some((k) => Math.hypot(k.x - x, k.z - z) < (k === LOC.mall ? 11 : 6)) &&
    !SPOTS.some((s) => segDist({ x, z }, s, { x: s.lookX, z: s.lookZ }) < 9) &&
    !out.some((t) => Math.hypot(t.x - x, t.z - z) < 5);
  const scatter = (n: number, r: Rect, kinds: number[]) => {
    for (let i = 0, tries = 0; i < n && tries < n * 20; tries += 1) {
      const x = r.minX + rng.next() * (r.maxX - r.minX);
      const z = r.minZ + rng.next() * (r.maxZ - r.minZ);
      if (!ok(x, z)) continue;
      out.push({ x, z, s: 0.8 + rng.next() * 0.6, kind: rng.pick(kinds) });
      i += 1;
    }
  };
  scatter(16, rect(-100, -26, 44, 56), [0, 1, 3]);
  scatter(14, rect(40, -230, 50, 44), [0, 2, 3]);
  scatter(150, { minX: -130, maxX: 268, minZ: -260, maxZ: -122 }, [0, 1, 2]);
  scatter(30, { minX: 130, maxX: 268, minZ: -100, maxZ: -50 }, [0, 1]);
  scatter(14, { minX: -125, maxX: 125, minZ: -60, maxZ: 54 }, [0, 3]);
  return out;
})();

export function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** Camera-relative movement. right>0 moves toward screen right. */
export function moveVector(yaw: number, right: number, forward: number): Vec2 {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // Facing (fx, fz) with +y up, screen right is forward × up = (-fz, fx).
  return { x: fx * forward - fz * right, z: fz * forward + fx * right };
}

export const yawTo = (from: Vec2, to: Vec2) => Math.atan2(to.x - from.x, to.z - from.z);
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** North-up map projection: east is right, north is up. */
export const toMap = (x: number, z: number, scale = 1, ox = 0, oz = 0) => ({ x: (x - ox) * scale, y: (z - oz) * scale });
/** Canvas rotation for an arrow drawn pointing up. */
export const mapArrowRotation = (yaw: number) => Math.PI - yaw;
