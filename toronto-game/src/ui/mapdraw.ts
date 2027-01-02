import { areaById, CLUES, HOPS, LANDMARKS, LOC, mapArrowRotation, RAMPS, REGION_MAP, REGION_NAMES, regionAt, SPARKS, SPOTS, STATIONS, STOPS, toMap, trip, type Area, type Pt } from "../core/map";
import type { Region, Vec2 } from "../core/types";

export const MAP_CREDIT = "© OpenStreetMap contributors · ODbL";
const S = 2;
const bases = new Map<Region, HTMLCanvasElement>();
const GROUND = { park: "#8fd18a", wood: "#6fbf7a", pitch: "#b5e08f", sand: "#f6e3b4", plaza: "#f6dccb" };
const PROP: Record<string, string> = { mall: "#ff8cc6", arena: "#7d9cf0", studio: "#ffa877", station: "#3fbf8f", union: "#3fbf8f", hall: "#cfc6e8", cafe: "#d9a07a", snacks: "#7cc6e0", dome: "#f4f6ff", grove: "#a07ad8", needle: "#ff5cc8" };

function trace(g: CanvasRenderingContext2D, pts: Pt[]) {
  g.beginPath();
  pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
}

function baseMap(A: Area) {
  let c = bases.get(A.id);
  if (c) return c;
  c = document.createElement("canvas");
  const B = A.bounds;
  c.width = A.gw * S; c.height = A.gh * S;
  const g = c.getContext("2d")!;
  g.scale(S, S); g.translate(-B.minX, -B.minZ);
  g.fillStyle = A.id === "downtown" ? "#e9e4ef" : "#c4e6b4"; g.fillRect(B.minX, B.minZ, A.gw, A.gh);
  for (const s of A.ground) { trace(g, s.pts); g.fillStyle = GROUND[s.kind]; g.fill(); }
  g.fillStyle = "#6cc0ee";
  for (const w of A.water) { trace(g, w); g.fill(); }
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = "#c08a5a"; g.lineWidth = 1.2;
  for (const d of A.docks) { trace(g, d); g.stroke(); }
  g.fillStyle = "#c08a5a";
  for (const p of A.piers) g.fillRect(p.minX, p.minZ, p.maxX - p.minX, p.maxZ - p.minZ);
  g.strokeStyle = "#8a7fa8"; g.lineWidth = 2; g.setLineDash([4, 3]);
  for (const r of A.rail) { trace(g, r); g.stroke(); }
  g.setLineDash([]);
  for (const r of [...A.roads].reverse()) { trace(g, r.pts); g.strokeStyle = r.cls === 0 ? "#f7c873" : "#ffffff"; g.lineWidth = r.w; g.stroke(); }
  const box = (b: { x: number; z: number; w: number; d: number; a: number }) => { g.save(); g.translate(b.x, b.z); g.rotate(b.a); g.fillRect(-b.w / 2, -b.d / 2, b.w, b.d); g.restore(); };
  g.fillStyle = "#c3bcd6"; A.blocks.forEach(box);
  g.fillStyle = "#e0c3b0"; A.houses.forEach(box);
  for (const p of A.props) if (p.h > 0) {
    g.fillStyle = PROP[p.kind] ?? "#a79fc4";
    if (p.kind === "dome" || p.kind === "needle") { g.beginPath(); g.arc(p.x, p.z, p.w / 2, 0, 7); g.fill(); g.strokeStyle = "#a79fc4"; g.lineWidth = 1; g.stroke(); }
    else g.fillRect(p.box.minX, p.box.minZ, p.box.maxX - p.box.minX, p.box.maxZ - p.box.minZ);
  }
  bases.set(A.id, c);
  return c;
}

export type MapView = { pos: Vec2; yaw: number; targets: Vec2[]; gig: Vec2 | null; sparks: string[] | null; clues: boolean; rides: Vec2[]; route?: Vec2[] };

