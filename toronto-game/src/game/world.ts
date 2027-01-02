import * as THREE from "three";
import { LOC, PHOTO_SPOTS, SPARKS, STATION_PAD_OFFSET_X, STATIONS } from "./locations";

export type Collider = { minX: number; maxX: number; minZ: number; maxZ: number };

export type World = {
  scene: THREE.Scene;
  colliders: Collider[];
  scooter: THREE.Group;
  car: THREE.Group;
  marker: THREE.Mesh;
  sparkMeshes: Map<string, THREE.Mesh>;
  update: (time: number) => void;
};

function lambert(color: number | string): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color });
}

function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = fg;
  ctx.font = "bold 44px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function windowTexture(wall: string, glass: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = glass;
  for (let y = 6; y < 58; y += 14) {
    for (let x = 6; x < 58; x += 14) {
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBox(
  scene: THREE.Scene,
  colliders: Collider[],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  color: string,
  collide = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  mesh.position.set(x, h / 2, z);
  scene.add(mesh);
  if (collide) {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }
  return mesh;
}

function addBuilding(
  scene: THREE.Scene,
  colliders: Collider[],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  wall: string,
): void {
  const texture = windowTexture(wall, "#d9f1ff");
  texture.repeat.set(Math.max(1, w / 4), Math.max(1, h / 4));
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ map: texture }),
  );
  mesh.position.set(x, h / 2, z);
  scene.add(mesh);
  colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
}

function addSign(
  scene: THREE.Scene,
  text: string,
  x: number,
  y: number,
  z: number,
  bg: string,
  fg = "#fff",
  rotY = 0,
  w = 6.2,
  h = 1.5,
): void {
  const material = new THREE.MeshLambertMaterial({ map: signTexture(text, bg, fg) });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  front.position.set(x, y, z);
  front.rotation.y = rotY;
  scene.add(front);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  back.position.set(x, y, z);
  back.rotation.y = rotY + Math.PI;
  scene.add(back);
}

function addTree(scene: THREE.Scene, x: number, z: number): void {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.2, 6), lambert("#6b4226"));
  trunk.position.set(x, 0.6, z);
  scene.add(trunk);
  const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), lambert("#3f8f4a"));
  leaves.position.set(x, 2.2, z);
  scene.add(leaves);
}

function addLamp(scene: THREE.Scene, x: number, z: number): void {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), lambert("#333844"));
  pole.position.set(x, 1.6, z);
  scene.add(pole);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), lambert("#ffe9a3"));
  bulb.position.set(x, 3.3, z);
  scene.add(bulb);
}

function addRoad(scene: THREE.Scene, x: number, z: number, w: number, d: number, color = "#3d424c"): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), lambert(color));
  mesh.position.set(x, 0.03, z);
  scene.add(mesh);
}

function makeVehicle(color: string, kind: "scooter" | "car"): THREE.Group {
  const group = new THREE.Group();
  if (kind === "scooter") {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 1.3), lambert(color));
    deck.position.y = 0.28;
    group.add(deck);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), lambert("#222"));
    stem.position.set(0, 0.7, 0.5);
    group.add(stem);
    const bars = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.08), lambert("#222"));
    bars.position.set(0, 1.08, 0.5);
    group.add(bars);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 3.1), lambert(color));
    body.position.y = 0.5;
    group.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), lambert("#d7eefc"));
    cabin.position.set(0, 0.95, -0.15);
    group.add(cabin);
  }
  return group;
}

function addNeedle(scene: THREE.Scene, colliders: Collider[]): void {
  const x = 5;
  const z = -30;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 4, 10), lambert("#d9dde6"));
  base.position.set(x, 2, z);
  scene.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 36, 10), lambert("#eef2f7"));
  shaft.position.set(x, 22, z);
  scene.add(shaft);
  for (const y of [12, 18, 24]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.4, 1.1, 10), lambert("#e85d75"));
    band.position.set(x, y, z);
    scene.add(band);
  }
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 2.4, 12), lambert("#ff8fb8"));
  pod.position.set(x, 30, z);
  scene.add(pod);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 12, 8), lambert("#f4d27a"));
  antenna.position.set(x, 37, z);
  scene.add(antenna);
  colliders.push({ minX: x - 3.6, maxX: x + 3.6, minZ: z - 3.6, maxZ: z + 3.6 });
  addSign(scene, "SKY NEEDLE", x - 6.5, 5.2, z + 5.5, "#1b2a4a", "#f4d27a", 0, 5.4, 1.3);
}

function addStation(scene: THREE.Scene, colliders: Collider[], x: number, z: number, name: string): void {
  addBox(scene, colliders, x, z, 8, 4, 3.2, "#2f6f8f");
  addSign(scene, name, x, 4.2, z + 2.2, "#123044", "#9be7ff", 0, 5.6, 1.3);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 1.2), lambert("#8a9099"));
  rail.position.set(x, 0.12, z - 3.4);
  scene.add(rail);
}

