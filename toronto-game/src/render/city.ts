import * as THREE from "three";
import { inRect, type Area, type Block, type GroundKind, type Pt, type Rect, type Tree } from "../core/map";
import { makeRng } from "../core/rng";
import { Batch, canvasTex, glowMat, solidMat, UNIT } from "./kit";

export const RAINBOW = ["#ff4f6d", "#ff9f1c", "#ffd23f", "#3ccf91", "#3a9bff", "#9b5cff", "#ff5cc8"];
const CHUNK = 110;

/* ---------- lightweight geometry builder ---------- */
const col = new THREE.Color();
export class Quads {
  pos: number[] = []; nrm: number[] = []; uv: number[] = []; rgb: number[] = [];
  private c = new THREE.Color();
  constructor(private tile = 10) {}
  get empty() { return !this.pos.length; }
  private v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, k = 1) {
    this.pos.push(x, y, z); this.nrm.push(nx, ny, nz); this.uv.push(u, w); this.rgb.push(this.c.r * k, this.c.g * k, this.c.b * k);
  }
  color(c: THREE.ColorRepresentation) { this.c.set(c); return this; }
  /** Upward triangle with world-space texture coordinates. */
  tri(a: Pt, b: Pt, c: Pt, y = 0) {
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [b, c] = [c, b];
    for (const p of [a, b, c]) this.v(p[0], y, p[1], 0, 1, 0, p[0] / this.tile, p[1] / this.tile);
  }
  quad(a: Pt, b: Pt, c: Pt, d: Pt, y = 0) { this.tri(a, b, c, y); this.tri(a, c, d, y); }
  rect(r: Rect, y = 0) { this.quad([r.minX, r.minZ], [r.maxX, r.minZ], [r.maxX, r.maxZ], [r.minX, r.maxZ], y); }
  poly(pts: Pt[], y = 0) {
    const v = pts.map(([x, z]) => new THREE.Vector2(x, z));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) this.tri(pts[a], pts[b], pts[c], y);
  }
  strip(a: Pt, b: Pt, w: number, y = 0, off = 0) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    const o = (p: Pt, s: number): Pt => [p[0] + nx * (off + s), p[1] + nz * (off + s)];
    this.quad(o(a, -w / 2), o(b, -w / 2), o(b, w / 2), o(a, w / 2), y);
  }
  disc(p: Pt, r: number, y = 0, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      this.tri(p, [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r], [p[0] + Math.cos(b) * r, p[1] + Math.sin(b) * r], y);
    }
  }
  line(pts: Pt[], w: number, y = 0) {
    for (let i = 1; i < pts.length; i++) this.strip(pts[i - 1], pts[i], w, y);
    for (const p of pts) this.disc(p, w / 2, y);
  }
  /** Vertical wall from a to b, facing left of the direction of travel. */
  wall(a: Pt, b: Pt, y0: number, y1: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1, k0 = 1, k1 = 1) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    this.v(a[0], y0, a[1], nx, 0, nz, u0, v0, k0); this.v(b[0], y0, b[1], nx, 0, nz, u1, v0, k0); this.v(b[0], y1, b[1], nx, 0, nz, u1, v1, k1);
    this.v(a[0], y0, a[1], nx, 0, nz, u0, v0, k0); this.v(b[0], y1, b[1], nx, 0, nz, u1, v1, k1); this.v(a[0], y1, a[1], nx, 0, nz, u0, v1, k1);
  }
  /** Open-bottomed box. `tile` > 0 maps a repeating facade; otherwise every face samples one texel. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, a = 0, tile = 0, shade = 1) {
    const c = corners(x, z, w, d, a);
    for (let i = 0; i < 4; i++) {
      const len = i % 2 ? d : w;
      const u = tile ? Math.max(1, Math.round((len / tile) * 4)) / 4 : 0.002;
      this.wall(c[i], c[(i + 1) % 4], y, y + h, tile ? 0 : 0.002, u, tile ? 0 : 0.002, tile ? h / tile : 0.002, shade, 1);
    }
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(c[i][0], y + h, c[i][1], 0, 1, 0, 0.002, 0.002, 0.92);
    return this;
  }
  mesh(mat: THREE.Material, shadow = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.rgb, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
}
/** Point in a block's frame. */
const at = (x: number, z: number, a: number, u: number, v: number): Pt => [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)];
const corners = (x: number, z: number, w: number, d: number, a: number): Pt[] => [at(x, z, a, -w / 2, d / 2), at(x, z, a, w / 2, d / 2), at(x, z, a, w / 2, -d / 2), at(x, z, a, -w / 2, -d / 2)];

