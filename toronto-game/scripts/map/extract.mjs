// Turns raw OpenStreetMap and footprint extracts into projected shapes for one area.
import { readFileSync } from "node:fs";
import { join as path } from "node:path";
import { projector } from "./config.mjs";
import { area, bbox, centroid, clipLine, clipRing, dist, inside, join, length, simplify, simplifyRing } from "./geo.mjs";

export const load = (dir, n) => JSON.parse(readFileSync(path(dir, `${n}.json`), "utf8"));
const closed = (l) => l.length > 3 && dist(l[0], l.at(-1)) < 0.01;

export function rings(e, P, role = "outer") {
  const g = (geo) => geo.filter(Boolean).map((p) => P(p.lat, p.lon));
  if (e.type === "way") { const l = g(e.geometry); return closed(l) && role === "outer" ? [l.slice(0, -1)] : []; }
  return join(e.members.filter((m) => m.type === "way" && m.geometry && (m.role || "outer") === role).map((m) => g(m.geometry)), 0.05).filter(closed).map((l) => l.slice(0, -1));
}
export const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
export const clip = (r, box, tol, min = 4) => {
  if (!overlaps(bbox(r), box)) return null;
  const c = clipRing(r, box);
  if (c.length < 3 || Math.abs(area(c)) < min) return null;
  const s = simplifyRing(c, tol);
  return s.length >= 3 ? (area(s) < 0 ? s.reverse() : s) : null;
};

export const ROAD = { motorway: 0, trunk: 1, primary: 1, secondary: 1, tertiary: 2, unclassified: 3, residential: 3, living_street: 3, pedestrian: 4 };
// Only ordinary street names survive. Anything that looks like a venue or brand is dropped.
const STREET = /^[A-Z][A-Za-z.' -]+ (Street|Avenue|Road|Drive|Boulevard|Crescent|Court|Lane|Quay|Way|Place|Trail|Circle|Gate|Gardens|Esplanade|Square|Parkway|Expressway|Terrace|Grove|Row|Mews|Greenway|Walk|Park)( (East|West|North|South))?$/;
const BRANDS = /Blue Jays|Maple Leaf|Rogers|Scotia|Bell|TD |BMO|CIBC|RBC|Sobeys|Walmart|Costco|Tim Hortons|Google|Microsoft|Honda|Toyota|Ford|Loblaw|Metro|Casino/i;
export const streetName = (n) => (n && (STREET.test(n) || n === "The Esplanade" || /^Queens Quay (East|West)$/.test(n)) && !BRANDS.test(n) ? n : "");

export function extract(a, dir, view) {
  const P = projector(a);
  const els = load(dir, a.id).elements;
  const out = { roads: [], rail: [], ground: [], water: [], islands: [], piers: [], bld: [], byId: new Map() };
  const groups = new Map();
  for (const e of els) {
    const t = e.tags ?? {};
    if (e.type === "node") continue;
    out.byId.set(e.id, e);
    const line = () => e.geometry.map((p) => P(p.lat, p.lon));
    if (t.highway && e.type === "way" && t.area !== "yes") {
      const cls = ROAD[t.highway];
      if (cls === undefined || t.tunnel === "yes" || t.access === "private" || t.access === "no" || +t.layer < -1) continue;
      if (a.skipRoad?.(t, cls)) continue;
      const name = cls === 0 ? (a.highway ?? "") : streetName(t.name);
      const k = `${cls}|${name}`;
      if (!groups.has(k)) groups.set(k, { cls, name, lines: [] });
      groups.get(k).lines.push(line());
      continue;
    }
    if (t.railway) {
      if (t.railway === "rail" && !t.service && e.type === "way") out.rail.push(line());
      continue;
    }
    if (t.man_made === "pier" || t.man_made === "breakwater") { if (e.type === "way") out.piers.push(line()); continue; }
    if (e.id === 1206310) {
      for (const r of rings(e, P)) { const c = clip(r, view, 0.8); if (c) out.water.push(c); }
      for (const r of rings(e, P, "inner")) { const c = clip(r, view, 1, 30); if (c) out.islands.push(c); }
      continue;
    }
    let kind = null;
    if (t.building || t["building:part"]) kind = "bld";
    else if (t.natural === "water") kind = "pond";
    else if (t.natural === "beach" || t.natural === "sand") kind = "sand";
    else if (t.place === "square" || t.highway === "pedestrian") kind = "plaza";
    else if (t.leisure === "pitch" || t.leisure === "playground") kind = "pitch";
    else if (t.natural === "wood" || t.landuse === "forest" || t.natural === "scrub") kind = "wood";
    else if (t.leisure || t.landuse || t.natural) kind = "park";
    if (!kind) continue;
    for (const r of rings(e, P)) {
      if (kind === "bld") {
        const h = parseFloat(t.height) || (parseFloat(t["building:levels"]) || 0) * 3.6;
        out.bld.push({ ring: r, h, id: e.id, part: !t.building });
      } else if (kind === "pond") {
        const c = clip(r, view, 0.8, 60); if (c) out.water.push(c);
      } else {
        const c = clip(r, view, 0.8, kind === "plaza" ? 12 : 10); if (c) out.ground.push({ kind, ring: c, id: e.id });
      }
    }
  }
  for (const g of groups.values()) for (const l of join(g.lines, 0.05)) for (const c of clipLine(l, view)) {
    const s = simplify(c, 0.6);
    if (length(s) > 4) out.roads.push({ cls: g.cls, name: g.name, pts: s });
  }
  out.rail = join(out.rail, 0.05).flatMap((l) => clipLine(l, view)).map((l) => simplify(l, 0.8)).filter((l) => length(l) > 20);
  out.piers = out.piers.flatMap((l) => clipLine(l, view));
  out.shape = (id) => rings(out.byId.get(id), P).sort((p, q) => Math.abs(area(q)) - Math.abs(area(p)))[0];
  out.P = P;
  return out;
}
export { centroid, inside };