export function createWorld(): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#8ec4ea");
  scene.fog = new THREE.Fog("#8ec4ea", 70, 210);

  const hemi = new THREE.HemisphereLight("#fff4dc", "#6d8f62", 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff1cf", 1.15);
  sun.position.set(-40, 60, 20);
  scene.add(sun);

  const colliders: Collider[] = [];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), lambert("#79b56a"));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-40, 0, 60);
  scene.add(ground);

  const lake = new THREE.Mesh(new THREE.PlaneGeometry(280, 70), lambert("#3a8fbf"));
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-20, 0.02, -62);
  scene.add(lake);

  const shore = new THREE.Mesh(new THREE.BoxGeometry(220, 0.08, 10), lambert("#d8c39a"));
  shore.position.set(-10, 0.04, -32);
  scene.add(shore);

  addRoad(scene, -8, 40, 8, 150);
  addRoad(scene, -8, -8, 8, 40);
  addRoad(scene, 0, 12, 150, 8);
  addRoad(scene, -10, -22, 180, 7, "#4a5160");
  addRoad(scene, -50, 94, 230, 10, "#353942");
  addRoad(scene, -8, 140, 10, 90, "#353942");
  addRoad(scene, -90, 94, 12, 10, "#353942");
  addRoad(scene, -150, 94, 40, 28);

  const downtown: [number, number, number, number, number, string][] = [
    [22, 28, 12, 12, 16, "#c97b84"],
    [22, 46, 12, 12, 20, "#7aa0c4"],
    [40, 28, 12, 12, 14, "#d2b48c"],
    [40, 46, 12, 12, 22, "#8fbc8f"],
    [-36, 42, 12, 12, 18, "#c9a0dc"],
    [-36, -2, 12, 12, 15, "#e0a96d"],
    [8, 28, 10, 12, 24, "#6d8ea0"],
    [8, 46, 10, 12, 19, "#b5838d"],
    [-52, 4, 12, 12, 17, "#7d9d7a"],
    [-20, 42, 12, 12, 21, "#d9896a"],
    [56, 12, 12, 12, 13, "#89a7c2"],
    [-64, 28, 12, 12, 16, "#c2b280"],
  ];
  for (const [x, z, w, d, h, color] of downtown) {
    addBuilding(scene, colliders, x, z, w, d, h, color);
  }

  addNeedle(scene, colliders);

  addBuilding(scene, colliders, -48, 28, 22, 16, 10, "#f2c6de");
  addSign(scene, "SPARKLE GALLERIA", -48, 11.4, 19.6, "#7a2d5a", "#ffe6f4", 0, 8.4, 1.6);

  const arena = new THREE.Mesh(new THREE.CylinderGeometry(12, 13, 8, 16), lambert("#4d6d9a"));
  arena.position.set(40, 4, 4);
  scene.add(arena);
  colliders.push({ minX: 27, maxX: 53, minZ: -9, maxZ: 15.2 });
  const roof = new THREE.Mesh(new THREE.SphereGeometry(8.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lambert("#7ea0c9"));
  roof.position.set(40, 8, 4);
  scene.add(roof);
  addSign(scene, "LAKESIDE ARENA", 34, 6.4, 18.6, "#1b2a4a", "#9be7ff", 0, 7.2, 1.5);

  const plaza = new THREE.Mesh(new THREE.BoxGeometry(18, 0.08, 16), lambert("#cfc6b8"));
  plaza.position.set(-22, 0.05, 12);
  scene.add(plaza);
  addSign(scene, "SPARK SQUARE", -22, 4.8, 19.6, "#222831", "#ffd166", Math.PI, 6.4, 1.4);
  addBox(scene, colliders, -16, 18, 1.2, 1.2, 5.5, "#333", true);
  addBox(scene, colliders, -28, 18, 1.2, 1.2, 5.5, "#333", true);
  addSign(scene, "STARLIGHT", -16, 6.2, 17.3, "#ff5d8f", "#fff", Math.PI, 5.4, 2.2);
  addSign(scene, "4 MEMBERS", -28, 6.2, 17.3, "#3d5a80", "#fff", Math.PI, 5.4, 2.2);

  const pier = new THREE.Mesh(new THREE.BoxGeometry(8, 0.3, 18), lambert("#b08968"));
  pier.position.set(30, 0.15, -38);
  scene.add(pier);
  for (const z of [-32, -38, -44]) {
    addBox(scene, colliders, 34.2, z, 0.25, 0.25, 1.1, "#8a6239", false);
    addBox(scene, colliders, 25.8, z, 0.25, 0.25, 1.1, "#8a6239", false);
  }

  addStation(scene, colliders, LOC.downtownStation.x, LOC.downtownStation.z, "LAKE LINE");
  addStation(scene, colliders, LOC.ridgeStation.x, LOC.ridgeStation.z, "RIDGE HILL");
  addStation(scene, colliders, LOC.whitbyStation.x, LOC.whitbyStation.z, "WHITBY");

  for (const [x, z] of [
    [0, 168],
    [-16, 168],
    [0, 184],
    [-28, 176],
    [8, 176],
  ] as const) {
    addBuilding(scene, colliders, x, z, 8, 8, 6, "#d9b48f");
    addTree(scene, x - 6, z + 5);
  }
  addSign(scene, "LANTERN GROVE", -20, 5.4, 186, "#3d2a55", "#ffe6a3", Math.PI, 6.4, 1.4);
  addBox(scene, colliders, -20, 180, 10, 6, 1.2, "#6b4c9a", false);
  const groveStage = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 6), lambert("#6b4c9a"));
  groveStage.position.set(-20, 0.6, 180);
  scene.add(groveStage);

  addBuilding(scene, colliders, -154, 108, 10, 8, 5, "#8fb8c9");
  addSign(scene, "WHITBY PIER", -154, 6.2, 103.5, "#1b4d5c", "#d7f6ff", Math.PI, 6.2, 1.4);
  const whitbyPier = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 12), lambert("#b08968"));
  whitbyPier.position.set(-160, 0.15, 92);
  scene.add(whitbyPier);

  addSign(scene, "ENCORE #3", -54, 4.4, 20.4, "#7a2d5a", "#fff", Math.PI, 5.2, 1.3);
  addSign(scene, "LIGHTS: 2", -4.5, 3.6, -23.2, "#1b2a4a", "#f4d27a", 0, 4.4, 1.2);
  addSign(scene, "401 EAST", -70, 3.4, 88.4, "#1f6b3a", "#fff", 0, 5.2, 1.3);
  addSign(scene, "404 NORTH", -14.8, 3.4, 110, "#1f6b3a", "#fff", -Math.PI / 2, 5.2, 1.3);

  for (let i = 0; i < 18; i += 1) {
    addTree(scene, 60 - i * 8, -26);
    addLamp(scene, 50 - i * 8, 16);
  }
  for (let i = 0; i < 10; i += 1) {
    addTree(scene, -4, 100 + i * 8);
    addTree(scene, -40 - i * 10, 100);
  }

  const photoRings: THREE.Mesh[] = [];
  for (const spot of PHOTO_SPOTS) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.12, 8, 20),
      lambert("#ffe066"),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(spot.x, 0.2, spot.z);
    scene.add(ring);
    photoRings.push(ring);
  }

  const sparkMeshes = new Map<string, THREE.Mesh>();
  for (const spark of SPARKS) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), lambert("#ffe066"));
    mesh.position.set(spark.x, 1.1, spark.z);
    scene.add(mesh);
    sparkMeshes.set(spark.id, mesh);
  }

  const scooter = makeVehicle("#ff6fae", "scooter");
  scooter.position.set(LOC.scooter.x, 0, LOC.scooter.z);
  scene.add(scooter);

  const car = makeVehicle("#5ec8c0", "car");
  car.position.set(LOC.car.x, 0, LOC.car.z);
  scene.add(car);

  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), lambert("#ff4f8b"));
  marker.position.set(LOC.lila.x, 3.2, LOC.lila.z);
  scene.add(marker);

  for (const station of STATIONS) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.12, 12), lambert("#9be7ff"));
    pad.position.set(station.x + STATION_PAD_OFFSET_X, 0.08, station.z);
    scene.add(pad);
  }

  return {
    scene,
    colliders,
    scooter,
    car,
    marker,
    sparkMeshes,
    update: (time: number) => {
      marker.position.y = 3.2 + Math.sin(time * 3) * 0.25;
      marker.rotation.y = time;
      for (const mesh of sparkMeshes.values()) {
        mesh.rotation.y = time * 1.6;
        mesh.position.y = 1.1 + Math.sin(time * 2 + mesh.position.x) * 0.15;
      }
      for (const ring of photoRings) ring.rotation.z = time * 0.4;
      lake.position.y = 0.02 + Math.sin(time * 0.8) * 0.03;
    },
  };
}