export function inside(x: number, z: number, pts: Pt[]) {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) r = !r;
  }
  return r;
}
const wet = (A: Area, x: number, z: number) => A.water.some((w) => inside(x, z, w)) && !A.islands.some((w) => inside(x, z, w));

/* ---------- shared materials ---------- */
type Facade = "glass" | "brick" | "condo";
function facade(kind: Facade, lit: boolean) {
  const r = makeRng(kind.length * 31);
  return canvasTex(256, 256, (c) => {
    c.fillStyle = lit ? "#000" : kind === "glass" ? "#dfe9f5" : "#ffffff";
    c.fillRect(0, 0, 256, 256);
    const n = kind === "brick" ? 4 : 8, cw = 256 / n;
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
      const on = r() < 0.42, warm = r.pick(["#ffd98a", "#fff1c1", "#ffc4e1", "#bfe9ff"]), v = r();
      if (lit && !on) continue;
      c.fillStyle = lit ? warm : kind === "glass" ? `hsl(210,45%,${48 + v * 22}%)` : kind === "condo" ? `hsl(205,40%,${55 + v * 15}%)` : `hsl(215,35%,${38 + v * 18}%)`;
      const px = kind === "glass" ? 2 : kind === "condo" ? 3 : 14, py = kind === "glass" ? 3 : kind === "condo" ? 7 : 12;
      c.fillRect(i * cw + px, j * cw + py, cw - px * 2, cw - py * 2);
      if (!lit) {
        c.fillStyle = "rgba(255,255,255,0.22)";
        c.fillRect(i * cw + px, j * cw + py, (cw - px * 2) / 2.5, cw - py * 2);
        if (kind === "brick") { c.fillStyle = "#e8e0d8"; c.fillRect(i * cw + px - 4, j * cw + cw - py, cw - px * 2 + 8, 5); }
      }
    }
  }, true);
}
const noiseTex = (base: string, spots: string[], n = 900, size = 3) => canvasTex(256, 256, (c) => {
  c.fillStyle = base; c.fillRect(0, 0, 256, 256);
  const r = makeRng(n);
  for (let i = 0; i < n; i += 1) { c.fillStyle = r.pick(spots); c.fillRect(r() * 256, r() * 256, size + r() * size, size + r() * size); }
}, true);

/** Ground layers share one height and are ordered with depth offsets. */
export const layered = <T extends THREE.Material>(m: T, n: number) => { m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -n * 4; return m; };
const groundMat = (n: number, map?: THREE.Texture) => layered(new THREE.MeshLambertMaterial({ map: map ?? null, vertexColors: true }), n);

// Style numbers come from scripts/map: [facade, colours].
const STYLES: [Facade, string[]][] = [
  ["glass", ["#9cc3e6", "#a8c8f0", "#a0d8d8", "#b9c9e8", "#c4d4f4"]],
  ["condo", ["#e8ecf6", "#d8e4f0", "#f0e6dc", "#dfe9e4", "#e6def2"]],
  ["brick", ["#d98a6e", "#c97a62", "#e0a583", "#d9b48f", "#b8735f", "#e6c7a1"]],
  ["condo", ["#d8d4cc", "#cfc8bd", "#e2ddd2"]],
  ["glass", ["#ffc94a"]], ["condo", ["#ffffff"]], ["glass", ["#4a4a5c"]], ["glass", ["#ff6b5e"]],
  ["brick", ["#c98f6a", "#d8b48a"]], ["glass", ["#a8dcff"]],
];

