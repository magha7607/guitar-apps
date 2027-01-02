import { BUILDINGS, CLUES, LANDMARKS, LOC, mapArrowRotation, PIERS, PLAZAS, ROADS, roadRect, SPARKS, SPOTS, STATIONS, STOPS, toMap, WATER, type Rect } from "../core/map";
import type { Vec2 } from "../core/types";

const AREA: Rect = { minX: -140, maxX: 290, minZ: -265, maxZ: 110 };
const S = 2;
let base: HTMLCanvasElement | null = null;

function baseMap() {
  if (base) return base;
  base = document.createElement("canvas");
  base.width = (AREA.maxX - AREA.minX) * S;
  base.height = (AREA.maxZ - AREA.minZ) * S;
  const c = base.getContext("2d")!;
  const fill = (r: Rect, col: string) => { c.fillStyle = col; c.fillRect((r.minX - AREA.minX) * S, (r.minZ - AREA.minZ) * S, (r.maxX - r.minX) * S, (r.maxZ - r.minZ) * S); };
  fill(AREA, "#a8dba0");
  fill({ minX: -140, maxX: 130, minZ: -98, maxZ: 60 }, "#e9e4ef");
  const pc = { stone: "#f6dccb", wood: "#d9a877", park: "#8fd18a", sand: "#f6e3b4" };
  PLAZAS.forEach((p) => fill(p, pc[p.kind]));
  WATER.forEach((w) => fill(w, "#6cc0ee"));
  PIERS.forEach((p) => fill(p, "#c08a5a"));
  ROADS.forEach((r) => fill(roadRect(r), r.highway ? "#f7c873" : "#ffffff"));
  const bc: Record<string, string> = { mall: "#ff8cc6", arena: "#7d9cf0", studio: "#ffa877", station: "#3fbf8f", hall: "#cfc6e8", cafe: "#d9a07a" };
  BUILDINGS.forEach((b) => fill({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 }, bc[b.kind] ?? "#c3bcd6"));
  fill({ minX: LANDMARKS.grove.x - 8, maxX: LANDMARKS.grove.x + 8, minZ: LANDMARKS.grove.z - 4, maxZ: LANDMARKS.grove.z + 4 }, "#a07ad8");
  return base;
}

export type MapView = { pos: Vec2; yaw: number; targets: Vec2[]; gig: Vec2 | null; sparks: string[] | null; clues: boolean; rides: Vec2[] };

export const PLACES: { icon: string; name: string; at: Vec2 }[] = [
  { icon: "🛍️", name: "Galleria", at: LANDMARKS.mall }, { icon: "🎤", name: "Arena", at: LANDMARKS.arena }, { icon: "📺", name: "Studios", at: LANDMARKS.studio },
  { icon: "🗼", name: "Sky Needle", at: LANDMARKS.needle }, { icon: "🎡", name: "Wheel", at: LANDMARKS.wheel }, { icon: "🔧", name: "Garage", at: LANDMARKS.garage },
  { icon: "🏁", name: "Races", at: LOC.racer }, { icon: "🏮", name: "Lantern Grove", at: LANDMARKS.grove }, { icon: "☕", name: "Cafe", at: LANDMARKS.cafe },
  { icon: "⚓", name: "Harbour", at: STOPS.whitby }, { icon: "🎬", name: "Cam", at: LOC.cam }, { icon: "💖", name: "Lila", at: LOC.lila }, { icon: "📦", name: "Courier", at: LOC.courier },
  ...STATIONS.map((s) => ({ icon: "🚆", name: s.name, at: { x: s.bx, z: s.bz } })),
];

function draw(c: HTMLCanvasElement, v: MapView, cx: number, cz: number, scale: number, full: boolean) {
  const g = c.getContext("2d")!;
  const W = c.width, H = c.height;
  const P = (p: Vec2) => { const m = toMap(p.x, p.z, scale, cx, cz); return { x: m.x + W / 2, y: m.y + H / 2 }; };
  g.fillStyle = "#a8dba0"; g.fillRect(0, 0, W, H);
  const o = P({ x: AREA.minX, z: AREA.minZ });
  g.fillStyle = "#6cc0ee"; g.fillRect(0, P({ x: 0, z: 64 }).y, W, H);
  const b = baseMap();
  g.drawImage(b, o.x, o.y, (b.width / S) * scale, (b.height / S) * scale);
  const u = full ? H / (W / H > 1.4 ? 230 : 350) : W / 150;
  const dot = (p: Vec2, r: number, col: string, stroke = "#fff") => { const q = P(p); g.beginPath(); g.arc(q.x, q.y, r * u, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = stroke; g.stroke(); };
  const text = (t: string, x: number, y: number, size: number, col = "#2b2350") => {
    g.font = `800 ${size * u}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 3 * u; g.strokeStyle = "rgba(255,255,255,0.9)"; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
  };
  SPOTS.forEach((s) => dot(s, 3, "#ffc93c"));
  if (v.sparks) SPARKS.filter((s) => !v.sparks!.includes(s.id)).forEach((s) => dot(s, 2.2, "#fff36b", "#b8860b"));
  if (v.clues) Object.values(CLUES).forEach((p) => dot(p, 3.5, "#9b5cff"));
  v.rides.forEach((p) => dot(p, 3, "#3ccfc0", "#234"));
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const pl of PLACES) {
    const q = P(pl.at);
    if (q.x < -20 || q.y < -20 || q.x > W + 20 || q.y > H + 20) continue;
    g.font = `${(full ? 13 : 11) * u}px system-ui, sans-serif`; g.textAlign = "center";
    g.fillText(pl.icon, q.x, q.y);
    if (full && !["Lila", "Cam", "Courier", "Garage", "Wheel"].includes(pl.name)) text(pl.name, q.x, q.y + 12 * u, 9);
  }
  if (full) {
    for (const [t, x, z] of [["RIDGE HILL", 10, -256], ["WHITBY", 205, -150], ["DOWNTOWN", 20, -78], ["LAKE ONTARIO", 150, 60], ["401", 110, -110], ["404", -15, -135]] as const) {
      const q = P({ x, z }); text(t, q.x, q.y, t.length < 4 ? 8 : 11, "#5a3fa0");
    }
  }
  const edge = (p: Vec2, col: string) => {
    const q = P(p), m = 8 * u;
    const x = Math.min(W - m, Math.max(m, q.x)), y = Math.min(H - m, Math.max(m, q.y));
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = (i % 2 ? 3.6 : 8) * u; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 1.5 * u; g.strokeStyle = "#fff"; g.stroke();
  };
  v.targets.forEach((t) => edge(t, "#ff2e88"));
  if (v.gig) edge(v.gig, "#00b894");
  const q = P(v.pos);
  g.save(); g.translate(q.x, q.y); g.rotate(mapArrowRotation(v.yaw)); g.scale(u, u);
  g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath();
  g.fillStyle = "#2b2350"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#fff"; g.stroke();
  g.restore();
  if (!full) text("N", W / 2, 10 * u, 11, "#d6336c");
}

export const drawMinimap = (c: HTMLCanvasElement, v: MapView, range = 150) => draw(c, v, v.pos.x, v.pos.z, c.width / range, false);
export const drawFullMap = (c: HTMLCanvasElement, v: MapView, near = false) => near ? draw(c, v, v.pos.x, v.pos.z, c.height / 170, true) : draw(c, v, 75, -80, Math.min(c.width / 420, c.height / 370), true);