export const PLACES: { icon: string; name: string; at: Vec2; minor?: boolean }[] = [
  { icon: "🛍️", name: "Galleria", at: LANDMARKS.mall }, { icon: "🎤", name: "Arena", at: LANDMARKS.arena }, { icon: "📺", name: "Studios", at: LANDMARKS.studio },
  { icon: "🗼", name: "Sky Needle", at: LANDMARKS.needle }, { icon: "⚾", name: "Maple Dome", at: LANDMARKS.dome }, { icon: "🏛️", name: "City Hall", at: LANDMARKS.hall },
  { icon: "🎡", name: "Wheel", at: LANDMARKS.wheel, minor: true }, { icon: "🔧", name: "Garage", at: LANDMARKS.garage, minor: true },
  { icon: "🏁", name: "Races", at: LOC.racer }, { icon: "🏮", name: "Lantern Grove", at: LANDMARKS.grove }, { icon: "☕", name: "Cafe", at: LANDMARKS.cafe },
  { icon: "⚓", name: "Harbour", at: STOPS.whitby }, { icon: "🎬", name: "Cam", at: LOC.cam, minor: true }, { icon: "💖", name: "Lila", at: LOC.lila, minor: true }, { icon: "📦", name: "Courier", at: LOC.courier, minor: true },
  { icon: "🚇", name: "Subway", at: HOPS[0], minor: true },
  ...STATIONS.map((s) => ({ icon: "🚆", name: "Train", at: s })),
  ...RAMPS.map((s) => ({ icon: "🛣️", name: "Highway", at: s })),
];

function label(g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, u: number, col = "#2b2350") {
  g.font = `800 ${size * u}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 3 * u; g.lineJoin = "round"; g.strokeStyle = "rgba(255,255,255,0.9)"; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
}
function star(g: CanvasRenderingContext2D, x: number, y: number, u: number, col: string) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = (i % 2 ? 3.6 : 8) * u; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = "#fff"; g.stroke();
}
function credit(g: CanvasRenderingContext2D, W: number, H: number, u: number) {
  g.font = `700 ${8 * u}px system-ui, sans-serif`;
  const w = g.measureText(MAP_CREDIT).width + 8 * u;
  g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(W - w, H - 12 * u, w, 12 * u);
  g.fillStyle = "#2b2350"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(MAP_CREDIT, W - 4 * u, H - 6 * u);
}
const unit = (W: number, H: number) => Math.min(H / (W / H > 1.4 ? 230 : 350), W / 340);

function draw(c: HTMLCanvasElement, v: MapView, cx: number, cz: number, scale: number, full: boolean) {
  const g = c.getContext("2d")!;
  const W = c.width, H = c.height;
  const id = regionAt(v.pos.x, v.pos.z), A = areaById(id);
  const P = (p: Vec2) => { const m = toMap(p.x, p.z, scale, cx, cz); return { x: m.x + W / 2, y: m.y + H / 2 }; };
  g.fillStyle = "#d8d3e4"; g.fillRect(0, 0, W, H);
  const o = P({ x: A.bounds.minX, z: A.bounds.minZ });
  g.drawImage(baseMap(A), o.x, o.y, A.gw * scale, A.gh * scale);
  const u = full ? unit(W, H) : W / 150;
  const here = (p: Vec2) => regionAt(p.x, p.z) === id;
  const dot = (p: Vec2, r: number, col: string, stroke = "#fff") => { if (!here(p)) return; const q = P(p); g.beginPath(); g.arc(q.x, q.y, r * u, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = stroke; g.stroke(); };
  // Labels claim space in priority order and are skipped when they would overlap.
  const taken: number[][] = [[W / 2 - 60 * u, 0, W / 2 + 60 * u, 20 * u], [W - 150 * u, H - 13 * u, W, H]];
  const claim = (x: number, y: number, hw: number, hh: number, force = false) => {
    if (!force && (x - hw < 0 || x + hw > W || y - hh < 0 || y + hh > H || taken.some((t) => x - hw < t[2] && x + hw > t[0] && y - hh < t[3] && y + hh > t[1]))) return false;
    taken.push([x - hw, y - hh, x + hw, y + hh]);
    return true;
  };
  const half = (t: string, size: number) => { g.font = `800 ${size * u}px system-ui, sans-serif`; return g.measureText(t).width / 2 + 2 * u; };
  const shown = PLACES.filter((pl) => here(pl.at)).map((pl) => ({ pl, q: P(pl.at) })).filter(({ q }) => q.x > -20 && q.y > -20 && q.x < W + 20 && q.y < H + 20);
  const names: [string, number, number][] = [];
  if (full) {
    for (const { q } of shown) claim(q.x, q.y, 5 * u, 5 * u, true);
    for (const { pl, q } of shown) {
      if (pl.minor) continue;
      const hw = half(pl.name, 8.5), hh = 5.5 * u, x = Math.min(W - hw, Math.max(hw, q.x));
      const spot = [[x, q.y + 12 * u], [x, q.y - 12 * u], [q.x + hw + 7 * u, q.y], [q.x - hw - 7 * u, q.y]].find(([a, b]) => claim(a, b, hw, hh));
      if (spot) names.push([pl.name, spot[0], spot[1]]);
    }
    for (const l of A.labels) {
      const q = P(l), hw = half(l.text, 7.5), hh = 5 * u;
      if (!(l.vertical ? claim(q.x, q.y, hh, hw) : claim(q.x, q.y, hw, hh))) continue;
      g.save(); g.translate(q.x, q.y); if (l.vertical) g.rotate(-Math.PI / 2);
      label(g, l.text, 0, 0, 7.5, u, "#6a5a9a"); g.restore();
    }
  }
  if (v.route?.length) {
    trace(g, [v.pos, ...v.route].map((p) => { const q = P(p); return [q.x, q.y] as Pt; }));
    g.strokeStyle = v.gig ? "#00b894" : "#ff2e88"; g.lineWidth = 2.5 * u; g.lineCap = g.lineJoin = "round"; g.setLineDash([1, 5 * u]); g.stroke(); g.setLineDash([]);
  }
  SPOTS.forEach((s) => dot(s, 3, "#ffc93c"));
  if (v.sparks) SPARKS.filter((s) => !v.sparks!.includes(s.id)).forEach((s) => dot(s, 2.2, "#fff36b", "#b8860b"));
  if (v.clues) Object.values(CLUES).forEach((p) => dot(p, 3.5, "#9b5cff"));
  v.rides.forEach((p) => dot(p, 3, "#3ccfc0", "#234"));
  for (const { pl, q } of shown) {
    g.font = `${(full ? 12 : 11) * u}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#000"; g.fillText(pl.icon, q.x, q.y);
  }
  for (const [t, x, y] of names) label(g, t, x, y, 8.5, u);
  // Goals in another town point at the station.
  const local = (t: Vec2) => (here(t) ? t : STATIONS.find((s) => s.id === id)!);
  const edge = (p: Vec2, col: string) => {
    const q = P(local(p)), m = 8 * u;
    star(g, Math.min(W - m, Math.max(m, q.x)), Math.min(H - m, Math.max(m, q.y)), u, col);
  };
  v.targets.forEach((t) => edge(t, "#ff2e88"));
  if (v.gig) edge(v.gig, "#00b894");
  const q = P(v.pos);
  g.save(); g.translate(q.x, q.y); g.rotate(mapArrowRotation(v.yaw)); g.scale(u, u);
  g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath();
  g.fillStyle = "#2b2350"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke();
  g.restore();
  if (!full) label(g, "N", W / 2, 10 * u, 11, u, "#d6336c");
  else { label(g, REGION_NAMES[id].toUpperCase(), W / 2, 12 * u, 11, u, "#5a3fa0"); credit(g, W, H, u); }
}

