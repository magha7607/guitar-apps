import raw from "../../public/map-data.json";
import type { ClueId, Region, SpotId, StationId, StopId, Vec2 } from "./types";

/** World axes: +x is east, -z is north. yaw 0 faces +z (south). */

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Pt = [number, number];
export const rect = (x: number, z: number, w: number, d: number): Rect => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
export const inRect = (r: Rect, x: number, z: number, pad = 0) => x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

/* ---------- decoding the prebuilt map (see scripts/map) ---------- */
type RawArea = {
  id: Region; bounds: number[]; view: number[]; offset: number[]; scale: number; names: string[];
  roads: number[][]; rail: number[][]; ground: number[][]; water: number[][]; islands: number[][]; docks: number[][]; piers: number[][];
  blds: number[]; houses: number[]; trees: number[]; lamps: number[];
  props: [string, number, number, number, number, number, number][];
  at: Record<string, number[]>; spots: Record<string, number[]>; races: Record<string, number[][]>; raceLen: Record<string, number>; sparks: number[][];
  traffic: number[][]; trams: number[][]; walks: number[][]; boats: number[][];
  hoods: [string, number, number][]; labels: [string, number, number, number][];
};
type RawMap = {
  license: string; licenseUri: string; attribution: string[]; roadWidths: number[]; areas: RawArea[];
  region: { size: number[]; water: number[][]; highways: Record<string, number[][]>; rail: Record<string, number[][]>; stops: Record<Region, number[]>; trips: Record<string, { road: number[]; rail: number[] }> };
};
const DATA = raw as unknown as RawMap;
export const MAP_LICENSE = { license: DATA.license, uri: DATA.licenseUri, attribution: DATA.attribution };
export const REGION_MAP = DATA.region;

export const GROUND_KINDS = ["park", "wood", "pitch", "sand", "plaza"] as const;
export type GroundKind = (typeof GROUND_KINDS)[number];
export type Road = { cls: number; name: string; w: number; pts: Pt[] };
export type Block = { x: number; z: number; w: number; d: number; a: number; h: number; style: number };
export type Prop = { kind: string; x: number; z: number; rot: number; w: number; d: number; h: number; box: Rect };
export type Tree = { x: number; z: number; s: number; kind: number };
export type Area = {
  id: Region; bounds: Rect; view: Rect; ox: number; oz: number;
  roads: Road[]; rail: Pt[][]; ground: { kind: GroundKind; pts: Pt[] }[]; water: Pt[][]; islands: Pt[][]; docks: Pt[][]; piers: Rect[];
  blocks: Block[]; houses: Block[]; trees: Tree[]; lamps: Pt[]; props: Prop[];
  traffic: Pt[][]; trams: Pt[][]; walks: [Vec2, Vec2][]; boats: [number, number, number][];
  hoods: { name: string; x: number; z: number }[]; labels: { text: string; x: number; z: number; vertical: boolean }[];
  /** Collision grid, one cell per unit: 0 open, 255 water, otherwise obstacle height. */
  gw: number; gh: number; grid: Uint8Array; road: Uint8Array;
};

export function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

