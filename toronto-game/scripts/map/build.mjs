// Builds the compact game map from the raw extracts in the cache directory.
// Usage: node scripts/map/build.mjs [cacheDir] [outFile]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { AREAS, REGION_BOX } from "./config.mjs";
import { clip, extract, load, overlaps, rings } from "./extract.mjs";
import { area, bbox, centroid, clipLine, dist, inside, join, length, obb, rectRing, segDist, simplify, simplifyRing } from "./geo.mjs";
import { LAYOUT } from "./layout.mjs";

const [dir = ".map-cache", outFile = "public/map-data.json"] = process.argv.slice(2);
const ROAD_W = [10, 7, 6, 5, 3.5];
const GROUND = ["park", "wood", "pitch", "sand", "plaza"];

let seed = 416;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const q = (v) => Math.round(v * 2); // half-unit integers
const flat = (pts) => pts.flatMap(([x, z]) => [q(x), q(z)]);
const r1 = (v) => Math.round(v * 10) / 10;

/** One-unit occupancy grid used while laying things out. */
class Grid {
  constructor(b) { this.b = b; this.w = b[2] - b[0]; this.h = b[3] - b[1]; this.c = new Uint8Array(this.w * this.h); }
  i(x, z) { const u = Math.floor(x - this.b[0]), v = Math.floor(z - this.b[1]); return u < 0 || v < 0 || u >= this.w || v >= this.h ? -1 : v * this.w + u; }
  get(x, z) { const i = this.i(x, z); return i < 0 ? 255 : this.c[i]; }
  each(bb, f) { for (let z = Math.max(this.b[1], Math.floor(bb[1])); z < Math.min(this.b[3], bb[3]); z++) for (let x = Math.max(this.b[0], Math.floor(bb[0])); x < Math.min(this.b[2], bb[2]); x++) f(x + 0.5, z + 0.5, this.i(x, z)); }
  poly(r, v, keep = 0) { this.each(bbox(r), (x, z, i) => { if (!(this.c[i] & keep) && inside([x, z], r)) this.c[i] = v; }); }
  line(l, rad, v, keep = 0) { for (let k = 1; k < l.length; k++) { const bb = bbox([l[k - 1], l[k]]); this.each([bb[0] - rad, bb[1] - rad, bb[2] + rad, bb[3] + rad], (x, z, i) => { if (!(this.c[i] & keep) && segDist([x, z], l[k - 1], l[k]) < rad) this.c[i] = v; }); } }
}
const WATER = 1, ROAD = 2, KEEP = 4, BLD = 8, GREEN = 16, RAIL = 32;
const rectPts = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]];
const propRect = ([, x, z, t, w, d]) => { const [W, D] = t % 2 ? [d, w] : [w, d]; return [x - W / 2, z - D / 2, x + W / 2, z + D / 2]; };
const samples = (o, step = 1) => {
  const c = Math.cos(o.a), s = Math.sin(o.a), out = [];
  const nu = Math.max(1, Math.ceil(o.w / step)), nv = Math.max(1, Math.ceil(o.d / step));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = (i / nu - 0.5) * o.w, v = (j / nv - 0.5) * o.d; out.push([o.c[0] + u * c - v * s, o.c[1] + u * s + v * c, u, v]); }
  return out;
};
const shift = (o, u, v) => [o.c[0] + u * Math.cos(o.a) - v * Math.sin(o.a), o.c[1] + u * Math.sin(o.a) + v * Math.cos(o.a)];
/** Trim a rectangle until it is clear of blocked cells. */
function fit(o, g, mask, min) {
  o = { ...o };
  for (let n = 0; n < 60; n++) {
    if (o.w < min || o.d < min) return null;
    const hits = samples(o).filter(([x, z]) => g.get(x, z) & mask);
    if (!hits.length) return o;
    const mu = hits.reduce((s, h) => s + h[2], 0) / hits.length, mv = hits.reduce((s, h) => s + h[3], 0) / hits.length;
    const st = 0.75;
    if (Math.abs(mu) / o.w >= Math.abs(mv) / o.d) { const k = mu >= 0 ? -1 : 1; o.c = shift(o, (k * st) / 2, 0); o.w -= st; }
    else { const k = mv >= 0 ? -1 : 1; o.c = shift(o, 0, (k * st) / 2); o.d -= st; }
  }
  return null;
}
const norm = (o) => { // keep angle in [-45, 45) degrees
  let { a, w, d } = o;
  while (a >= Math.PI / 4) { a -= Math.PI / 2; [w, d] = [d, w]; }
  while (a < -Math.PI / 4) { a += Math.PI / 2; [w, d] = [d, w]; }
  if (Math.abs(a) < 0.06) a = 0;
  return { c: o.c, w, d, a };
};
const along = (l, step, f) => {
  let carry = step / 2;
  for (let i = 1; i < l.length; i++) {
    const L = dist(l[i - 1], l[i]); if (!L) continue;
    const dx = (l[i][0] - l[i - 1][0]) / L, dz = (l[i][1] - l[i - 1][1]) / L;
    for (; carry < L; carry += step) f([l[i - 1][0] + dx * carry, l[i - 1][1] + dz * carry], [dx, dz]);
    carry -= L;
  }
};
const nearestOn = (p, lines) => {
  let best = p, bd = Infinity;
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1], dx = l[i][0] - ax, dz = l[i][1] - az;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1)));
    const c = [ax + dx * t, az + dz * t], d = dist(p, c);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
};

