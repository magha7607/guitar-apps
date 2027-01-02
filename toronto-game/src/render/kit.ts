import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const tmpColor = new THREE.Color();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);

export const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.CylinderGeometry(0, 0.5, 1, 10),
  cone4: new THREE.CylinderGeometry(0, 0.7071, 1, 4).rotateY(Math.PI / 4),
  taper: new THREE.CylinderGeometry(0.36, 0.5, 1, 12),
  ball: new THREE.SphereGeometry(0.5, 12, 9),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
  ico0: new THREE.IcosahedronGeometry(0.5, 0),
  lowCyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true),
  lowCone: new THREE.CylinderGeometry(0, 0.5, 1, 7, 1, true),
  dome: new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
};

/** Collects coloured primitives and merges them into a single draw call. */
export class Batch {
  private parts: THREE.BufferGeometry[] = [];
  /** Optional frame that later parts are placed in. */
  frame: THREE.Matrix4 | null = null;
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, "YXZ")), one.set(sx, sy, sz));
    g.applyMatrix4(m4);
    if (this.frame) g.applyMatrix4(this.frame);
    tmpColor.set(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) tmpColor.toArray(arr, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }
  /** Box resting on y. */
  box(c: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    return this.add(UNIT.box, c, x, y + h / 2, z, w, h, d, ry);
  }
  cyl(c: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, h: number, geo: THREE.BufferGeometry = UNIT.cyl) {
    return this.add(geo, c, x, y + h / 2, z, r * 2, h, r * 2);
  }
  ball(c: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, sy = 1, geo: THREE.BufferGeometry = UNIT.ball) {
    return this.add(geo, c, x, y, z, r * 2, r * 2 * sy, r * 2);
  }
  get empty() { return this.parts.length === 0; }
  geometry(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
  mesh(mat: THREE.Material, shadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(), mat);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function signTex(text: string, bg: string, fg = "#fff", w = 512, h = 128, sub?: string) {
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.globalAlpha = 0.5;
    c.lineWidth = 6;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.globalAlpha = 1;
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    let size = sub ? h * 0.4 : h * 0.56;
    c.font = `900 ${size}px ${FONT}`;
    const mw = c.measureText(text).width;
    if (mw > w - 48) size *= (w - 48) / mw;
    c.font = `900 ${size}px ${FONT}`;
    c.fillText(text, w / 2, sub ? h * 0.4 : h / 2 + 2);
    if (sub) {
      c.font = `700 ${h * 0.2}px ${FONT}`;
      c.fillText(sub, w / 2, h * 0.74, w - 48);
    }
  });
}

export function sign(text: string, w: number, h: number, bg: string, fg = "#fff", sub?: string, double = false): THREE.Object3D {
  const tex = signTex(text, bg, fg, 512, Math.round((512 * h) / w), sub);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const geo = new THREE.PlaneGeometry(w, h);
  const g = new THREE.Group();
  const a = new THREE.Mesh(geo, mat);
  a.position.z = 0.06;
  g.add(a);
  if (double) {
    const b = new THREE.Mesh(geo, mat);
    b.rotation.y = Math.PI;
    b.position.z = -0.06;
    g.add(b);
  }
  return g;
}

let glow: THREE.Texture | null = null;
export function glowTex() {
  glow ??= canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  return glow;
}
export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
}

export function label(text: string, color = "#ffffff"): THREE.Sprite {
  const tex = canvasTex(256, 64, (c) => {
    c.font = `800 30px ${FONT}`;
    const w = Math.min(250, c.measureText(text).width + 32);
    c.fillStyle = "rgba(30,20,60,0.72)";
    rrect(c, (256 - w) / 2, 8, w, 48, 24);
    c.fill();
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 128, 34, 230);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(3.2, 0.8, 1);
  return s;
}

export function starShape(r = 1, inner = 0.45, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i += 1) {
    const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}
export const starGeo = (r = 1, depth = 0.2) => new THREE.ExtrudeGeometry(starShape(r), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);

export function rrect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