export const drawMinimap = (c: HTMLCanvasElement, v: MapView, range = 150) => draw(c, v, v.pos.x, v.pos.z, c.width / range, false);
export function drawFullMap(c: HTMLCanvasElement, v: MapView, near = false) {
  const A = areaById(regionAt(v.pos.x, v.pos.z)), B = A.bounds;
  if (near) {
    // Stay inside the mapped area so the view is not half empty.
    const k = Math.max(c.height / 200, c.width / A.gw);
    const fit = (v0: number, lo: number, hi: number, span: number) => (span >= hi - lo ? (lo + hi) / 2 : Math.min(hi - span / 2, Math.max(lo + span / 2, v0)));
    return draw(c, v, fit(v.pos.x, B.minX, B.maxX, c.width / k), fit(v.pos.z, B.minZ, B.maxZ, c.height / k), k, true);
  }
  draw(c, v, (B.minX + B.maxX) / 2, (B.minZ + B.maxZ) / 2, Math.min(c.width / A.gw, c.height / A.gh), true);
}

const pairs = (f: number[]): Pt[] => { const o: Pt[] = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const HW_LABEL: Record<string, [string, number]> = { "401": ["401", 0.62], "404": ["404", 0.5], DVP: ["DVP", 0.5], Gardiner: ["Gardiner", 0.5] };

/** Overview of the Greater Toronto Area with highways and commuter rail. */
export function drawRegion(c: HTMLCanvasElement, o: { here: Region; goals?: Region[]; trip?: { to: Region; mode: "road" | "rail"; t: number } }) {
  const g = c.getContext("2d")!;
  const W = c.width, H = c.height, u = unit(W, H);
  const R = REGION_MAP;
  // Frame the three towns.
  const xs = Object.values(R.stops).map((s) => s[0]), zs = Object.values(R.stops).map((s) => s[1]);
  const x0 = Math.min(...xs) - 90, x1 = Math.max(...xs) + 70, z0 = Math.min(...zs) - 50, z1 = Math.max(...zs) + 60;
  const k = Math.min(W / (x1 - x0), H / (z1 - z0));
  const P = ([x, z]: number[]): Pt => [(x - (x0 + x1) / 2) * k + W / 2, (z - (z0 + z1) / 2) * k + H / 2];
  g.fillStyle = "#d9efc9"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#6cc0ee";
  // Stretch the lake past the edges of the mapped region.
  const out = (v: number, max: number) => (v >= max - 1 ? v + 1000 : v <= 0 ? v - 1000 : v);
  for (const w of R.water) { trace(g, pairs(w).map(([x, z]) => P([out(x, R.size[0]), z >= R.size[1] - 1 ? z + 1000 : z]))); g.fill(); }
  g.lineCap = g.lineJoin = "round";
  for (const lines of Object.values(R.highways)) for (const l of lines) { trace(g, pairs(l).map(P)); g.strokeStyle = "#f2a93b"; g.lineWidth = 5 * u; g.stroke(); }
  g.setLineDash([5 * u, 4 * u]); g.lineCap = "butt";
  for (const lines of Object.values(R.rail)) for (const l of lines) { trace(g, pairs(l).map(P)); g.strokeStyle = "#178a5e"; g.lineWidth = 2.2 * u; g.stroke(); }
  g.setLineDash([]); g.lineCap = "round";
  let moving: Pt | null = null;
  if (o.trip) {
    const t = trip(o.here, o.trip.to);
    const pts = pairs(t.paths[o.trip.mode]).map(P);
    if (t.reversed) pts.reverse();
    trace(g, pts); g.strokeStyle = "#ff2e88"; g.lineWidth = 5 * u; g.stroke();
    let total = 0;
    const seg = pts.slice(1).map((p, i) => (total += Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])));
    const want = total * Math.max(0, Math.min(1, o.trip.t)), i = Math.max(0, seg.findIndex((s) => s >= want));
    const prev = i ? seg[i - 1] : 0, f = (want - prev) / (seg[i] - prev || 1);
    moving = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
  }
  for (const [id, [text, f]] of Object.entries(HW_LABEL)) {
    const all = R.highways[id].flatMap(pairs);
    const horiz = id === "401" || id === "Gardiner";
    all.sort((a, b) => (horiz ? a[0] - b[0] : a[1] - b[1]));
    const [x, y] = P(all[Math.floor(all.length * f)]);
    label(g, text, x + (horiz ? 0 : 13 * u), y + (id === "Gardiner" ? 10 : horiz ? -9 : 0) * u, 9, u, "#a35c00");
  }
  const [lx, ly] = P([(x0 + x1) / 2 + 90, z1 - 110]);
  label(g, "LAKE ONTARIO", lx, ly, 10, u, "#1d5f9a");
  for (const s of STATIONS) {
    const [x, y] = P(R.stops[s.id]);
    g.beginPath(); g.arc(x, y, 7 * u, 0, 7); g.fillStyle = s.id === o.here ? "#2b2350" : "#fff"; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = "#2b2350"; g.stroke();
    if (s.id === "downtown") label(g, "Toronto", x + 36 * u, y + 14 * u, 12, u);
    else label(g, s.name, x, y + (s.id === "ridge" ? -16 : 17) * u, 12, u);
    if (o.goals?.includes(s.id) && s.id !== o.here) star(g, x + 12 * u, y - 10 * u, u * 1.2, "#ff2e88");
  }
  if (moving) {
    g.beginPath(); g.arc(moving[0], moving[1], 13 * u, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = "#ff2e88"; g.stroke();
    g.font = `${16 * u}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000";
    g.fillText(o.trip!.mode === "road" ? "🚗" : "🚆", moving[0], moving[1] + u);
  }
  label(g, "━ Highways", W - 48 * u, H - 36 * u, 8, u, "#a35c00");
  label(g, "┅ Lake Line trains", W - 48 * u, H - 23 * u, 8, u, "#178a5e");
  credit(g, W, H, u);
}