function buildArea(a) {
  const L = LAYOUT[a.id], B = a.bounds, city = a.id === "downtown";
  const M = 90, view = [B[0] - M, B[1] - M, B[2] + M, B[3] + (city ? 420 : M + 60)];
  const X = extract(a, dir, view);
  const inBand = (z) => { // is this compressed z inside a shortened band?
    let cut = 0;
    for (const [z0, z1, k] of a.squeeze ?? []) { const s = z0 - cut, e = s + (z1 - z0) * k; if (z > s - 1 && z < e + 3) return true; cut += (z1 - z0) * (1 - k); }
    return false;
  };

  /* roads */
  let roads = X.roads.filter((r) => {
    if (r.cls === 4) return false;
    if (city && r.cls === 3 && (!r.name || length(r.pts) < 70)) return false;
    if (!city && r.cls === 3 && length(r.pts) < 14) return false;
    if (r.cls >= 2 && r.pts.filter((p) => inBand(p[1])).length > r.pts.length / 2) return false;
    return true;
  });
  // Merge the two carriageways of divided roads.
  roads.sort((p, r) => p.cls - r.cls || length(r.pts) - length(p.pts));
  const kept = [];
  for (const r of roads) {
    let n = 0, dup = 0;
    const near = kept.filter((k) => (k.name === r.name && r.name) || (k.cls === 0 && r.cls <= 1) || (k.cls === r.cls && r.cls <= 1));
    along(r.pts, 3, (p) => { n++; if (near.some((k) => dist(p, nearestOn(p, [k.pts])) < (k.name === r.name ? 9 : 6))) dup++; });
    if (n && dup / n > 0.6) continue;
    kept.push(r);
  }
  roads = kept.flatMap((r) => (L.cut?.[r.name] ? clipLine(r.pts, L.cut[r.name]).map((pts) => ({ ...r, pts })) : [r]));
  const rail = [];
  for (const l of X.rail.sort((p, r) => length(r) - length(p))) {
    const mid = l[l.length >> 1];
    if (rail.length < (city ? 3 : 1) && !rail.some((k) => dist(mid, nearestOn(mid, [k])) < 3.5) && length(l) > 100) rail.push(l);
  }

  const g = new Grid(view);
  const water = X.water.filter((w) => Math.abs(area(w)) > 80);
  water.forEach((w) => g.poly(w, WATER));
  X.islands.forEach((w) => g.poly(w, 0));
  let ground = X.ground.filter((s) => !L.drop.includes(s.id) && !inBand(centroid(s.ring)[1]) && (city || s.kind !== "plaza") && Math.abs(area(s.ring)) > 16);
  ground.sort((p, r) => GROUND.indexOf(p.kind) - GROUND.indexOf(r.kind));
  for (const s of ground) if (s.kind !== "plaza") g.poly(s.ring, GREEN, WATER);
  rail.forEach((l) => g.line(l, 4, RAIL, WATER));
  roads.forEach((r) => g.line(r.pts, ROAD_W[r.cls] / 2 + (city ? 1 : 1.5), ROAD, WATER));

  const piers = L.piers ?? [];
  for (const c of L.clear) {
    g.poly(rectPts(c), KEEP, WATER | ROAD);
    if (c[4]) ground.push({ kind: c[4], ring: rectPts(c) });
  }
  for (const p of L.props) { const r = propRect(p); g.poly(rectPts([r[0] - 2, r[1] - 2, r[2] + 2, r[3] + 2]), KEEP, WATER); }
  const spots = Object.values(L.spots ?? {});
  const pois = [...Object.values(L.at), ...spots];
  for (const p of pois) g.line([p, [p[0] + 0.01, p[1]]], 5, KEEP, WATER);
  for (const s of spots) {
    const from = [s[0], s[1]], to = [s[2], s[3]], d = dist(from, to);
    g.line([[from[0] - ((to[0] - from[0]) / d) * 8, from[1] - ((to[1] - from[1]) / d) * 8], to], 5, KEEP, WATER);
  }
  for (const w of L.walks) g.line([[w[0], w[1]], [w[2], w[3]]], 2, KEEP, WATER | ROAD);
  const drops = L.drop.filter((id) => X.byId.has(id)).map((id) => X.shape(id)).filter(Boolean);

  /* buildings */
  const styled = Object.entries(L.styles).filter(([id]) => X.byId.has(+id)).map(([id, st]) => ({ ring: X.shape(+id), st })).filter((s) => s.ring);
  const src = (city ? load(dir, "massing") : load(dir, `overture-${a.id}`)).map((b) => ({ ring: b.ring.slice(0, -1).map((p) => X.P(p[0], p[1])), h: b.h || (b.lv ? b.lv * 3.4 : 0) })).filter((b) => b.ring.length >= 3);
  const blds = [], houses = [];
  const cands = [];
  for (const b of src) {
    const c = centroid(b.ring);
    if (c[0] < view[0] + 10 || c[0] > view[2] - 10 || c[1] < view[1] + 10 || c[1] > B[3] + 60 || inBand(c[1])) continue;
    const A = Math.abs(area(b.ring));
    if (A < (city ? 8 : 3)) continue;
    if (drops.some((d) => inside(c, d))) continue;
    const play = c[0] > B[0] && c[0] < B[2] && c[1] > B[1] && c[1] < B[3];
    if (!play && (city ? b.h < 30 : A < 6)) continue;
    cands.push({ ...b, c, A, play });
  }
  const gameH = (m) => (city ? Math.min(80, 4 + 0.25 * m) : Math.min(16, 3.2 + 0.3 * m));
  cands.sort((p, r) => (city ? r.h * Math.sqrt(r.A) - p.h * Math.sqrt(p.A) : r.A - p.A));
  const mask = WATER | ROAD | KEEP | BLD | RAIL;
  const addBox = (o, h, st) => {
    blds.push({ o, h, st });
    g.poly(rectRing({ ...o, w: o.w + (city ? -1 : 2), d: o.d + (city ? -1 : 2) }), BLD, WATER | ROAD);
  };
  for (const b of cands) {
    const st = styled.find((s) => inside(b.c, s.ring))?.st;
    let o = norm(obb(b.ring));
    const fill = b.A / (o.w * o.d);
    const m = b.h || (b.A > 40 ? 8 : 6.5);
    if (!city && b.A < 22 && m < 14) { // a house
      const w = Math.max(4.5, Math.min(6.5, o.w * 1.3)), d = Math.max(4.5, Math.min(6.5, o.d * 1.3));
      const ho = { c: o.c, w, d, a: o.a };
      if (samples({ ...ho, w: w + 2.5, d: d + 2.5 }, 1.5).some(([x, z]) => g.get(x, z) & (mask | GREEN))) continue;
      houses.push({ ...ho, h: Math.max(3.2, Math.min(5, m * 0.6)) });
      g.poly(rectRing(ho), BLD);
      continue;
    }
    const style = st ?? (city ? (m > 90 ? (rnd() < 0.6 ? 0 : 1) : m > 35 ? (rnd() < 0.6 ? 1 : 0) : 2) : m > 14 ? 1 : rnd() < 0.7 ? 2 : 3);
    const min = city ? 4 : 4.5;
    if (!city) o = { ...o, w: Math.min(o.w, 22), d: Math.min(o.d, 22) };
    if (fill > 0.7 || !city || m > 50) {
      if (fill < 0.7) { const k = Math.sqrt(Math.max(0.5, fill)); o = { ...o, w: o.w * k, d: o.d * k }; }
      const f = fit(o, g, mask, min);
      if (f && f.w * f.d >= o.w * o.d * (m > 50 ? 0.3 : 0.45)) { addBox(f, gameH(m), style); continue; }
      if (!city) continue;
    }
    // Irregular or obstructed footprints are covered with a few smaller boxes.
    const nu = Math.max(1, Math.round(o.w / 9)), nv = Math.max(1, Math.round(o.d / 9));
    if (nu * nv < 2) { const f = fit({ ...o, w: o.w * 0.85, d: o.d * 0.85 }, g, mask, min); if (f) addBox(f, gameH(m), style); continue; }
    const cw = o.w / nu, cd = o.d / nv, parts = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const c = shift(o, (i + 0.5) * cw - o.w / 2, (j + 0.5) * cd - o.d / 2);
      if (!inside(c, b.ring)) continue;
      const f = fit({ c, w: cw, d: cd, a: o.a }, g, mask, min);
      if (f) parts.push(f);
    }
    parts.forEach((f) => addBox(f, gameH(m), style));
  }
  // Backfill downtown blocks whose footprints were too fragmented to survive.
  if (city) for (let z = B[1] + 4; z < B[3]; z += 8) for (let x = B[0] + 4; x < B[2]; x += 8) {
    if (g.get(x, z) || drops.some((d) => inside([x, z], d))) continue;
    const hit = cands.find((b) => b.play && Math.abs(b.c[0] - x) < 30 && Math.abs(b.c[1] - z) < 30 && inside([x, z], b.ring));
    if (!hit) continue;
    const f = fit({ c: [x, z], w: 8, d: 8, a: 0 }, g, mask | GREEN, 5);
    if (f) addBox(f, gameH(Math.min(hit.h, 40)), hit.h > 35 ? 1 : 2);
  }
  // Fill gaps in suburban mapping with houses along residential streets.
  if (!city) for (const r of roads) {
    // Shopfronts along the main street through the old town.
    if (r.cls === 1 && L.main && r.name.startsWith(L.main[0])) along(r.pts, 8, (p, [dx, dz]) => {
      if (p[1] < L.main[1] || p[1] > L.main[2]) return;
      for (const s of [-1, 1]) {
        const off = ROAD_W[r.cls] / 2 + 5.5, o = norm({ c: [p[0] - dz * off * s, p[1] + dx * off * s], w: 7.5, d: 7, a: Math.atan2(dz, dx) });
        const f = fit(o, g, mask | GREEN, 4.5);
        if (f) { blds.push({ o: f, h: 5.5 + rnd() * 3, st: 2 }); g.poly(rectRing(f), BLD); }
      }
    });
  }
  if (!city) for (const r of roads) {
    if (r.cls < 2) continue;
    along(r.pts, 8.5, (p, [dx, dz]) => {
      for (const s of [-1, 1]) {
        const off = ROAD_W[r.cls] / 2 + 6;
        const c = [p[0] - dz * off * s, p[1] + dx * off * s];
        if (inBand(c[1]) || c[0] < B[0] - 40 || c[0] > B[2] + 40 || c[1] < B[1] - 40 || c[1] > B[3] + 20) continue;
        const ho = norm({ c, w: 5.5, d: 5, a: Math.atan2(dz, dx) });
        if (samples({ ...ho, w: 9, d: 9 }, 1.5).some(([x, z]) => g.get(x, z) & (WATER | KEEP | BLD | GREEN | RAIL))) continue;
        if (samples({ ...ho, w: 7, d: 7 }, 1.5).some(([x, z]) => g.get(x, z) & ROAD)) continue;
        houses.push({ ...ho, h: 3.4 + rnd() * 1.2 });
        g.poly(rectRing(ho), BLD);
      }
    });
  }

  /* reachability */
  const solid = new Grid(B);
  solid.each(B, (x, z, i) => { if (g.get(x, z) & (WATER | BLD)) solid.c[i] = 1; });
  for (const r of roads) solid.line(r.pts, ROAD_W[r.cls] / 2, 0);
  for (const p of piers) solid.poly(rectPts(p), 0);
  for (const p of L.props) if (p[6] > 0) solid.poly(rectPts(propRect(p)), 1);
  const reach = new Uint8Array(solid.c.length);
  const st0 = L.at.station, stack = [solid.i(st0[0], st0[1])];
  if (solid.c[stack[0]]) throw new Error(`${a.id}: station is blocked`);
  reach[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), u = i % solid.w;
    for (const j of [u > 0 ? i - 1 : -1, u < solid.w - 1 ? i + 1 : -1, i - solid.w, i + solid.w]) if (j >= 0 && j < reach.length && !reach[j] && !solid.c[j]) { reach[j] = 1; stack.push(j); }
  }
  const open = (x, z, r = 2) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const k = solid.i(x + i, z + j); if (k < 0 || !reach[k]) return false; } return true; };
  const snap = (p, r = 2, what = "") => {
    for (let d = 0; d < 30; d += 0.5) for (let k = 0; k < (d ? 24 : 1); k++) {
      const x = p[0] + Math.cos((k / 24) * 6.283) * d, z = p[1] + Math.sin((k / 24) * 6.283) * d;
      if (open(x, z, r)) { if (d > 3) console.warn(`  ${a.id}: moved ${what} by ${d}`); return [r1(x), r1(z)]; }
    }
    throw new Error(`${a.id}: no open ground near ${what} ${p}`);
  };
  const at = Object.fromEntries(Object.entries(L.at).map(([k, p]) => [k, [...snap(p, 1, k), ...(p.length > 2 ? [r1(p[2] * 100) / 100] : [])]]));
  const spotOut = Object.fromEntries(Object.entries(L.spots ?? {}).map(([k, s]) => [k, [...snap(s, 1, k), s[2], s[3], s[4]]]));
  const drivable = roads.filter((r) => r.cls <= 2).map((r) => r.pts);
  const races = Object.fromEntries(Object.entries(L.races ?? {}).map(([k, gs]) => [k, gs.map((p) => snap(nearestOn(p, drivable), 2, k))]));
  // Walking distance along each course, so the game can set fair time limits without searching at startup.
  const steps = (from, to) => {
    const d = new Int32Array(solid.c.length).fill(-1), q0 = [solid.i(from[0], from[1])], end = solid.i(to[0], to[1]);
    d[q0[0]] = 0;
    for (let h = 0; h < q0.length; h++) {
      const i = q0[h], u = i % solid.w;
      if (i === end) return d[i];
      for (const j of [u > 0 ? i - 1 : -1, u < solid.w - 1 ? i + 1 : -1, i - solid.w, i + solid.w]) if (j >= 0 && j < d.length && d[j] < 0 && !solid.c[j]) { d[j] = d[i] + 1; q0.push(j); }
    }
    throw new Error(`unreachable gate ${to}`);
  };
  const raceLen = Object.fromEntries(Object.entries(races).map(([k, gs]) => [k, gs.reduce((s, p, i) => s + steps(i ? gs[i - 1] : at.racer, p), 0)]));

  // Sparks: spread out with farthest-point sampling over reachable ground.
  const pool = [];
  for (let z = B[1] + 8; z < B[3] - 8; z += 6) for (let x = B[0] + 8; x < B[2] - 8; x += 6) if (open(x, z, 2) && !(g.get(x, z) & RAIL) && !inBand(z)) pool.push([x + 0.5, z + 0.5]);
  const sparks = [];
  const edge = (p) => Math.min(p[0] - B[0], B[2] - p[0], p[1] - B[1], B[3] - p[1]) * 1.5;
  const far = pool.map((p) => Math.min(edge(p), ...pois.map((o) => dist(p, o))) + rnd() * 8);
  for (let n = 0; n < L.sparks; n++) {
    let bi = 0; far.forEach((f, i) => { if (f > far[bi]) bi = i; });
    sparks.push(pool[bi]);
    pool.forEach((p, i) => { far[i] = Math.min(far[i], dist(p, pool[bi])); });
  }

  /* trees and lamps */
  const trees = [], lamps = [];
  const treeOk = (x, z) => !(g.get(x, z) & (mask)) && !pois.some((p) => dist(p, [x, z]) < 7) && !sparks.some((p) => dist(p, [x, z]) < 4) && !trees.some((t) => Math.abs(t[0] - x) < 5 && Math.abs(t[1] - z) < 5);
  const addTree = (x, z, kinds) => { if (treeOk(x, z) && treeOk(x + 1.5, z + 1.5) ) trees.push([x, z, kinds[Math.floor(rnd() * kinds.length)]]); };
  for (const s of ground) {
    if (s.kind !== "park" && s.kind !== "wood") continue;
    if (city && trees.length > 160) break;
    const bb = bbox(s.ring), n = Math.min(60, Math.ceil(Math.abs(area(s.ring)) / (s.kind === "wood" ? 40 : 90)));
    for (let i = 0; i < n * 2; i++) { const x = bb[0] + rnd() * (bb[2] - bb[0]), z = bb[1] + rnd() * (bb[3] - bb[1]); if (inside([x, z], s.ring)) addTree(x, z, s.kind === "wood" ? [0, 2, 2] : [0, 0, 1, 3]); }
  }
  for (const r of roads) {
    if (r.cls === 0) continue;
    let k = 0;
    along(r.pts, r.cls <= 2 ? 22 : 30, (p, [dx, dz]) => {
      const s = k++ % 2 ? 1 : -1, off = ROAD_W[r.cls] / 2 + 0.8;
      const x = p[0] - dz * off * s, z = p[1] + dx * off * s;
      if (x > B[0] && x < B[2] && z > B[1] && z < B[3] && !(g.get(x, z) & (WATER | BLD | RAIL)) && !pois.some((o) => dist(o, [x, z]) < 4) && !roads.some((o) => o !== r && dist([x, z], nearestOn([x, z], [o.pts])) < ROAD_W[o.cls] / 2 + 1)) lamps.push([x, z]);
    });
    if (!city || r.cls === 1) along(r.pts, city ? 16 : 13, (p, [dx, dz]) => {
      const s = rnd() < 0.5 ? 1 : -1, off = ROAD_W[r.cls] / 2 + 3.2;
      const x = p[0] - dz * off * s, z = p[1] + dx * off * s;
      if (x > B[0] - 30 && x < B[2] + 30 && z > B[1] - 30 && z < B[3]) addTree(x, z, [0, 0, 1, 3]);
    });
  }
  if (!city) for (let i = 0; i < 1500 && trees.length < 320; i++) addTree(B[0] - 50 + rnd() * (B[2] - B[0] + 100), B[1] - 50 + rnd() * (B[3] - B[1] + 60), [0, 1, 2]);

  const route = (name) => { const r = roads.filter((o) => o.name === name).sort((p, o) => length(o.pts) - length(p.pts))[0]; if (!r) throw new Error(`no road ${name}`); return flat(r.pts); };
  const names = [""];
  const ni = (n) => { let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
  const walks = L.walks.filter((w) => { for (let t = 0; t <= 1; t += 0.05) if (!open(w[0] + (w[2] - w[0]) * t, w[1] + (w[3] - w[1]) * t, 0)) { console.warn(`  ${a.id}: dropped walk ${w}`); return false; } return true; });

  console.log(a.id, { roads: roads.length, blds: blds.length, houses: houses.length, trees: trees.length, lamps: lamps.length, ground: ground.length, water: water.length });
  return {
    id: a.id, bounds: B, view, offset: a.offset, scale: a.scale, names,
    roads: roads.map((r) => [r.cls, ni(r.name), ...flat(r.pts)]),
    rail: rail.map(flat),
    ground: ground.map((s) => [GROUND.indexOf(s.kind), ...flat(s.ring)]),
    water: water.map(flat),
    islands: X.islands.filter((i) => Math.abs(area(i)) > 400).map((i) => flat(simplifyRing(i, 3))),
    docks: X.piers.filter((l) => length(l) > 8 && dist(l[0], l.at(-1)) > 8).map((l) => flat([l[0], l.at(-1)])),
    piers,
    // x, z, w, d (half units), angle (centiradians), height (half units), style
    blds: blds.flatMap(({ o, h, st }) => [q(o.c[0]), q(o.c[1]), q(o.w), q(o.d), Math.round(o.a * 100), q(h), st]),
    houses: houses.flatMap((o) => [q(o.c[0]), q(o.c[1]), q(o.w), q(o.d), Math.round(o.a * 100), q(o.h)]),
    trees: trees.flatMap(([x, z, k]) => [Math.round(x), Math.round(z), k]),
    lamps: lamps.flatMap(([x, z]) => [Math.round(x), Math.round(z)]),
    props: L.props, at, spots: spotOut, races, raceLen, sparks,
    traffic: L.traffic.map(route), trams: (L.trams ?? []).map(route),
    walks, boats: L.boats, hoods: L.hoods, labels: L.labels,
  };
}

