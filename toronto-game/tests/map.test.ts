import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CREDITS, creditText, SHORT_CREDIT } from "../src/core/credits";
import { AREAS, areaById, cameraClearance, cellAt, CLUES, dist, findPath, hoodAt, HOPS, isFree, LANDMARKS, LOC, MAP_LICENSE, mapArrowRotation, moveVector, moveWithCollision, nearestFree, pathLength, RACES, RAMPS, REGION_MAP, regionAt, SPARKS, SPOTS, STATIONS, steerToward, STOPS, streetAt, toMap, trip } from "../src/core/map";
import * as R from "../src/core/rules";
import { newGame } from "../src/core/save";

const YAWS = [0, 0.7, Math.PI / 2, Math.PI, -2.1];

describe("orientation", () => {
  it("moves in the same direction as the camera view", () => {
    for (const yaw of YAWS) {
      const cam = new THREE.PerspectiveCamera();
      cam.position.set(-Math.sin(yaw) * 6, 3, -Math.cos(yaw) * 6);
      cam.lookAt(0, 2, 0);
      cam.updateMatrixWorld();
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const d = moveVector(yaw, 1, 0);
      expect(d.x * right.x + d.z * right.z).toBeCloseTo(1);
      const f = moveVector(yaw, 0, 1);
      expect(f.x).toBeCloseTo(Math.sin(yaw));
      expect(f.z).toBeCloseTo(Math.cos(yaw));
    }
  });
  it("draws the map unmirrored with a matching arrow", () => {
    for (const yaw of YAWS) {
      const f = moveVector(yaw, 0, 1);
      const r = moveVector(yaw, 1, 0);
      const pf = toMap(f.x, f.z);
      const pr = toMap(r.x, r.z);
      expect(pr.x).toBeCloseTo(-pf.y);
      expect(pr.y).toBeCloseTo(pf.x);
      const a = mapArrowRotation(yaw);
      expect(Math.sin(a)).toBeCloseTo(pf.x);
      expect(-Math.cos(a)).toBeCloseTo(pf.y);
    }
    expect(LOC.mall.x).toBeLessThan(LOC.spawn.x);
    expect(LANDMARKS.needle.z).toBeGreaterThan(LANDMARKS.hall.z);
    expect(STATIONS[2].x).toBeGreaterThan(STATIONS[0].x);
    expect(toMap(STATIONS[1].x, STATIONS[1].z).y).toBeLessThan(toMap(STATIONS[0].x, STATIONS[0].z).y);
  });
});

const POIS = [...Object.entries(LOC), ...Object.entries(STOPS), ...Object.entries(CLUES), ...[...SPOTS, ...STATIONS, ...RAMPS, ...SPARKS].map((p) => [p.id, p] as const), ...HOPS.map((p) => [p.name, p] as const)];
const home = (p: { x: number; z: number }) => STATIONS.find((s) => s.id === regionAt(p.x, p.z))!;

describe("layout", () => {
  it("keeps every point of interest on open ground", () => {
    expect(POIS.filter(([, p]) => !isFree(p.x, p.z, 1)).map(([id]) => id)).toEqual([]);
    for (const r of RACES) for (const g of r.gates) expect(isFree(g.x, g.z, 1.2), `${r.id} ${g.x},${g.z}`).toBe(true);
  });
  it("connects every point of interest on foot", () => {
    for (const [id, p] of POIS) {
      const st = home(p);
      if (dist(st, p) < 4) continue;
      const path = findPath(st, p);
      expect(path.length, id).toBeGreaterThan(0);
      expect(dist(path[path.length - 1], p), id).toBeLessThan(0.01);
    }
  });
  it("keeps streets mostly clear of buildings", () => {
    for (const A of AREAS) {
      let road = 0, hit = 0;
      for (let i = 0; i < A.grid.length; i++) if (A.road[i]) { road++; if (A.grid[i]) hit++; }
      expect(hit / road, A.id).toBeLessThan(0.02);
    }
  });
  it("has real streets, buildings, and neighbourhoods", () => {
    const D = areaById("downtown");
    expect(D.roads.map((r) => r.name)).toEqual(expect.arrayContaining(["Yonge Street", "Gardiner Expressway", "Queens Quay West"]));
    expect(areaById("whitby").roads.map((r) => r.name)).toContain("Highway 401");
    expect(Math.max(...D.blocks.map((b) => b.h))).toBeGreaterThan(60);
    expect(hoodAt(LOC.spawn)).toBe("Yonge & Dundas");
    expect(streetAt({ x: 71, z: -40 })).toBe("Yonge Street");
    expect(Object.keys(REGION_MAP.highways).sort()).toEqual(["401", "404", "DVP", "Gardiner"]);
    expect(Object.keys(REGION_MAP.rail)).toHaveLength(7);
  });
  it("gives races fair limits", () => {
    for (const r of RACES) {
      const len = r.gates.reduce((s, g, i) => s + pathLength(i ? r.gates[i - 1] : LOC.racer, g), 0);
      expect(len / r.limit, r.id).toBeLessThan(r.id === "loop" ? 15 : 22);
    }
  });
});