function decode(r: RawArea): Area {
  const [ox, oz] = r.offset;
  const line = (f: number[], o = 0): Pt[] => { const out: Pt[] = []; for (let i = o; i < f.length; i += 2) out.push([f[i] / 2 + ox, f[i + 1] / 2 + oz]); return out; };
  const box = (b: number[]): Rect => ({ minX: b[0] + ox, minZ: b[1] + oz, maxX: b[2] + ox, maxZ: b[3] + oz });
  const blocks = (f: number[], n: number) => {
    const out: Block[] = [];
    for (let i = 0; i < f.length; i += n) out.push({ x: f[i] / 2 + ox, z: f[i + 1] / 2 + oz, w: f[i + 2] / 2, d: f[i + 3] / 2, a: f[i + 4] / 100, h: f[i + 5] / 2, style: n > 6 ? f[i + 6] : 0 });
    return out;
  };
  const trees: Tree[] = [];
  for (let i = 0; i < r.trees.length; i += 3) trees.push({ x: r.trees[i] + ox, z: r.trees[i + 1] + oz, kind: r.trees[i + 2], s: 0.75 + ((i * 7919) % 50) / 100 });
  const lamps: Pt[] = [];
  for (let i = 0; i < r.lamps.length; i += 2) lamps.push([r.lamps[i] + ox, r.lamps[i + 1] + oz]);
  const bounds = box(r.bounds);
  const gw = bounds.maxX - bounds.minX, gh = bounds.maxZ - bounds.minZ;
  const area: Area = {
    id: r.id, bounds, view: box(r.view), ox, oz,
    roads: r.roads.map((f) => ({ cls: f[0], name: r.names[f[1]], w: DATA.roadWidths[f[0]], pts: line(f, 2) })),
    rail: r.rail.map((f) => line(f)), ground: r.ground.map((f) => ({ kind: GROUND_KINDS[f[0]], pts: line(f, 1) })),
    water: r.water.map((f) => line(f)), islands: r.islands.map((f) => line(f)), docks: r.docks.map((f) => line(f)), piers: r.piers.map(box),
    blocks: blocks(r.blds, 7), houses: blocks(r.houses, 6), trees, lamps,
    props: r.props.map(([kind, x, z, t, w, d, h]) => ({ kind, x: x + ox, z: z + oz, rot: (t * Math.PI) / 2, w, d, h, box: rect(x + ox, z + oz, t % 2 ? d : w, t % 2 ? w : d) })),
    traffic: r.traffic.map((f) => line(f)), trams: r.trams.map((f) => line(f)),
    walks: r.walks.map((w) => [{ x: w[0] + ox, z: w[1] + oz }, { x: w[2] + ox, z: w[3] + oz }]),
    boats: r.boats.map((b) => [b[0] + ox, b[1] + oz, b[2]]),
    hoods: r.hoods.map(([name, x, z]) => ({ name, x: x + ox, z: z + oz })),
    labels: r.labels.map(([text, x, z, v]) => ({ text, x: x + ox, z: z + oz, vertical: !!v })),
    gw, gh, grid: new Uint8Array(gw * gh), road: new Uint8Array(gw * gh),
  };
  rasterize(area);
  return area;
}

function eachCell(A: Area, b: Rect, f: (x: number, z: number, i: number) => void) {
  const u0 = Math.max(0, Math.floor(b.minX - A.bounds.minX)), u1 = Math.min(A.gw, Math.ceil(b.maxX - A.bounds.minX));
  const v0 = Math.max(0, Math.floor(b.minZ - A.bounds.minZ)), v1 = Math.min(A.gh, Math.ceil(b.maxZ - A.bounds.minZ));
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) f(A.bounds.minX + u + 0.5, A.bounds.minZ + v + 0.5, v * A.gw + u);
}
function fillPoly(A: Area, pts: Pt[], val: number) {
  for (let v = 0; v < A.gh; v++) {
    const z = A.bounds.minZ + v + 0.5, xs: number[] = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      if (az > z !== bz > z) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const u0 = Math.max(0, Math.ceil(xs[k] - A.bounds.minX - 0.5)), u1 = Math.min(A.gw, Math.ceil(xs[k + 1] - A.bounds.minX - 0.5));
      if (u1 > u0) A.grid.fill(val, v * A.gw + u0, v * A.gw + u1);
    }
  }
}
function rasterize(A: Area) {
  for (const w of A.water) fillPoly(A, w, 255);
  for (const r of A.roads) for (let k = 1; k < r.pts.length; k++) {
    const a = { x: r.pts[k - 1][0], z: r.pts[k - 1][1] }, b = { x: r.pts[k][0], z: r.pts[k][1] }, hw = r.w / 2;
    eachCell(A, { minX: Math.min(a.x, b.x) - hw, maxX: Math.max(a.x, b.x) + hw, minZ: Math.min(a.z, b.z) - hw, maxZ: Math.max(a.z, b.z) + hw }, (x, z, i) => {
      if (segDist({ x, z }, a, b) < hw) { A.grid[i] = 0; A.road[i] = 1; }
    });
  }
  for (const p of A.piers) eachCell(A, p, (x, z, i) => { if (inRect(p, x, z)) A.grid[i] = 0; });
  for (const b of [...A.blocks, ...A.houses]) {
    const c = Math.cos(b.a), s = Math.sin(b.a), R = Math.hypot(b.w, b.d) / 2, h = Math.min(250, Math.ceil(b.h));
    eachCell(A, rect(b.x, b.z, R * 2, R * 2), (x, z, i) => {
      const dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx * c + dz * s) < b.w / 2 && Math.abs(-dx * s + dz * c) < b.d / 2 && A.grid[i] < h) A.grid[i] = h;
    });
  }
  for (const p of A.props) if (p.h > 0) eachCell(A, p.box, (x, z, i) => {
    const hit = p.kind === "dome" ? Math.hypot(x - p.x, z - p.z) < p.w / 2 : inRect(p.box, x, z, 0.2);
    if (hit) A.grid[i] = Math.min(250, Math.ceil(p.h));
  });
}

