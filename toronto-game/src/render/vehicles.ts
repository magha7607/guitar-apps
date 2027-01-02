import * as THREE from "three";
import { Batch, glowMat, glowSprite, solidMat, UNIT } from "./kit";

const wheel = (b: Batch, x: number, y: number, z: number, r: number, w: number) => {
  b.add(UNIT.cyl, "#23232e", x, y, z, r * 2, w, r * 2, 0, 0, Math.PI / 2);
  b.add(UNIT.cyl, "#d8dce8", x, y, z, r * 1.1, w + 0.04, r * 1.1, 0, 0, Math.PI / 2);
};

export function carBatch(b: Batch, color: string, x = 0, z = 0) {
  b.box(color, x, 0.35, z, 2, 0.65, 4);
  b.box(color, x, 0.95, z - 0.2, 1.7, 0.12, 2.2);
  b.box("#bfe6ff", x, 1.0, z - 0.2, 1.62, 0.55, 2.0);
  b.box(color, x, 1.52, z - 0.25, 1.7, 0.14, 1.7);
  for (const s of [-1, 1]) {
    b.box(color, x + s * 0.8, 1.0, z - 0.2, 0.08, 0.55, 0.14);
    wheel(b, x + s * 0.95, 0.4, z + 1.25, 0.4, 0.35);
    wheel(b, x + s * 0.95, 0.4, z - 1.25, 0.4, 0.35);
    b.box("#fff6c9", x + s * 0.62, 0.65, z + 2.0, 0.45, 0.2, 0.06);
    b.box("#ff3355", x + s * 0.65, 0.68, z - 2.0, 0.4, 0.18, 0.06);
  }
  b.box("#f4f4f8", x, 0.35, z + 2.02, 1.9, 0.18, 0.1);
  b.box("#f4f4f8", x, 0.35, z - 2.02, 1.9, 0.18, 0.1);
  return b;
}

export function makeCar(color: string) {
  const g = new THREE.Group();
  g.add(carBatch(new Batch(), color).mesh(solidMat));
  for (const s of [-1, 1]) {
    const l = glowSprite("#fff2b0", 1.6, 0.6);
    l.position.set(s * 0.62, 0.75, 2.15);
    g.add(l);
  }
  return g;
}

export function makeScooter(color: string, turbo: boolean) {
  const b = new Batch();
  b.box(color, 0, 0.18, 0, 0.36, 0.1, 1.3);
  wheel(b, 0, 0.16, 0.62, 0.16, 0.12);
  wheel(b, 0, 0.16, -0.62, 0.16, 0.12);
  b.add(UNIT.cyl, "#e8e8f0", 0, 0.75, 0.58, 0.07, 1.15, 0.07, 0, -0.12);
  b.box("#333344", 0, 1.3, 0.52, 0.7, 0.07, 0.07);
  if (turbo) for (const s of [-1, 1]) b.add(UNIT.cyl, "#ffc93c", s * 0.24, 0.3, -0.5, 0.14, 0.4, 0.14, 0, Math.PI / 2);
  const g = new THREE.Group();
  g.add(b.mesh(solidMat));
  return g;
}

export function makeStreetcar() {
  const b = new Batch();
  b.box("#e63946", 0, 0.4, 0, 2.5, 1.3, 12);
  b.box("#f8f8f8", 0, 1.7, 0, 2.5, 1.4, 12);
  b.box("#2b3a55", 0, 1.9, 0, 2.56, 0.95, 11.4);
  b.box("#2b3a55", 0, 1.8, 0, 2.1, 1.1, 12.06);
  b.box("#c9ced8", 0, 3.1, 0, 2.2, 0.3, 11);
  for (let i = -5; i <= 5; i += 2) b.box("#f8f8f8", 0, 1.9, i, 2.6, 0.95, 0.15);
  return b.mesh(solidMat);
}

export function makeTrain() {
  const b = new Batch();
  for (let i = -2; i <= 2; i += 1) {
    const x = i * 13;
    b.box("#f4f6f4", x, 0.6, 0, 12.4, 3.4, 3);
    b.box("#1f9e6e", x, 0.6, 0, 12.45, 1.1, 3.05);
    b.box("#26364f", x, 2.2, 0, 11.4, 0.9, 3.06);
    b.box("#1f9e6e", x, 3.5, 0, 12.45, 0.3, 3.05);
  }
  return b.mesh(solidMat);
}

export function makeBoat(color: string) {
  const b = new Batch();
  b.add(UNIT.ball, "#ffffff", 0, 0.3, 0, 2.4, 1.4, 7);
  b.cyl("#8a6a4a", 0, 0.5, 0.5, 0.1, 8);
  const s = new THREE.BufferGeometry();
  s.setAttribute("position", new THREE.Float32BufferAttribute([0, 1.5, 0.3, 0, 8.3, 0.3, 0, 1.5, -3, 0, 1.5, 0.3, 0, 1.5, -3, 0, 8.3, 0.3], 3));
  s.computeVertexNormals();
  b.add(s, color, 0, 0, 0);
  b.add(s, "#ffffff", 0, 1, 3.4, 1, 0.8, 0.8);
  return b.mesh(solidMat, false);
}

export function makeDrone() {
  const g = new THREE.Group();
  const b = new Batch();
  b.ball("#ffffff", 0, 0, 0, 0.28, 0.85);
  for (const s of [-1, 1]) b.add(UNIT.cyl, "#ff6fae", s * 0.36, 0.12, 0, 0.36, 0.03, 0.36);
  g.add(b.mesh(solidMat, false));
  const f = new Batch();
  f.add(UNIT.ball, "#2a2350", 0, 0, 0.17, 0.4, 0.26, 0.25);
  for (const s of [-1, 1]) f.ball("#7ef9ff", s * 0.08, 0.02, 0.29, 0.04);
  g.add(f.mesh(glowMat, false));
  return g;
}