/* ---------- regional overview, in units of 100 m ---------- */
function buildRegion() {
  const [S, W, N, E] = REGION_BOX, kx = 1113.2 * Math.cos((43.77 * Math.PI) / 180);
  const P = (lat, lon) => [(lon - W) * kx, (N - lat) * 1105.74];
  const [w, h] = P(S, E), box = [0, 0, w, h];
  const enc = (l) => l.flatMap(([x, z]) => [Math.round(x), Math.round(z)]);
  const els = load(dir, "region").elements;
  const line = (geo) => geo.filter(Boolean).map((p) => P(p.lat, p.lon));
  const dedupe = (lines) => {
    const out = [];
    for (const l of join(lines, 0.05).flatMap((l) => clipLine(l, box)).sort((p, r) => length(r) - length(p))) {
      if (length(l) < 8) continue;
      let n = 0, d = 0; along(l, 5, (p) => { n++; if (out.length && dist(p, nearestOn(p, out)) < 4) d++; });
      if (d / n < 0.7) out.push(simplify(l, 1.2));
    }
    return out;
  };
  const HW = { "401": (t) => t.ref === "401", "404": (t) => t.ref === "404", DVP: (t) => /Don Valley/.test(t.name), Gardiner: (t) => /Gardiner/.test(t.name) };
  const highways = Object.fromEntries(Object.entries(HW).map(([k, f]) => [k, dedupe(els.filter((e) => e.type === "way" && f(e.tags)).map((e) => line(e.geometry)))]));
  const GO = { LE: "Lakeshore East", LW: "Lakeshore West", RH: "Richmond Hill", BR: "Barrie", ST: "Stouffville", KI: "Kitchener", MI: "Milton" };
  const rail = {};
  for (const [ref, name] of Object.entries(GO)) {
    const rel = els.filter((e) => e.type === "relation" && e.tags.ref === ref).map((e) => e.members.filter((m) => m.type === "way" && !m.role && m.geometry?.length).map((m) => line(m.geometry))).sort((p, r) => r.flat().length - p.flat().length)[0];
    rail[name] = dedupe(rel);
  }
  const lake = load(dir, "downtown").elements.find((e) => e.id === 1206310);
  const water = rings(lake, P).map((r) => clip(r, box, 1.5, 50)).filter(Boolean);
  const stops = { downtown: P(43.6453, -79.3806), ridge: P(43.8748, -79.4266), whitby: P(43.8649, -78.9385) };
  // Shortest path over a set of lines, for the travel animation.
  const path = (lines, from, to) => {
    const nodes = [], idx = new Map();
    const node = (p) => { const k = `${Math.round(p[0] / 3)},${Math.round(p[1] / 3)}`; if (!idx.has(k)) { idx.set(k, nodes.length); nodes.push({ p, e: [] }); } return idx.get(k); };
    const link = (i, j) => { if (i !== j) { const d = dist(nodes[i].p, nodes[j].p); nodes[i].e.push([j, d]); nodes[j].e.push([i, d]); } };
    for (const l of lines) { let prev = node(l[0]); along(l, 3, (p) => { const n = node(p); link(prev, n); prev = n; }); link(prev, node(l.at(-1))); }
    nodes.forEach((n, i) => nodes.forEach((m, j) => { if (j > i && dist(n.p, m.p) < 7) link(i, j); }));
    const near = (p) => nodes.reduce((b, n, i) => (dist(n.p, p) < dist(nodes[b].p, p) ? i : b), 0);
    const s = near(from), t = near(to), D = nodes.map(() => Infinity), prev = [], done = new Set();
    D[s] = 0;
    for (;;) {
      let u = -1; D.forEach((d, i) => { if (!done.has(i) && d < Infinity && (u < 0 || d < D[u])) u = i; });
      if (u < 0 || u === t) break;
      done.add(u);
      for (const [v, d] of nodes[u].e) if (D[u] + d < D[v]) { D[v] = D[u] + d; prev[v] = u; }
    }
    if (D[t] === Infinity) throw new Error("no regional route");
    const out = []; for (let u = t; u !== undefined; u = prev[u]) out.unshift(nodes[u].p);
    return enc(simplify([from, ...out, to], 1.5));
  };
  const hw = Object.values(highways).flat();
  const trips = {};
  for (const [x, y] of [["downtown", "ridge"], ["downtown", "whitby"], ["ridge", "whitby"]])
    trips[`${x}-${y}`] = { road: path(hw, stops[x], stops[y]), rail: path([...rail["Richmond Hill"], ...rail["Lakeshore East"]], stops[x], stops[y]) };
  const map = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map(enc)]));
  return { size: [Math.round(w), Math.round(h)], water: water.map(enc), highways: map(highways), rail: map(rail), stops: Object.fromEntries(Object.entries(stops).map(([k, p]) => [k, p.map(Math.round)])), trips };
}