export const AREAS: Area[] = DATA.areas.map(decode);
export const areaById = (id: Region) => AREAS.find((a) => a.id === id)!;
const RAW = Object.fromEntries(DATA.areas.map((r) => [r.id, r])) as Record<Region, RawArea>;

export function regionAt(x: number, z: number): Region {
  if (x > 1500) return "whitby";
  if (z < -1500) return "ridge";
  return "downtown";
}
export const REGION_NAMES: Record<Region, string> = { downtown: "Downtown Toronto", ridge: "Richmond Hill", whitby: "Whitby" };

/* ---------- places ---------- */
const at = (id: Region, k: string): Vec2 => { const r = RAW[id], p = r.at[k]; return { x: p[0] + r.offset[0], z: p[1] + r.offset[1] }; };
const yawAt = (id: Region, k: string) => RAW[id].at[k][2] ?? 0;
const prop = (id: Region, kind: string) => areaById(id).props.find((p) => p.kind === kind)!;
const D = (k: string) => at("downtown", k);

export const LANDMARKS = {
  needle: prop("downtown", "needle"), arena: prop("downtown", "arena"), sign: prop("downtown", "sign"), hall: prop("downtown", "hall"),
  wheel: prop("downtown", "wheel"), mural: prop("downtown", "mural"), mall: prop("downtown", "mall"), studio: prop("downtown", "studio"),
  garage: prop("downtown", "garage"), dome: prop("downtown", "dome"), screens: prop("downtown", "screens"),
  grove: prop("ridge", "grove"), cafe: prop("ridge", "cafe"), lighthouse: prop("whitby", "lighthouse"),
};

export const LOC = {
  spawn: D("spawn"), lila: D("lila"), cam: D("cam"), mall: D("mall"), courier: D("courier"), garage: D("garage"),
  producer: D("producer"), arena: D("arena"), grove: at("ridge", "grove"), racer: D("racer"), scooter: D("scooter"), car: D("car"),
};
export const SPAWN_YAW = yawAt("downtown", "spawn");

export type Stop = { id: StationId; name: string; place: string; x: number; z: number; yaw: number };
const stop = (id: StationId, k: string, place: string): Stop => ({ id, name: id === "downtown" ? "Downtown" : REGION_NAMES[id], place, ...at(id, k), yaw: yawAt(id, k) });
export const STATIONS: Stop[] = [stop("downtown", "station", "Union Station"), stop("ridge", "station", "Richmond Hill Station"), stop("whitby", "station", "Whitby Station")];
export const RAMPS: Stop[] = [stop("downtown", "ramp", "Gardiner Expressway"), stop("ridge", "ramp", "Highway 404"), stop("whitby", "ramp", "Highway 401")];
/** Subway hop between the north and south ends of downtown. */
export const HOPS = [{ name: "Yonge & Dundas", ...D("hop"), yaw: yawAt("downtown", "hop") }, { name: "Union Station", ...D("station"), yaw: yawAt("downtown", "station") }];
const TRIP_VIA: Record<string, { road: string; rail: string }> = {
  "downtown-ridge": { road: "Don Valley Parkway and 404", rail: "Richmond Hill line" },
  "downtown-whitby": { road: "Don Valley Parkway and 401", rail: "Lakeshore East line" },
  "ridge-whitby": { road: "404 and 401", rail: "via Union Station" },
};
export function trip(from: Region, to: Region) {
  const k = TRIP_VIA[`${from}-${to}`] ? `${from}-${to}` : `${to}-${from}`;
  return { ...TRIP_VIA[k], paths: REGION_MAP.trips[k], reversed: !k.startsWith(from) };
}