type Shared = ReturnType<typeof makeShared>;
let shared: Shared | null = null;
function makeShared() {
  const facades = Object.fromEntries((["glass", "brick", "condo"] as Facade[]).map((k) => [k, new THREE.MeshLambertMaterial({ map: facade(k, false), emissiveMap: facade(k, true), emissive: "#ffffff", emissiveIntensity: 0, vertexColors: true })])) as Record<Facade, THREE.MeshLambertMaterial>;
  const noise = noiseTex("#ffffff", ["#f1f1f1", "#e8e8e8", "#f8f8f8"], 1400, 4);
  const pave = canvasTex(128, 128, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#e2e2e2"; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); c.strokeRect(64, 64, 64, 64); }, true);
  const leaf = (hi: boolean) => {
    const b = new Batch();
    if (hi) { b.ball("#e8e8e8", 0, 4.2, 0, 2.3, 0.9, UNIT.ico); b.ball("#ffffff", 1.1, 5.2, 0.5, 1.6, 0.9, UNIT.ico0); b.ball("#ffffff", -1.2, 3.9, -0.6, 1.5, 0.9, UNIT.ico0); }
    else b.ball("#f0f0f0", 0, 4, 0, 2.5, 1.1, UNIT.ico0);
    return b.geometry();
  };
  const pine = (hi: boolean) => {
    const b = new Batch();
    if (hi) for (let i = 0; i < 3; i++) b.add(UNIT.lowCone, i % 2 ? "#ffffff" : "#e0e0e0", 0, 3.4 + i * 1.7, 0, 4.4 - i * 1.1, 3.2, 4.4 - i * 1.1);
    else b.add(UNIT.lowCone, "#f0f0f0", 0, 4.5, 0, 4.4, 7, 4.4);
    return b.geometry();
  };
  const walls = new Batch().box("#ffffff", 0, 0, 0, 1, 1, 1);
  const trim = new Batch();
  for (const s of [-1, 1]) {
    trim.box("#7a4a6b", 0, 0, s * 0.505, 0.2, 0.62, 0.02);
    for (const o of [-0.3, 0.3]) trim.box("#ffe6a8", o, 0.4, s * 0.505, 0.2, 0.3, 0.02);
    for (const o of [-0.2, 0.2]) trim.box("#ffe6a8", s * 0.505, 0.4, o, 0.02, 0.3, 0.2);
  }
  return {
    facades,
    base: groundMat(0, noise), pave: groundMat(0, pave), green: groundMat(1, noise), plaza: groundMat(1, pave),
    island: groundMat(3, noise), walk: groundMat(4, pave), road: groundMat(5, noise), mark: groundMat(6),
    leaf: leaf(true), leafLo: leaf(false), pine: pine(true), pineLo: pine(false),
    trunk: new Batch().cyl("#8a5f45", 0, 0, 0, 0.3, 3, UNIT.lowCyl).geometry(),
    walls: walls.geometry(), trim: trim.geometry(), roof: new Batch().add(UNIT.cone4, "#ffffff", 0, 0.5, 0, 1, 1, 1).geometry(),
    pole: new Batch().cyl("#3d3a5c", 0, 0, 0, 0.12, 5, UNIT.lowCyl).geometry(),
    bulb: new Batch().ball("#fff0c0", 0, 5.2, 0, 0.45, 1, UNIT.ico0).geometry(),
    trimMat: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffb860", emissiveIntensity: 0 }),
  };
}
export function setCityNight(n: number) {
  const S = (shared ??= makeShared());
  for (const m of Object.values(S.facades)) m.emissiveIntensity = n * 0.95;
  S.trimMat.emissiveIntensity = n * 0.8;
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P3 = new THREE.Vector3(), S3 = new THREE.Vector3();
function instanced<T>(geo: THREE.BufferGeometry, mat: THREE.Material, items: T[], f: (t: T, i: number) => [number, number, number, number, number, number, number, string?], shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((t, i) => {
    const [x, y, z, sx, sy, sz, ry, c] = f(t, i);
    m.setMatrixAt(i, M4.compose(P3.set(x, y, z), Q.setFromAxisAngle(UP, ry), S3.set(sx, sy, sz)));
    if (c) m.setColorAt(i, col.set(c));
  });
  m.castShadow = shadow; m.receiveShadow = true;
  m.computeBoundingSphere();
  m.matrixAutoUpdate = false;
  return m;
}

/* ---------- ground ---------- */
const GROUND: Record<GroundKind, string> = { park: "#86d070", wood: "#6fbb62", pitch: "#a6dc84", sand: "#f3dfae", plaza: "#f3e2d3" };

export function buildGround(A: Area, water: THREE.Material) {
  const S = (shared ??= makeShared());
  const g = new THREE.Group();
  const city = A.id === "downtown", V = A.view, F = 1200;
  const baseCol = city ? "#d6d0da" : "#7cc46a";
  const add = (q: Quads, m: THREE.Material) => { if (!q.empty) g.add(q.mesh(m)); };

  // Carry land and water on past the edges of the mapped area.
  const base = new Quads(city ? 6 : 14).color(baseCol);
  const sea = new Quads().color("#ffffff");
  base.rect(V);
  const outer = new Quads(14).color(city ? "#c9c6cf" : baseCol);
  const edge = (n: number, probe: (t: number) => Pt, span: (t0: number, t1: number) => Rect) => {
    let s = 0, cur = wet(A, ...probe(0.5 / n));
    for (let i = 1; i <= n; i++) {
      const w = i < n ? wet(A, ...probe((i + 0.5) / n)) : !cur;
      if (w !== cur) { (cur ? sea : outer).rect(span(s, i / n)); s = i / n; cur = w; }
    }
  };
  const X = (t: number) => V.minX + (V.maxX - V.minX) * t, Z = (t: number) => V.minZ + (V.maxZ - V.minZ) * t;
  const lo = (t: number, v: number) => (t === 0 ? v - F : v), hi = (t: number, v: number) => (t === 1 ? v + F : v);
  edge(120, (t) => [X(t), V.minZ + 1], (a, b) => ({ minX: lo(a, X(a)), maxX: hi(b, X(b)), minZ: V.minZ - F, maxZ: V.minZ }));
  edge(120, (t) => [X(t), V.maxZ - 1], (a, b) => ({ minX: lo(a, X(a)), maxX: hi(b, X(b)), minZ: V.maxZ, maxZ: V.maxZ + F }));
  edge(160, (t) => [V.minX + 1, Z(t)], (a, b) => ({ minX: V.minX - F, maxX: V.minX, minZ: Z(a), maxZ: Z(b) }));
  edge(160, (t) => [V.maxX - 1, Z(t)], (a, b) => ({ minX: V.maxX, maxX: V.maxX + F, minZ: Z(a), maxZ: Z(b) }));
  add(base, city ? S.pave : S.base);
  add(outer, S.base);

  const green = new Quads(12), plaza = new Quads(5);
  for (const s of A.ground) (s.kind === "plaza" ? plaza : green).color(GROUND[s.kind]).poly(s.pts, s.kind === "plaza" ? 0.01 : 0);
  add(green, S.green); add(plaza, S.plaza);

  for (const w of A.water) sea.poly(w);
  add(sea, water);
  const isl = new Quads(14).color("#7cc46a");
  for (const i of A.islands) isl.poly(i);
  add(isl, S.island);

  // Quays along the shore.
  const quay = new Quads().color(city ? "#b8b0a8" : "#d9c49a");
  const onEdge = (a: Pt, b: Pt) => (Math.abs(a[0] - b[0]) < 0.6 && (Math.abs(a[0] - V.minX) < 1 || Math.abs(a[0] - V.maxX) < 1)) || (Math.abs(a[1] - b[1]) < 0.6 && (Math.abs(a[1] - V.minZ) < 1 || Math.abs(a[1] - V.maxZ) < 1));
  for (const w of [...A.water, ...A.islands]) for (let i = 0; i < w.length; i++) {
    const a = w[i], b = w[(i + 1) % w.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.5 || onEdge(a, b)) continue;
    const nx = (-(b[1] - a[1]) / L) * 1.2, nz = ((b[0] - a[0]) / L) * 1.2, n = Math.ceil(L / 6);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, mx = a[0] + (b[0] - a[0]) * t, mz = a[1] + (b[1] - a[1]) * t;
      if (wet(A, mx + nx, mz + nz) === wet(A, mx - nx, mz - nz)) continue;
      if (A.piers.some((p) => inRect(p, mx, mz, 3))) continue;
      quay.box(mx, 0, mz, L / n + 0.3, city ? 0.3 : 0.2, 0.9, Math.atan2(b[1] - a[1], b[0] - a[0]));
    }
  }
  add(quay, solidMat);

  const walk = new Quads(5), road = new Quads(8);
  walk.color("#a89f9c");
  for (const r of A.rail) walk.line(r, 6);
  road.color("#8d8490");
  for (const r of A.rail) road.line(r, 3.4, 0.005);
  walk.color("#ece6ee");
  for (const r of [...A.roads].reverse()) {
    if (r.cls > 0) walk.line(r.pts, r.w + (city ? 3 : 2), 0.01);
    road.color(r.cls === 0 ? "#4c5064" : r.cls === 1 ? "#565a6e" : "#62667a").line(r.pts, r.w, 0.01 + (3 - r.cls) * 0.005);
  }
  add(walk, S.walk); add(road, S.road);

  const wood = new Quads();
  for (const d of A.docks) for (let i = 1; i < d.length; i++) {
    const [a, b] = [d[i - 1], d[i]];
    wood.color("#b98558").box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.25, 1.4, Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (const p of A.piers) {
    const cx = (p.minX + p.maxX) / 2, w = p.maxX - p.minX;
    wood.color("#b98558").box(cx, 0, (p.minZ + p.maxZ) / 2, w + 0.6, 0.06, p.maxZ - p.minZ);
    for (let z = p.minZ; z < p.maxZ; z += 1.2) wood.color("#9c6c45").rect({ minX: p.minX - 0.3, maxX: p.maxX + 0.3, minZ: z, maxZ: z + 0.12 }, 0.07);
    let z0 = p.minZ;
    while (z0 < p.maxZ && !wet(A, cx, z0)) z0 += 1;
    const len = p.maxZ - z0;
    for (const s of [-1, 1]) {
      const x = cx + s * (w / 2 + 0.2);
      wood.color("#ffffff").box(x, 1, z0 + len / 2, 0.15, 0.12, len);
      for (let z = z0; z <= p.maxZ; z += 4) wood.color("#8a5f3e").box(x, 0, z, 0.3, 1.1, 0.3);
    }
    wood.color("#ffffff").box(cx, 1, p.maxZ + 0.2, w + 0.6, 0.12, 0.15);
  }
  add(wood, solidMat);
  return g;
}

/* ---------- chunks ---------- */
/** A row of shop windows on every side of a block. */
function panes(q: Quads, b: Block, y: number, h: number) {
  const c = corners(b.x, b.z, b.w + 0.3, b.d + 0.3, b.a);
  for (let i = 0; i < 4; i++) {
    const A = c[i], B = c[(i + 1) % 4], n = Math.max(1, Math.floor((i % 2 ? b.d : b.w) / 3.2));
    const P = (t: number): Pt => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
    for (let k = 0; k < n; k++) q.wall(P((k + 0.15) / n), P((k + 0.85) / n), y, y + h);
  }
}
type Mark = { a: Pt; b: Pt; w: number; c: string };
export type Chunk = { x: number; z: number; far: THREE.Group; near: THREE.Group | null; build: () => THREE.Group };

const LEAF = ["#5cb862", "#f29a3e", "#34976f", "#ffa8cc"];
const HOUSE = ["#f2d7b6", "#e8b8a0", "#cfe0ee", "#f4e8c8", "#d8e8c8", "#e6cfe0", "#d99a80"];
const ROOF = ["#8c5a6b", "#5d6d8c", "#a0524a", "#6b7f6a"];
const hash = (x: number, z: number) => Math.abs(Math.floor(x * 73.1 + z * 191.7)) % 9973;

function markings(A: Area): Mark[] {
  const out: Mark[] = [];
  const segs = A.roads.flatMap((r, ri) => r.pts.slice(1).map((b, i) => ({ a: r.pts[i], b, r: r.w / 2 + 1, ri })));
  const crossing = (x: number, z: number, ri: number) => segs.some((s) => {
    if (s.ri === ri) return false;
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1];
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) < s.r;
  });
  const each = (pts: Pt[], step: number, f: (x: number, z: number, dx: number, dz: number) => void) => {
    let carry = step / 2;
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) || 1, dx = (pts[i][0] - pts[i - 1][0]) / L, dz = (pts[i][1] - pts[i - 1][1]) / L;
      for (; carry < L; carry += step) f(pts[i - 1][0] + dx * carry, pts[i - 1][1] + dz * carry, dx, dz);
      carry -= L;
    }
  };
  const dash = (x: number, z: number, dx: number, dz: number, off: number, len: number, w: number, c: string) => {
    const cx = x - dz * off, cz = z + dx * off;
    out.push({ a: [cx - (dx * len) / 2, cz - (dz * len) / 2], b: [cx + (dx * len) / 2, cz + (dz * len) / 2], w, c });
  };
  A.roads.forEach((r, ri) => {
    if (r.cls > 2) return;
    each(r.pts, 6, (x, z, dx, dz) => {
      if (!inRect(A.bounds, x, z, 20) || crossing(x, z, ri)) return;
      dash(x, z, dx, dz, 0, 3, 0.25, "#ffd23f");
      if (r.cls === 0) for (const s of [-1, 1]) { dash(x, z, dx, dz, s * r.w * 0.25, 3, 0.22, "#f4f4f4"); dash(x, z, dx, dz, s * (r.w / 2 - 0.5), 6, 0.22, "#f4f4f4"); }
    });
  });
  for (const l of A.rail) each(l, 2, (x, z, dx, dz) => {
    if (!inRect(A.bounds, x, z, 20) || crossing(x, z, -1)) return;
    dash(x, z, -dz, dx, 0, 2.6, 0.4, "#6e5a50");
    for (const s of [-0.8, 0.8]) dash(x, z, dx, dz, s, 2.02, 0.16, "#d8d8e0");
  });
  for (const l of A.trams) each(l, 4, (x, z, dx, dz) => { for (const s of [-2.5, -1.1, 1.1, 2.5]) dash(x, z, dx, dz, s, 4.02, 0.14, "#a9adbf"); });
  return out;
}