export function resolveCollision(x: number, z: number, radius: number, colliders: Collider[]): { x: number; z: number } {
  let nx = x;
  let nz = z;
  for (const box of colliders) {
    const nearestX = Math.max(box.minX, Math.min(nx, box.maxX));
    const nearestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
    const dx = nx - nearestX;
    const dz = nz - nearestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq === 0) {
        const left = Math.abs(nx - box.minX);
        const right = Math.abs(box.maxX - nx);
        const down = Math.abs(nz - box.minZ);
        const up = Math.abs(box.maxZ - nz);
        const smallest = Math.min(left, right, down, up);
        if (smallest === left) nx = box.minX - radius;
        else if (smallest === right) nx = box.maxX + radius;
        else if (smallest === down) nz = box.minZ - radius;
        else nz = box.maxZ + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const push = (radius - dist) / dist;
        nx += dx * push;
        nz += dz * push;
      }
    }
  }

  const onWestPier = nx > 25 && nx < 35 && nz > -48 && nz < -30;
  const onWhitbyPier = nx > -164 && nx < -156 && nz > 85 && nz < 99;
  if (nz < -34 && !onWestPier) nz = -34;
  if (nx > 78) nx = 78;
  if (nx < -172) nx = -172;
  if (nz > 192) nz = 192;
  if (nx < -148 && nz < 78 && !onWhitbyPier) {
    nz = Math.max(nz, 78);
  }
  return { x: nx, z: nz };
}