export type Spot = { id: SpotId; x: number; z: number; lookX: number; lookZ: number; lookY: number; title: string; riddles: string[] };
export const SPOT_RADIUS = 3.6;
const spot = (id: SpotId, title: string, riddles: string[]): Spot => { const s = RAW.downtown.spots[id]; return { id, x: s[0], z: s[1], lookX: s[2], lookZ: s[3], lookY: s[4], title, riddles }; };
export const SPOTS: Spot[] = [
  spot("needle", "Sky Needle", ["the tallest thing in the city, with a round pod near its tip", "the concrete spire that seems to stitch the clouds together"]),
  spot("square", "Spark Square", ["the plaza where giant screens glow all day", "the crossroads of billboards at Yonge and Dundas"]),
  spot("pier", "Harbourfront Pier", ["the wooden walkway that reaches out over the lake", "the place where you stand above the water and watch the sailboats"]),
  spot("sign", "City Letters", ["seven giant glowing letters in front of the curved towers", "the city's name, spelled out big enough to stand beside"]),
  spot("wheel", "Lakeshore Wheel", ["the ride that turns in a huge circle without going anywhere", "the spinning ring of gondolas by the water"]),
  spot("mural", "Rainbow Mural", ["the painted wall hidden among the trees of Grange Park", "the outdoor artwork where every colour lives on one wall"]),
];
export const spotById = (id: SpotId) => SPOTS.find((s) => s.id === id)!;

export const STOPS: Record<StopId, { x: number; z: number; name: string; bag: string; color: string; host: string }> = {
  ridge: { ...at("ridge", "cafe"), name: "Maple Bean Cafe", bag: "Pink bag", color: "#ff6fae", host: "Barista Noor" },
  whitby: { ...at("whitby", "harbour"), name: "Whitby Harbour", bag: "Gold bag", color: "#ffc93c", host: "Captain Rosa" },
  arena: { ...LOC.arena, name: "Lakeside Arena", bag: "Teal bag", color: "#2ec4b6", host: "Stage manager Dee" },
  studio: { ...LOC.producer, name: "Channel Maple Studios", bag: "Violet bag", color: "#8f6bff", host: "Producer Juno" },
};

export const CLUES: Record<ClueId, { x: number; z: number; name: string }> = {
  square: { ...D("clueSquare"), name: "Spark Square poster" },
  mall: { ...D("clueMall"), name: "Galleria side poster" },
  needle: { ...D("clueNeedle"), name: "Sky Needle plaque" },
};

export const SPARKS = DATA.areas.flatMap((r) => r.sparks.map(([x, z]) => ({ x: x + r.offset[0], z: z + r.offset[1] }))).map((p, i) => ({ id: `s${i + 1}`, ...p }));
export const TREES: Tree[] = AREAS.flatMap((a) => a.trees);

/* ---------- collision ---------- */
function cell(A: Area, x: number, z: number): number {
  const u = Math.floor(x - A.bounds.minX), v = Math.floor(z - A.bounds.minZ);
  return u >= 0 && v >= 0 && u < A.gw && v < A.gh ? A.grid[v * A.gw + u] : -1;
}
export const cellAt = (x: number, z: number) => cell(areaById(regionAt(x, z)), x, z);

export function isFree(x: number, z: number, r = 0.45): boolean {
  const A = areaById(regionAt(x, z));
  if (cell(A, x, z) !== 0) return false;
  const k = r * 0.7;
  return cell(A, x - r, z) === 0 && cell(A, x + r, z) === 0 && cell(A, x, z - r) === 0 && cell(A, x, z + r) === 0 &&
    cell(A, x - k, z - k) === 0 && cell(A, x + k, z - k) === 0 && cell(A, x - k, z + k) === 0 && cell(A, x + k, z + k) === 0;
}

/** Move with sliding along walls and shorelines. Never teleports. */
export function moveWithCollision(from: Vec2, dx: number, dz: number, r = 0.45): Vec2 {
  let { x, z } = from;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.4));
  const sx = dx / steps, sz = dz / steps;
  for (let i = 0; i < steps; i += 1) {
    if (isFree(x + sx, z + sz, r)) { x += sx; z += sz; continue; }
    let moved = false;
    if (sx && isFree(x + sx, z, r)) { x += sx; moved = true; }
    if (sz && isFree(x, z + sz, r)) { z += sz; moved = true; }
    if (moved) continue;
    // Slip around small corners and along diagonal edges.
    const len = Math.hypot(sx, sz) * 0.7, a = Math.atan2(sx, sz);
    for (const o of [0.8, -0.8, 1.25, -1.25]) {
      const nx = x + Math.sin(a + o) * len, nz = z + Math.cos(a + o) * len;
      if (isFree(nx, nz, r)) { x = nx; z = nz; break; }
    }
  }
  return { x, z };
}