export function buildChunks(A: Area, root: THREE.Group): Chunk[] {
  const S = (shared ??= makeShared());
  type Bin = { blocks: Block[]; houses: Block[]; trees: Tree[]; lamps: Pt[]; marks: Mark[]; cx: number; cz: number };
  const bins = new Map<string, Bin>();
  const bin = (x: number, z: number) => {
    const i = Math.floor(x / CHUNK), j = Math.floor(z / CHUNK), k = `${i},${j}`;
    let b = bins.get(k);
    if (!b) bins.set(k, (b = { blocks: [], houses: [], trees: [], lamps: [], marks: [], cx: (i + 0.5) * CHUNK, cz: (j + 0.5) * CHUNK }));
    return b;
  };
  A.blocks.forEach((b) => bin(b.x, b.z).blocks.push(b));
  A.houses.forEach((b) => bin(b.x, b.z).houses.push(b));
  A.trees.forEach((t) => bin(t.x, t.z).trees.push(t));
  A.lamps.forEach((l) => bin(l[0], l[1]).lamps.push(l));
  markings(A).forEach((m) => bin(m.a[0], m.a[1]).marks.push(m));
  const look = (b: Block) => { const [f, cs] = STYLES[b.style] ?? STYLES[3]; return { f, c: cs[hash(b.x, b.z) % cs.length] }; };
  const treeAt = (t: Tree): [number, number, number, number, number, number, number, string] => [t.x, 0, t.z, t.s, t.s, t.s, t.x, LEAF[t.kind] ?? LEAF[0]];
  const wallAt = (b: Block): [number, number, number, number, number, number, number, string] => [b.x, 0, b.z, b.w, b.h, b.d, -b.a, HOUSE[hash(b.x, b.z) % HOUSE.length]];
  const roofAt = (b: Block): [number, number, number, number, number, number, number, string] => [b.x, b.h, b.z, b.w + 0.8, 2.4, b.d + 0.8, -b.a, ROOF[hash(b.z, b.x) % ROOF.length]];

  return [...bins.values()].map((B) => {
    const leafy = B.trees.filter((t) => t.kind !== 2), pines = B.trees.filter((t) => t.kind === 2);
    const houses = (g: THREE.Group, shadow: boolean) => { if (B.houses.length) g.add(instanced(S.walls, solidMat, B.houses, wallAt, shadow), instanced(S.roof, solidMat, B.houses, roofAt, shadow)); };

    // Distant version: bare boxes in one draw call and simple trees.
    const far = new THREE.Group();
    const lo = new Quads();
    for (const b of B.blocks) {
      const { f, c } = look(b);
      lo.color(c).box(b.x, 0, b.z, b.w, b.h, b.d, b.a, f === "brick" ? 24 : 20, 0.85);
    }
    if (!lo.empty) far.add(lo.mesh(S.facades.glass));
    houses(far, false);
    if (leafy.length) far.add(instanced(S.leafLo, solidMat, leafy, treeAt, false));
    if (pines.length) far.add(instanced(S.pineLo, solidMat, pines, treeAt, false));
    root.add(far);

    const build = () => {
      const g = new THREE.Group();
      const F: Record<Facade, Quads> = { glass: new Quads(), brick: new Quads(), condo: new Quads() };
      const solid = new Quads(), glow = new Quads(), mark = new Quads();
      for (const b of B.blocks) {
        const { f, c } = look(b), r = makeRng(hash(b.x, b.z));
        const { x, z, w, d, h, a } = b;
        const tall = f !== "brick";
        F[f].color(c).box(x, 0, z, w, h, d, a, tall ? 20 : 12, 0.85);
        solid.color(tall ? "#eef1f7" : "#fff4e6").box(x, h - 0.2, z, w + 0.4, 0.6, d + 0.4, a);
        if (tall && h > 24) {
          solid.color("#4a5470").box(x, 0, z, w + 0.2, 3.4, d + 0.2, a);
          solid.color("#eef1f7").box(x, 3.3, z, w + 0.8, 0.35, d + 0.8, a);
          panes(glow.color("#a9c8e0"), b, 0.5, 2.4);
          if (f === "condo") for (let y = 9; y < h - 3; y += 9) solid.color("#ffffff").box(x, y, z, w + 0.7, 0.3, d + 0.7, a);
          solid.color(c).box(x, h, z, w * 0.55, 2.5, d * 0.55, a);
          if (r() < 0.35) glow.color(r.pick(RAINBOW)).box(x, h + 1.6, z, w * 0.55 + 0.15, 0.5, d * 0.55 + 0.15, a);
        } else {
          const awn = r.pick(RAINBOW);
          solid.color("#5a4a5e").box(x, 0, z, w + 0.08, 2.9, d + 0.08, a);
          panes(glow.color("#e8d2b0"), b, 0.7, 1.9);
          solid.color(awn);
          for (const s of [-1, 1]) {
            const p = at(x, z, a, 0, s * (d / 2 + 0.5)), q = at(x, z, a, s * (w / 2 + 0.5), 0);
            solid.box(p[0], 2.9, p[1], w * 0.8, 0.25, 1.1, a).box(q[0], 2.9, q[1], 1.1, 0.25, d * 0.8, a);
          }
          const p = at(x, z, a, w * 0.2, 0);
          solid.color("#8d8496").box(p[0], h, p[1], 1.8, 1.4, 1.8, a);
        }
      }
      for (const k of Object.keys(F) as Facade[]) if (!F[k].empty) g.add(F[k].mesh(S.facades[k], true));
      if (!solid.empty) g.add(solid.mesh(solidMat, true));
      if (!glow.empty) g.add(glow.mesh(glowMat));
      for (const m of B.marks) mark.color(m.c).strip(m.a, m.b, m.w, 0.03);
      if (!mark.empty) g.add(mark.mesh(S.mark));
      houses(g, true);
      if (B.houses.length) g.add(instanced(S.trim, S.trimMat, B.houses, (b) => [b.x, 0, b.z, b.w, b.h, b.d, -b.a], false));
      if (B.trees.length) g.add(instanced(S.trunk, solidMat, B.trees, (t) => [t.x, 0, t.z, t.s, t.s, t.s, 0]));
      if (leafy.length) g.add(instanced(S.leaf, solidMat, leafy, treeAt));
      if (pines.length) g.add(instanced(S.pine, solidMat, pines, treeAt));
      if (B.lamps.length) g.add(instanced(S.pole, solidMat, B.lamps, ([x, z]) => [x, 0, z, 1, 1, 1, 0], false), instanced(S.bulb, glowMat, B.lamps, ([x, z]) => [x, 0, z, 1, 1, 1, 0], false));
      root.add(g);
      return g;
    };
    return { x: B.cx, z: B.cz, far, near: null, build };
  });
}

/** Show detailed chunks near the focus, building at most `budget` new ones per call. */
export function streamChunks(chunks: Chunk[], x: number, z: number, nearR: number, farR: number, budget: number) {
  for (const c of chunks) {
    const d = Math.hypot(Math.max(0, Math.abs(c.x - x) - CHUNK / 2), Math.max(0, Math.abs(c.z - z) - CHUNK / 2));
    const want = d < nearR + (c.near?.visible ? 12 : 0);
    if (want && !c.near && budget > 0) { c.near = c.build(); budget--; }
    const on = want && !!c.near;
    if (c.near) c.near.visible = on;
    c.far.visible = !on && d < farR;
  }
}
