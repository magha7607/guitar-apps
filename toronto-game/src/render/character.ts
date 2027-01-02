import * as THREE from "three";
import { itemById } from "../core/catalog";
import type { Emote, Look, Worn } from "../core/types";
import { Batch, solidMat, starGeo, UNIT } from "./kit";

export type Rig = {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  wings?: THREE.Group;
  phase: number;
};
export type Pose = "idle" | "walk" | "run" | "air" | "ride" | Emote;

const NO_WEAR: Worn = { top: null, bottom: null, shoes: null, extra: null };
const star = starGeo(1, 0.3);

function part(b: Batch, x: number, y: number, z: number, parent: THREE.Object3D) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (!b.empty) g.add(b.mesh(solidMat));
  parent.add(g);
  return g;
}
const shade = (c: string, f: number) => "#" + new THREE.Color(c).multiplyScalar(f).getHexString();

export function makeRig(look: Look, worn: Worn = NO_WEAR): Rig {
  const top = itemById(worn.top);
  const bot = itemById(worn.bottom);
  const shoe = itemById(worn.shoes);
  const extra = itemById(worn.extra);
  const tc = top?.color ?? look.top;
  const ta = top?.accent ?? shade(look.top, 0.8);
  const ts = top?.shape ?? "tee";
  const bc = bot?.color ?? look.bottom;
  const ba = bot?.accent ?? shade(look.bottom, 0.75);
  const bs = bot?.shape ?? "pants";
  const sc = shoe?.color ?? "#f5f5f5";
  const sa = shoe?.accent ?? "#c9c9d6";
  const ss = shoe?.shape ?? "sneakers";

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Torso
  const t = new Batch();
  t.add(UNIT.taper, tc, 0, 1.1, 0, 0.56, 0.52, 0.36);
  t.add(UNIT.ball, tc, 0, 1.35, 0, 0.6, 0.2, 0.32);
  t.add(UNIT.cyl, tc, 0, 1.3, 0, 0.5, 0.12, 0.31);
  t.cyl(look.skin, 0, 1.4, 0, 0.08, 0.14);
  t.add(UNIT.cyl, bc, 0, 0.82, 0, 0.5, 0.16, 0.33);
  if (bs === "skirt") {
    t.add(UNIT.taper, bc, 0, 0.68, 0, 0.82, 0.36, 0.66);
    t.add(UNIT.cyl, ba, 0, 0.51, 0, 0.83, 0.05, 0.67);
  } else t.add(UNIT.cyl, ba, 0, 0.88, 0, 0.53, 0.05, 0.35);
  if (ts === "jacket") {
    t.box(ta, 0, 0.86, 0.165, 0.14, 0.52, 0.04);
    t.add(UNIT.cyl, ta, 0, 1.42, 0, 0.34, 0.08, 0.3);
    t.add(UNIT.cyl, ta, 0, 0.88, 0, 0.58, 0.07, 0.38);
    t.add(star, ta, 0, 1.15, -0.17, 0.13, 0.13, 0.1);
  } else if (ts === "hoodie") {
    t.ball(shade(tc, 0.85), 0, 1.42, -0.17, 0.2, 0.7);
    t.box(shade(tc, 0.82), 0, 0.92, 0.17, 0.28, 0.14, 0.04);
    t.box(ta, -0.06, 1.2, 0.165, 0.025, 0.16, 0.03);
    t.box(ta, 0.06, 1.2, 0.165, 0.025, 0.16, 0.03);
  } else if (ts === "sequin") {
    for (let i = 0; i < 26; i += 1) {
      const a = i * 2.4;
      const y = 0.9 + (i / 26) * 0.46;
      const r = 0.28 - (y - 0.9) * 0.14;
      t.add(UNIT.box, i % 2 ? ta : "#ffffff", Math.cos(a) * r, y, Math.sin(a) * r * 0.65, 0.06, 0.06, 0.06, a);
    }
  } else if (top?.starlight) {
    t.add(star, ta, 0, 1.15, 0.165, 0.12, 0.12, 0.1);
    t.add(star, ta, 0, 1.15, -0.165, 0.12, 0.12, 0.1);
  } else t.add(UNIT.cyl, ta, 0, 1.18, 0, 0.5, 0.07, 0.33);

  if (extra?.shape === "backpack") {
    t.box(extra.color, 0, 0.95, -0.28, 0.4, 0.42, 0.2);
    t.box(extra.accent, 0, 1.0, -0.39, 0.26, 0.14, 0.04);
    for (const s of [-1, 1]) {
      t.add(UNIT.cone, extra.color, s * 0.13, 1.43, -0.28, 0.14, 0.14, 0.1);
      t.box(extra.accent, s * 0.14, 1.0, 0, 0.05, 0.42, 0.36);
    }
  }
  body.add(t.mesh(solidMat));

  let wings: THREE.Group | undefined;
  if (extra?.shape === "wings") {
    wings = new THREE.Group();
    wings.position.set(0, 1.2, -0.2);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const w = new Batch();
      w.add(UNIT.ball, extra.color, s * 0.38, 0.18, 0, 0.6, 0.42, 0.03, 0, 0, s * 0.5);
      w.add(UNIT.ball, extra.accent, s * 0.28, -0.18, 0, 0.4, 0.28, 0.03, 0, 0, -s * 0.5);
      wings.add(w.mesh(mat, false));
    }
    body.add(wings);
  }

  // Head
  const h = new Batch();
  const hc = look.hair;
  h.add(UNIT.ball, look.skin, 0, 0.24, 0, 0.56, 0.54, 0.52);
  for (const s of [-1, 1]) {
    h.add(UNIT.ball, "#2a1b2e", s * 0.1, 0.24, 0.235, 0.075, 0.1, 0.04);
    h.add(UNIT.ball, "#ffffff", s * 0.1 + 0.015, 0.265, 0.255, 0.028, 0.028, 0.02);
    h.add(UNIT.ball, "#ff8fa3", s * 0.17, 0.16, 0.19, 0.08, 0.05, 0.04, s * 0.6);
  }
  h.add(new THREE.TorusGeometry(0.05, 0.012, 4, 8, Math.PI), "#8c2f45", 0, 0.15, 0.245, 1, 1, 1, 0, 0, Math.PI);
  const cap = (r = 0.6) => h.add(UNIT.dome, hc, 0, 0.27, -0.01, r, r * 1.05, r * 0.97, 0, -0.28);
  const back = (len: number) => h.add(UNIT.ball, hc, 0, 0.26 - len / 2 + 0.1, -0.13, 0.6, 0.4 + len, 0.36);
  switch (look.style) {
    case "long": cap(); back(0.5); for (const s of [-1, 1]) h.add(UNIT.ball, hc, s * 0.26, 0.08, -0.02, 0.13, 0.55, 0.2); break;
    case "bob": cap(0.62); back(0.22); for (const s of [-1, 1]) h.add(UNIT.ball, hc, s * 0.27, 0.18, 0, 0.14, 0.36, 0.3); break;
    case "buns": cap(); back(0.05); for (const s of [-1, 1]) h.ball(hc, s * 0.22, 0.52, -0.04, 0.13); break;
    case "ponytail": cap(); back(0.05); h.ball("#ff5c8a", 0, 0.4, -0.29, 0.07); h.add(UNIT.ball, hc, 0, 0.18, -0.4, 0.18, 0.5, 0.18, 0, 0.3); break;
    case "curly":
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        const front = Math.cos(a) > 0.5;
        h.ball(hc, Math.sin(a) * 0.27, front ? 0.47 : 0.3 + (i % 2) * 0.1, Math.cos(a) * 0.25 - 0.03, 0.14, 1, UNIT.ico);
      }
      h.ball(hc, 0, 0.52, -0.03, 0.22, 0.7, UNIT.ico);
      break;
    case "short": cap(0.59); h.add(UNIT.ball, hc, 0, 0.3, -0.12, 0.56, 0.36, 0.34); break;
    case "scarf":
      h.add(UNIT.ball, hc, 0, 0.27, -0.07, 0.66, 0.66, 0.6);
      h.add(UNIT.taper, hc, 0, -0.06, -0.03, 0.66, 0.26, 0.5);
      h.add(new THREE.TorusGeometry(0.25, 0.05, 6, 16), hc, 0, 0.24, 0.13, 1, 1.08, 1);
      break;
  }
  if (extra) {
    const { color: c, accent: a } = extra;
    if (extra.shape === "clip") h.add(star, c, 0.2, 0.46, 0.16, 0.1, 0.1, 0.12, 0.5);
    if (extra.shape === "shades") {
      for (const s of [-1, 1]) {
        h.add(UNIT.ball, c, s * 0.11, 0.25, 0.26, 0.19, 0.16, 0.05);
        h.add(UNIT.ball, a, s * 0.11, 0.25, 0.28, 0.13, 0.1, 0.03);
      }
      h.box(c, 0, 0.26, 0.27, 0.1, 0.03, 0.03);
    }
    if (extra.shape === "headphones") {
      h.add(new THREE.TorusGeometry(0.33, 0.035, 6, 16, Math.PI), c, 0, 0.27, 0);
      for (const s of [-1, 1]) {
        h.add(UNIT.cyl, c, s * 0.33, 0.25, 0, 0.2, 0.1, 0.2, 0, 0, Math.PI / 2);
        h.add(UNIT.cyl, a, s * 0.385, 0.25, 0, 0.1, 0.02, 0.1, 0, 0, Math.PI / 2);
      }
    }
    if (extra.shape === "beret") {
      h.add(UNIT.ball, c, 0.05, 0.53, -0.02, 0.66, 0.2, 0.62, 0, 0, -0.2);
      h.ball(a, 0.08, 0.64, -0.02, 0.04);
    }
    if (extra.shape === "crown") {
      h.cyl(c, 0, 0.5, 0, 0.2, 0.12);
      for (let i = 0; i < 6; i += 1) {
        const an = (i / 6) * Math.PI * 2;
        h.add(UNIT.cone, c, Math.sin(an) * 0.17, 0.69, Math.cos(an) * 0.17, 0.1, 0.16, 0.1);
        h.ball(a, Math.sin(an) * 0.2, 0.56, Math.cos(an) * 0.2, 0.035);
      }
    }
  }
  const head = part(h, 0, 1.48, 0, body);

  const arm = (s: number) => {
    const b = new Batch();
    const long = ts === "jacket" || ts === "hoodie";
    b.ball(tc, 0, -0.03, 0, 0.1);
    b.add(UNIT.cyl, long ? tc : ts === "sequin" ? look.skin : tc, 0, -0.13, 0, 0.17, 0.22, 0.17);
    b.add(UNIT.cyl, long ? tc : look.skin, 0, -0.34, 0, long ? 0.16 : 0.13, 0.24, long ? 0.16 : 0.13);
    if (long) b.add(UNIT.cyl, ta, 0, -0.45, 0, 0.17, 0.05, 0.17);
    b.ball(look.skin, 0, -0.52, 0, 0.085);
    return part(b, s * 0.29, 1.35, 0, body);
  };
  const leg = (s: number) => {
    const b = new Batch();
    const upper = bs === "skirt" ? look.skin : bc;
    const lower = bs === "pants" ? bc : look.skin;
    b.add(UNIT.cyl, upper, 0, -0.2, 0, bs === "skirt" ? 0.16 : 0.21, 0.4, bs === "skirt" ? 0.16 : 0.21);
    b.add(UNIT.cyl, lower, 0, -0.52, 0, bs === "pants" ? 0.19 : 0.15, 0.3, bs === "pants" ? 0.19 : 0.15);
    if (bs === "pants" && bot) b.box(ba, s * 0.1, -0.62, 0, 0.03, 0.55, 0.06);
    if (ss === "boots") {
      b.add(UNIT.cyl, sc, 0, -0.56, 0, 0.23, 0.34, 0.23);
      b.add(UNIT.cyl, sa, 0, -0.41, 0, 0.25, 0.05, 0.25);
      b.box(sc, 0, -0.8, 0.05, 0.22, 0.14, 0.34);
    } else if (ss === "flats") {
      b.add(UNIT.ball, sc, 0, -0.74, 0.05, 0.2, 0.13, 0.32);
      b.ball(sa, 0, -0.69, 0.13, 0.04);
    } else {
      b.box(sc, 0, -0.76, 0.05, 0.22, 0.14, 0.34);
      b.box(sa, 0, -0.8, 0.05, 0.24, 0.06, 0.36);
    }
    return part(b, s * 0.13, 0.8, 0, body);
  };
  return { root, body, head, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1), wings, phase: Math.random() * 6 };
}

