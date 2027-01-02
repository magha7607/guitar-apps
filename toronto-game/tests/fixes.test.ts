import * as THREE from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { LOC, PHOTO_SPOTS } from "../src/game/locations";
import { minimapArrowRotation, moveDirection, toMinimap } from "../src/game/orientation";
import { atArena, canBuyOutfit, deliveryStopAt, recoverMission } from "../src/game/progress";
import { defaultSave, loadSave, writeSave } from "../src/game/save";
import { MISSION_ORDER, SAVE_KEY, type SaveData } from "../src/game/types";
import { resolveCollision } from "../src/game/world";

const YAWS = [0, 0.7, Math.PI / 2, Math.PI, -2.1];

function camera(yaw: number) {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(-Math.sin(yaw) * 6, 3, -Math.cos(yaw) * 6);
  cam.lookAt(0, 2.4, 0);
  cam.updateMatrixWorld();
  return cam;
}

describe("orientation", () => {
  it("moves in the same direction as the camera view", () => {
    for (const yaw of YAWS) {
      const right = new THREE.Vector3().setFromMatrixColumn(camera(yaw).matrixWorld, 0);
      const d = moveDirection(yaw, 1, 0);
      expect(d.x * right.x + d.z * right.z).toBeCloseTo(1);
      const w = moveDirection(yaw, 0, 1);
      expect(w.x).toBeCloseTo(Math.sin(yaw));
      expect(w.z).toBeCloseTo(Math.cos(yaw));
    }
  });

  it("draws the minimap unmirrored with the arrow matching movement", () => {
    const o = toMinimap(0, 0, 260, 250);
    for (const yaw of YAWS) {
      const f = moveDirection(yaw, 0, 1);
      const r = moveDirection(yaw, 1, 0);
      const pf = toMinimap(f.x, f.z, 260, 250);
      const pr = toMinimap(r.x, r.z, 260, 250);
      const [fx, fy, rx, ry] = [pf.x - o.x, pf.y - o.y, pr.x - o.x, pr.y - o.y];
      // In y-down canvas space, right is forward rotated 90 degrees clockwise.
      expect(rx).toBeCloseTo(-fy);
      expect(ry).toBeCloseTo(fx);
      const a = minimapArrowRotation(yaw);
      expect(Math.sin(a)).toBeCloseTo(fx);
      expect(-Math.cos(a)).toBeCloseTo(fy);
    }
  });

  it("puts compass directions where the story says", () => {
    const at = (p: { x: number; z: number }) => toMinimap(p.x, p.z, 148, 148);
    expect(at(LOC.mallDoor).x).toBeGreaterThan(at(LOC.squareLook).x);
    expect(at(LOC.whitbyStation).x).toBeGreaterThan(at(LOC.downtownStation).x);
    expect(at(LOC.pierLook).x).toBeLessThan(at(LOC.needleLook).x);
    expect(at(LOC.ridgeStation).y).toBeLessThan(at(LOC.downtownStation).y);
  });

  it("keeps every location inside the map bounds", () => {
    for (const p of [...Object.values(LOC), ...PHOTO_SPOTS]) {
      expect(resolveCollision(p.x, p.z, 0.45, [])).toEqual({ x: p.x, z: p.z });
    }
    expect(resolveCollision(LOC.pierLook.x, -45, 0.45, []).z).toBe(-45);
  });
});

const stuck = (done: number): SaveData => ({
  ...defaultSave(),
  mission: "viral",
  completed: MISSION_ORDER.slice(0, done),
  wearingOutfit: true,
  filmed: ["needle", "square", "pier"],
});

describe("outfit and recovery", () => {
  it("allows buying an outfit only once", () => {
    expect(canBuyOutfit(defaultSave())).toBe(true);
    expect(canBuyOutfit({ ...defaultSave(), mission: "backstage", completed: MISSION_ORDER.slice(0, 3), wearingOutfit: true })).toBe(false);
    expect(canBuyOutfit({ ...defaultSave(), wearingOutfit: true })).toBe(false);
  });

  it("restores the mission a stuck save had reached", () => {
    expect(recoverMission(stuck(3)).mission).toBe("backstage");
    expect(recoverMission(stuck(4)).mission).toBe("pattern");
    expect(recoverMission(stuck(5)).mission).toBe("finale");
    expect(recoverMission(stuck(6)).mission).toBe("finale");
  });

  it("leaves healthy saves alone", () => {
    const healthy: SaveData = { ...stuck(1), filmed: ["needle"] };
    expect(recoverMission(healthy)).toEqual(healthy);
    const fresh = defaultSave();
    expect(recoverMission(fresh)).toEqual(fresh);
  });
});

describe("loading saves", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
    });
  });

  it("migrates and recovers an old stuck save once", () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...stuck(3), version: 1, x: 48, z: 18, yaw: 0.5 }));
    const loaded = loadSave()!;
    expect(loaded).toMatchObject({ version: 2, mission: "backstage", x: LOC.mallDoor.x, z: 18, yaw: -0.5 });
    writeSave(loaded);
    expect(loadSave()).toEqual(loaded);
  });
});

describe("arena door", () => {
  const spots = [LOC.arenaDoor, LOC.arenaDrop, { x: LOC.arenaDoor.x, z: 21 }, { x: LOC.arenaDoor.x - 3, z: 16.5 }];

  it("is never blocked by the delivery stop outside the route mission", () => {
    for (const spot of spots) {
      expect(atArena(spot)).toBe(true);
      for (const mission of MISSION_ORDER.filter((m) => m !== "route")) {
        expect(deliveryStopAt(spot, mission)).toBeNull();
      }
    }
  });

  it("accepts the delivery anywhere the arena prompt shows", () => {
    for (const spot of spots) expect(deliveryStopAt(spot, "route")).toBe("arena");
    expect(deliveryStopAt(LOC.spawn, "route")).toBeNull();
  });
});