const LICENSE = {
  license: "Open Database License (ODbL) v1.0",
  licenseUri: "https://opendatacommons.org/licenses/odbl/1-0/",
  attribution: [
    "Contains information from OpenStreetMap (https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, which is made available here under the Open Database License (ODbL).",
    "Contains information licensed under the Open Government Licence – Toronto (https://open.toronto.ca/open-data-licence/). Building heights from the City of Toronto 3D Massing model, 2025, provided for illustrative purposes.",
    "© OpenStreetMap contributors, Overture Maps Foundation (https://docs.overturemaps.org/attribution/). Global ML Building Footprints, licensed by Microsoft under the Open Database License.",
  ],
  changes: "Simplified, rotated, scaled to about one fifth, and edited for gameplay. Coordinates are in game units.",
};
const data = { ...LICENSE, format: "Game units (+x east, +z south). roads, rail, ground, water, islands, docks, traffic, trams: [x, z, ...] in half units; roads start with [class, name index], ground with a kind index. blds: [x, z, w, d, angle*100, h, style] and houses: [x, z, w, d, angle*100, h] in half units. region: units of 100 m. Everything else is in whole units.", roadWidths: ROAD_W, areas: AREAS.map(buildArea), region: buildRegion() };
mkdirSync(dirname(outFile), { recursive: true });
const json = JSON.stringify(data);
writeFileSync(outFile, json);
console.log(outFile, (json.length / 1024).toFixed(0), "KB");