export function disposeRig(r: Rig) {
  r.root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      if (o.material !== solidMat) (o.material as THREE.Material).dispose();
    }
  });
  r.root.removeFromParent();
}

export function animate(r: Rig, pose: Pose, t: number, dt: number) {
  const k = Math.min(1, dt * 14);
  let aL = 0, aR = 0, zL = 0.08, zR = -0.08, lL = 0, lR = 0, y = 0, spin = 0, tilt = 0, nod = 0, lean = 0;
  switch (pose) {
    case "walk":
    case "run": {
      r.phase += dt * (pose === "run" ? 14 : 10);
      const s = Math.sin(r.phase) * (pose === "run" ? 1 : 0.65);
      aL = s; aR = -s; lL = -s; lR = s;
      y = Math.abs(Math.cos(r.phase)) * 0.07;
      lean = pose === "run" ? 0.16 : 0.05;
      break;
    }
    case "air": aL = aR = -2.6; zL = 0.4; zR = -0.4; lL = -0.7; lR = 0.3; break;
    case "ride": aL = aR = -1.15; zL = -0.1; zR = 0.1; lL = -0.25; lR = 0.15; lean = 0.1; break;
    case "wave": zR = -2.6 + Math.sin(t * 10) * 0.3; tilt = Math.sin(t * 5) * 0.08; break;
    case "cheer": zL = 2.6 + Math.sin(t * 12) * 0.2; zR = -zL; y = Math.abs(Math.sin(t * 7)) * 0.35; break;
    case "spin": zL = 1.5; zR = -1.5; spin = t * 9; y = 0.15; break;
    case "dance": {
      const s = Math.sin(t * 8);
      zL = 1.2 + s; zR = -1.2 + s; aL = -0.6 * s; aR = 0.6 * s;
      lL = Math.max(0, s) * -0.6; lR = Math.max(0, -s) * -0.6;
      y = Math.abs(s) * 0.12; tilt = s * 0.15; spin = Math.sin(t * 4) * 0.5;
      break;
    }
    default:
      y = Math.sin(t * 2 + r.phase) * 0.012;
      zL = 0.08 + Math.sin(t * 2 + r.phase) * 0.03; zR = -zL;
      nod = Math.sin(t * 0.7 + r.phase) * 0.25;
  }
  const to = (o: THREE.Object3D, ax: "x" | "y" | "z", val: number) => { o.rotation[ax] += (val - o.rotation[ax]) * k; };
  to(r.armL, "x", aL); to(r.armR, "x", aR); to(r.armL, "z", zL); to(r.armR, "z", zR);
  to(r.legL, "x", lL); to(r.legR, "x", lR);
  to(r.head, "z", tilt); to(r.head, "y", nod); to(r.body, "x", lean);
  if (pose === "spin") r.body.rotation.y = spin % (Math.PI * 2);
  else { r.body.rotation.y = ((r.body.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI; to(r.body, "y", spin); }
  r.body.position.y += (y - r.body.position.y) * Math.min(1, dt * 20);
  if (r.wings) r.wings.children.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.3 + Math.sin(t * 10) * 0.3); });
}

/** Cheap merged figure for crowds and pedestrians. */
export function crowdGeo(shirt: string, skin: string, hair: string, pants = "#34405e") {
  const b = new Batch();
  b.box(pants, 0, 0, 0, 0.4, 0.8, 0.26);
  b.add(UNIT.taper, shirt, 0, 1.1, 0, 0.56, 0.62, 0.36);
  b.ball(skin, 0, 1.68, 0, 0.28, 1, UNIT.ico);
  b.add(UNIT.ico, hair, 0, 1.8, -0.06, 0.6, 0.45, 0.58);
  b.box(shirt, 0.34, 0.85, 0, 0.14, 0.5, 0.14);
  b.box(shirt, -0.34, 0.85, 0, 0.14, 0.5, 0.14);
  return b.geometry();
}
