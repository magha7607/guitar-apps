import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BUILDINGS, cameraClearance, CLUES, COLLIDERS, isFree, LOC, mapArrowRotation, moveVector, moveWithCollision, nearestFree, RACES, ROADS, roadRect, SPARKS, SPOTS, STATIONS, STOPS, toMap } from "../src/core/map";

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
    expect(LOC.mall.x).toBeGreaterThan(LOC.spawn.x);
    expect(STATIONS[2].x).toBeGreaterThan(STATIONS[0].x);
    expect(toMap(STATIONS[1].x, STATIONS[1].z).y).toBeLessThan(toMap(STATIONS[0].x, STATIONS[0].z).y);
  });
});

describe("layout", () => {
  it("keeps every point of interest on open ground", () => {
    const pts = [...Object.entries(LOC), ...Object.entries(STOPS), ...Object.entries(CLUES), ...[...SPOTS, ...STATIONS, ...SPARKS].map((p) => [p.id, p] as const)];
    const blocked = pts.filter(([, p]) => !isFree(p.x, p.z, 1)).map(([id]) => id);
    expect(blocked).toEqual([]);
    for (const r of RACES) for (const g of r.gates) expect(isFree(g.x, g.z, 1.2), `${r.id} ${g.x},${g.z}`).toBe(true);
  });
  it("keeps buildings apart and off the roads", () => {
    const hit = (a: (typeof COLLIDERS)[0] | ReturnType<typeof roadRect>, b: typeof a) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
    const bad: string[] = [];
    COLLIDERS.forEach((c, i) => {
      const name = `${BUILDINGS[i]?.kind ?? "landmark"}@${(c.minX + c.maxX) / 2},${(c.minZ + c.maxZ) / 2}`;
      COLLIDERS.slice(i + 1).forEach((o) => hit(c, o) && bad.push(`${name} overlaps`));
      ROADS.forEach((r) => hit(c, roadRect(r)) && bad.push(`${name} on road ${r.x1},${r.z1}`));
    });
    expect(bad).toEqual([]);
  });
  it("connects every point of interest on foot", () => {
    const key = (x: number, z: number) => `${x},${z}`;
    const seen = new Set([key(8, -4)]);
    const queue = [[8, -4]];
    while (queue.length) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const k = key(x + dx, z + dz);
        if (!seen.has(k) && isFree(x + dx, z + dz)) {
          seen.add(k);
          queue.push([x + dx, z + dz]);
        }
      }
    }
    const near = (p: { x: number; z: number }) => [-2, 0, 2].some((dx) => [-2, 0, 2].some((dz) => seen.has(key(Math.round(p.x / 2) * 2 + dx, Math.round(p.z / 2) * 2 + dz))));
    for (const p of [...Object.values(LOC), ...Object.values(STOPS), ...Object.values(CLUES), ...SPOTS, ...STATIONS, ...SPARKS]) expect(near(p), `${p.x},${p.z}`).toBe(true);
  });
});

describe("collision", () => {
  it("slides along shores and edges without jumping", () => {
    for (const [x, z] of [[128, 0], [128, -38], [0, 62], [0, 80], [-128, 0]]) {
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2]]) {
        if (!isFree(x, z)) continue;
        const n = moveWithCollision({ x, z }, dx, dz);
        expect(Math.hypot(n.x - x, n.z - z)).toBeLessThanOrEqual(3.01);
      }
    }
  });
  it("recovers stuck positions and keeps the camera out of walls", () => {
    const p = nearestFree({ x: 93, z: -34 });
    expect(isFree(p.x, p.z)).toBe(true);
    expect(nearestFree({ x: NaN, z: 0 })).toEqual(LOC.spawn);
    expect(cameraClearance({ x: 93, z: -14 }, { x: 93, z: -22 }, 3)).toBeLessThan(0.5);
    expect(cameraClearance({ x: 20, z: -10 }, { x: 20, z: -4 }, 3)).toBe(1);
  });
});