/** Nearest walkable point, used when loading a save or stepping out of a car. */
export function nearestFree(p: Vec2, r = 0.45): Vec2 {
  if (Number.isFinite(p.x) && Number.isFinite(p.z)) {
    if (isFree(p.x, p.z, r) && reachable(p)) return { x: p.x, z: p.z };
    for (let ring = 1; ring < 60; ring += 1) {
      for (let i = 0; i < 24; i += 1) {
        const a = (i / 24) * Math.PI * 2;
        const q = { x: p.x + Math.cos(a) * ring, z: p.z + Math.sin(a) * ring };
        if (isFree(q.x, q.z, r) && reachable(q)) return q;
      }
    }
    const id = regionAt(p.x, p.z);
    if (inRect(areaById(id).bounds, p.x, p.z, 50)) { const s = STATIONS.find((t) => t.id === id)!; return { x: s.x, z: s.z }; }
  }
  return { ...LOC.spawn };
}

/** Fraction (0..1) of the segment from target to camera that is clear of buildings. */
export function cameraClearance(from: Vec2, to: Vec2, height: number): number {
  const A = areaById(regionAt(from.x, from.z));
  const len = dist(from, to), steps = Math.ceil(len / 0.4);
  // Awnings and eaves stick out from walls, so keep some distance from them.
  const m = 1.1, ring = [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps, x = from.x + (to.x - from.x) * t, z = from.z + (to.z - from.z) * t;
    for (let k = 0; k < (len * t > 2 ? 5 : 1); k++) {
      const c = cell(A, x + ring[k][0], z + ring[k][1]);
      if (c > 0 && c !== 255 && c + 1 > height * t + 2) return Math.max(0.12, (i - 1) / steps);
    }
  }
  return 1;
}

/* ---------- navigation ---------- */
const NAV = 2;
type Nav = { w: number; h: number; cost: Uint8Array; home: Uint8Array };
const navs = new Map<Region, Nav>();
function nav(A: Area): Nav {
  let n = navs.get(A.id);
  if (n) return n;
  const w = Math.floor(A.gw / NAV), h = Math.floor(A.gh / NAV);
  const cost = new Uint8Array(w * h), home = new Uint8Array(w * h);
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    let blocked = 0, road = 0;
    for (let j = 0; j < NAV; j++) for (let i = 0; i < NAV; i++) { const k = (v * NAV + j) * A.gw + u * NAV + i; if (A.grid[k]) blocked++; road += A.road[k]; }
    cost[v * w + u] = blocked ? 0 : road > 1 ? 2 : 3;
  }
  n = { w, h, cost, home };
  navs.set(A.id, n);
  const s = STATIONS.find((t) => t.id === A.id)!;
  const stack = [Math.floor((s.z - A.bounds.minZ) / NAV) * w + Math.floor((s.x - A.bounds.minX) / NAV)];
  home[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop()!, u = i % w;
    for (const j of [u > 0 ? i - 1 : -1, u < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < cost.length && cost[j] && !home[j]) { home[j] = 1; stack.push(j); }
  }
  return n;
}
function navCell(A: Area, n: Nav, p: Vec2, max = 6): number {
  const u = Math.floor((p.x - A.bounds.minX) / NAV), v = Math.floor((p.z - A.bounds.minZ) / NAV);
  for (let r = 0; r <= max; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const a = u + i, b = v + j;
    if (a >= 0 && b >= 0 && a < n.w && b < n.h && n.home[b * n.w + a]) return b * n.w + a;
  }
  return -1;
}
const navPos = (A: Area, n: Nav, i: number): Vec2 => ({ x: A.bounds.minX + ((i % n.w) + 0.5) * NAV, z: A.bounds.minZ + (Math.floor(i / n.w) + 0.5) * NAV });