describe("travel", () => {
  it("links every pair of towns by road and rail", () => {
    for (const a of STATIONS) for (const b of STATIONS) if (a !== b) {
      const t = trip(a.id, b.id);
      expect(t.paths.road.length).toBeGreaterThan(4);
      expect(t.paths.rail.length).toBeGreaterThan(4);
      expect(t.reversed).toBe(a.id !== "downtown" && (b.id === "downtown" || a.id === "whitby"));
    }
  });
  it("brings the car on the highway and leaves it at the station", () => {
    const s = newGame();
    R.travel(s, "whitby", "road");
    expect(s.ride).toBe("car");
    expect(regionAt(s.car.x, s.car.z)).toBe("whitby");
    R.travel(s, "ridge");
    expect(s.ride).toBe("none");
    expect(regionAt(s.x, s.z)).toBe("ridge");
    expect(regionAt(s.car.x, s.car.z)).toBe("whitby");
    R.hop(s, 1);
    expect(dist(s, STATIONS[0])).toBe(0);
  });
  it("steers along the streets", () => {
    const p = steerToward(LOC.spawn, LOC.arena);
    expect(dist(p, LOC.spawn)).toBeLessThan(20);
    expect(isFree(p.x, p.z, 0.1)).toBe(true);
  });
});

describe("map data", () => {
  it("carries its license and credits", () => {
    expect(MAP_LICENSE.license).toContain("ODbL");
    const text = CREDITS.flatMap((c) => c.lines.map(creditText)).join(" ");
    expect(SHORT_CREDIT).toContain("OpenStreetMap");
    expect(text).toContain("Contains information licensed under the Open Government Licence – Toronto.");
    expect(text).toContain("Overture Maps Foundation");
    expect(text).toContain("Contains information from OpenStreetMap, which is made available here under the Open Database License (ODbL).");
    const hrefs = new Set(CREDITS.flatMap((c) => c.lines.flat()).flatMap((x) => (typeof x === "string" ? [] : [x.href])));
    expect([...hrefs].sort()).toEqual(["/map-data.json", "https://docs.overturemaps.org/attribution/", "https://open.toronto.ca/open-data-licence/", "https://opendatacommons.org/licenses/odbl/1-0/", "https://www.openstreetmap.org/copyright"]);
  });
  it("keeps real business names out", () => {
    const names = AREAS.flatMap((A) => [...A.roads.map((r) => r.name), ...A.hoods.map((h) => h.name), ...A.labels.map((l) => l.text)]).join("|");
    expect(names).not.toMatch(/Rogers|Scotia|Eaton|Blue Jays|Maple Leaf|\bTD\b|\bBMO\b|\bRBC\b|\bCIBC\b|\bCN\b|\bCBC\b|\bTTC\b|Tim Hortons|Starbucks|McDonald/i);
  });
});

describe("collision", () => {
  it("slides along shores and edges without jumping", () => {
    for (const [, { x, z }] of POIS) for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2]]) {
      const n = moveWithCollision({ x, z }, dx, dz);
      expect(Math.hypot(n.x - x, n.z - z)).toBeLessThanOrEqual(3.01);
      expect(cellAt(n.x, n.z)).toBe(0);
    }
  });
  it("recovers stuck positions and keeps the camera out of walls", () => {
    const m = LANDMARKS.mall;
    const p = nearestFree(m);
    expect(isFree(p.x, p.z)).toBe(true);
    expect(nearestFree({ x: NaN, z: 0 })).toEqual(LOC.spawn);
    expect(cameraClearance(LOC.mall, m, 3)).toBeLessThan(0.5);
    expect(cameraClearance(LOC.spawn, LOC.lila, 3)).toBe(1);
  });
});