export function reachable(p: Vec2): boolean {
  const A = areaById(regionAt(p.x, p.z));
  return navCell(A, nav(A), p, 1) >= 0;
}

const DIRS = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]];
const fields = new Map<string, Int32Array>();
/** Distance field toward a goal, preferring streets. */
function field(A: Area, n: Nav, goal: number): Int32Array {
  const key = `${A.id}${goal}`;
  const hit = fields.get(key);
  if (hit) return hit;
  const f = new Int32Array(n.w * n.h).fill(0x7fffffff);
  const buckets: number[][] = [[goal]];
  f[goal] = 0;
  for (let d = 0; d < buckets.length; d++) {
    const b = buckets[d];
    if (!b) continue;
    for (const i of b) {
      if (f[i] !== d) continue;
      const u = i % n.w, v = (i - u) / n.w;
      for (const [du, dv, m] of DIRS) {
        const a = u + du, c = v + dv;
        if (a < 0 || c < 0 || a >= n.w || c >= n.h) continue;
        const j = c * n.w + a, k = n.cost[j];
        if (!k || (du && dv && (!n.cost[v * n.w + a] || !n.cost[c * n.w + u]))) continue;
        const nd = d + k * m;
        if (nd < f[j]) { f[j] = nd; (buckets[nd] ??= []).push(j); }
      }
    }
  }
  if (fields.size > 12) fields.delete(fields.keys().next().value!);
  fields.set(key, f);
  return f;
}

/** Waypoints along the streets from one point to another in the same area. */
export function findPath(from: Vec2, to: Vec2, max = 2000): Vec2[] {
  const id = regionAt(from.x, from.z);
  if (regionAt(to.x, to.z) !== id) return [];
  const A = areaById(id), n = nav(A);
  const g = navCell(A, n, to);
  let i = navCell(A, n, from);
  if (g < 0 || i < 0) return [];
  const f = field(A, n, g), out: Vec2[] = [];
  while (i !== g && out.length < max) {
    const u = i % n.w, v = (i - u) / n.w;
    let best = i;
    for (const [du, dv] of DIRS) {
      const a = u + du, c = v + dv;
      if (a < 0 || c < 0 || a >= n.w || c >= n.h) continue;
      if (du && dv && (!n.cost[v * n.w + a] || !n.cost[c * n.w + u])) continue;
      if (f[c * n.w + a] < f[best]) best = c * n.w + a;
    }
    if (best === i) break;
    i = best;
    out.push(navPos(A, n, i));
  }
  if (i === g) out.push({ x: to.x, z: to.z });
  return out;
}
export function pathLength(from: Vec2, to: Vec2): number {
  const p = findPath(from, to);
  return p.reduce((s, q, i) => s + dist(i ? p[i - 1] : from, q), 0) || dist(from, to);
}
/** The point a little way along the route, for the guide arrow. */
export function steerToward(from: Vec2, to: Vec2, ahead = 5): Vec2 {
  if (dist(from, to) < 10) return to;
  const p = findPath(from, to, ahead);
  return p[p.length - 1] ?? to;
}

export function hoodAt(p: Vec2): string {
  const A = areaById(regionAt(p.x, p.z));
  return A.hoods.reduce((a, b) => (dist(a, p) < dist(b, p) ? a : b)).name;
}
export function streetAt(p: Vec2): string {
  let best = "", bd = 6;
  for (const r of areaById(regionAt(p.x, p.z)).roads) {
    if (!r.name) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
      if (Math.min(ax, bx) - 6 > p.x || Math.max(ax, bx) + 6 < p.x || Math.min(az, bz) - 6 > p.z || Math.max(az, bz) + 6 < p.z) continue;
      const d = segDist(p, { x: ax, z: az }, { x: bx, z: bz });
      if (d < bd) { bd = d; best = r.name; }
    }
  }
  return best;
}

/* ---------- races ---------- */
const race = (id: string, name: string, speed: number, reward: number, post: boolean) => {
  const gates = RAW.downtown.races[id].map(([x, z]) => ({ x, z }));
  return { id, name, limit: Math.ceil(RAW.downtown.raceLen[id] / speed + 8), reward, post, gates };
};
export const RACES = [
  race("loop", "King West Loop", 12, 20, false),
  race("north", "Lakeshore Dash", 15, 25, false),
  race("east", "Grand City Tour", 16, 40, true),
];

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
