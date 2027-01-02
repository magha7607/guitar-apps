import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BUILDINGS, CLUES, LANDMARKS, LOC, PIERS, PLAZAS, ROADS, roadRect, SPARKS, SPOTS, STATIONS, TREES, type Building, type Rect } from "../core/map";
import { LANTERNS } from "../core/puzzles";
import { makeRng } from "../core/rng";
import type { ClueId, SpotId } from "../core/types";
import { Batch, canvasTex, FONT, glowMat, glowSprite, glowTex, sign, solidMat, starGeo, UNIT } from "./kit";
import { carBatch, makeBoat, makeStreetcar, makeTrain } from "./vehicles";

export type World = {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setTime: (t: number) => void;
  update: (t: number, dt: number, focus: THREE.Vector3) => void;
  sparks: Map<string, THREE.Object3D>;
  rings: Map<SpotId, THREE.Object3D>;
  posters: Map<ClueId, THREE.Object3D>;
  lanterns: THREE.Mesh[];
  setDetail: (level: number) => void;
};

const rng = makeRng(2027);
const RAINBOW = ["#ff4f6d", "#ff9f1c", "#ffd23f", "#3ccf91", "#3a9bff", "#9b5cff", "#ff5cc8"];

/* ---------- textures ---------- */
function facade(kind: "glass" | "brick" | "condo", lit: boolean) {
  const r = makeRng(kind.length * 31);
  return canvasTex(256, 256, (c) => {
    c.fillStyle = lit ? "#000" : kind === "glass" ? "#dfe9f5" : "#ffffff";
    c.fillRect(0, 0, 256, 256);
    const cols = kind === "brick" ? 4 : 8;
    const rows = kind === "brick" ? 4 : 8;
    const cw = 256 / cols, ch = 256 / rows;
    for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) {
      const on = r() < 0.42;
      const warm = r.pick(["#ffd98a", "#fff1c1", "#ffc4e1", "#bfe9ff"]);
      const v = r();
      if (lit && !on) continue;
      c.fillStyle = lit ? warm : kind === "glass" ? `hsl(210,45%,${48 + v * 22}%)` : kind === "condo" ? `hsl(205,40%,${55 + v * 15}%)` : `hsl(215,35%,${38 + v * 18}%)`;
      const px = kind === "glass" ? 2 : kind === "condo" ? 3 : 14;
      const py = kind === "glass" ? 3 : kind === "condo" ? 7 : 12;
      c.fillRect(i * cw + px, j * ch + py, cw - px * 2, ch - py * 2);
      if (!lit) {
        c.fillStyle = "rgba(255,255,255,0.22)";
        c.fillRect(i * cw + px, j * ch + py, (cw - px * 2) / 2.5, ch - py * 2);
        if (kind === "brick") { c.fillStyle = "#e8e0d8"; c.fillRect(i * cw + px - 4, j * ch + ch - py, cw - px * 2 + 8, 5); }
      }
    }
  }, true);
}

function facadeGeo(w: number, h: number, d: number, x: number, y: number, z: number, color: string, tile: number) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const uv = g.attributes.uv;
  const nrm = g.attributes.normal;
  const col = new THREE.Color(color);
  const arr = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i += 1) {
    const ny = nrm.getY(i);
    if (Math.abs(ny) > 0.5) uv.setXY(i, 0.002, 0.002);
    else uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(((Math.abs(nrm.getX(i)) > 0.5 ? d : w) / tile) * 4) / 4), (uv.getY(i) * h) / tile);
    col.toArray(arr, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g.translate(x, y + h / 2, z);
}

const noiseTex = (base: string, spots: string[], n = 900, size = 3) => canvasTex(256, 256, (c) => {
  c.fillStyle = base;
  c.fillRect(0, 0, 256, 256);
  const r = makeRng(n);
  for (let i = 0; i < n; i += 1) {
    c.fillStyle = r.pick(spots);
    c.fillRect(r() * 256, r() * 256, size + r() * size, size + r() * size);
  }
}, true);

function flat(r: Rect, y: number, tile: number) {
  const w = r.maxX - r.minX, d = r.maxZ - r.minZ;
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((r.minX + r.maxX) / 2, y, (r.minZ + r.maxZ) / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
  return g;
}
function groundLayer(scene: THREE.Scene, rects: Rect[], y: number, mat: THREE.Material, tile: number) {
  if (!rects.length) return;
  const m = new THREE.Mesh(mergeGeometries(rects.map((r) => flat(r, y, tile))), mat);
  m.receiveShadow = true;
  scene.add(m);
}

function billboardTex(i: number) {
  const ads: [string, string, string, string][] = [
    ["#ff3d8b", "#7b2ff7", "THE STARLINGS", "Live at Lakeside Arena"],
    ["#00b4d8", "#3a0ca3", "ROOFTOP RANGERS", "New season on Channel Maple"],
    ["#ff9f1c", "#ff4f6d", "SPARKLE DAYS", "Up to 50% off at the Galleria"],
    ["#06d6a0", "#118ab2", "MAPLE FIZZ", "Taste the sparkle"],
    ["#3a0ca3", "#f72585", "STARLIGHT SOCIAL", "Are you on the list?"],
    ["#ffbe0b", "#fb5607", "SUGAR MAPLE BAKES", "Fresh every morning"],
  ];
  const [a, b, t, s] = ads[i % ads.length];
  return canvasTex(512, 288, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, a); g.addColorStop(1, b);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255,255,255,0.15)";
    for (let k = 0; k < 9; k += 1) { c.beginPath(); c.arc((k * 97 + i * 50) % w, (k * 61) % h, 20 + (k % 4) * 18, 0, 7); c.fill(); }
    c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle";
    c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 12;
    c.font = `900 64px ${FONT}`; c.fillText(t, w / 2, h * 0.43, w - 40);
    c.font = `700 30px ${FONT}`; c.fillText(s, w / 2, h * 0.7, w - 40);
  });
}

/* ---------- sky ---------- */
const SKY = [
  { t: 0, top: "#2f8cf0", hor: "#cdeeff", sun: "#fff4e0", si: 2.3, hemi: 1.5, night: 0, el: 0.9 },
  { t: 0.45, top: "#3b86e0", hor: "#ffe9c7", sun: "#ffe2b0", si: 2.3, hemi: 1.4, night: 0.05, el: 0.6 },
  { t: 0.72, top: "#5a5fc8", hor: "#ffab85", sun: "#ffb27a", si: 2.0, hemi: 1.25, night: 0.45, el: 0.28 },
  { t: 1, top: "#141a4a", hor: "#6a4c9c", sun: "#a9b8ff", si: 1.0, hemi: 1.15, night: 1, el: 0.6 },
];
function skyAt(t: number) {
  let i = 0;
  while (i < SKY.length - 2 && t > SKY[i + 1].t) i += 1;
  const a = SKY[i], b = SKY[i + 1];
  const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
  const c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  const n = (x: number, y: number) => x + (y - x) * k;
  return { top: c(a.top, b.top), hor: c(a.hor, b.hor), sun: c(a.sun, b.sun), si: n(a.si, b.si), hemi: n(a.hemi, b.hemi), night: n(a.night, b.night), el: n(a.el, b.el) };
}

export function createWorld(): World {
  const scene = new THREE.Scene();
  const fog = new THREE.Fog("#cdeeff", 120, 520);
  scene.fog = fog;
  const hemi = new THREE.HemisphereLight("#e6f2ff", "#8a7f9a", 1.5);
  const sun = new THREE.DirectionalLight("#fff4e0", 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.near = 10; sc.far = 260;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);

  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;
      void main(){ vec3 d=normalize(vP); float h=clamp(d.y,0.,1.); vec3 c=mix(hor,top,pow(h,0.55));
      float s=max(dot(d,sunDir),0.); c+=sunCol*(pow(s,900.)*2.+pow(s,12.)*0.25); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const starPos: number[] = [];
  for (let i = 0; i < 500; i += 1) {
    const a = rng() * Math.PI * 2, y = 0.12 + rng() * 0.88, r = Math.sqrt(1 - y * y);
    starPos.push(Math.cos(a) * r * 850, y * 850, Math.sin(a) * r * 850);
  }
  const starMat = new THREE.PointsMaterial({ color: "#ffffff", size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3)), starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  /* ground */
  const R = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });
  const grass = new THREE.MeshLambertMaterial({ map: noiseTex("#7cc46a", ["#74bb63", "#86cc72", "#6fb35f", "#8fd27a"], 1400, 4) });
  groundLayer(scene, [R(-700, 130, -700, 64), R(130, 268, -700, -40)], 0, grass, 14);
  const pave = new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = "#d9d3dc"; c.fillRect(0, 0, 128, 128); c.strokeStyle = "#c6bfcc"; c.lineWidth = 3; c.strokeRect(0, 0, 64, 64); c.strokeRect(64, 64, 64, 64); }, true) });
  groundLayer(scene, [R(-132, 130, -98, 56)], 0.02, pave, 4);
  const plazaMats = {
    stone: new THREE.MeshLambertMaterial({ map: canvasTex(256, 256, (c) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = ["#f3e2d3", "#eedacd", "#f6e8dc", "#ead3cc"][(i * 7 + j * 13) % 4]; c.fillRect(i * 32, j * 32, 32, 32); c.strokeStyle = "#dcc3b8"; c.lineWidth = 1.5; c.strokeRect(i * 32, j * 32, 32, 32); } }, true) }),
    wood: new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#c8956a" : "#bd8a60"; c.fillRect(i * 16, 0, 16, 128); c.fillStyle = "#9c6f4a"; c.fillRect(i * 16, 0, 2, 128); } }, true) }),
    park: new THREE.MeshLambertMaterial({ map: noiseTex("#86d070", ["#7cc768", "#93d97c", "#a5e08a"], 1200, 4) }),
    sand: new THREE.MeshLambertMaterial({ map: noiseTex("#f3dfae", ["#ead3a0", "#f8e8c0"], 900, 2) }),
  };
  for (const k of Object.keys(plazaMats) as (keyof typeof plazaMats)[]) groundLayer(scene, PLAZAS.filter((p) => p.kind === k), 0.04, plazaMats[k], k === "stone" ? 12 : 6);
  const asphalt = new THREE.MeshLambertMaterial({ map: noiseTex("#565a6e", ["#5c6074", "#505466"], 1500, 2) });
  groundLayer(scene, ROADS.filter((r) => !r.highway).map(roadRect), 0.06, asphalt, 8);
  groundLayer(scene, ROADS.filter((r) => r.highway).map(roadRect), 0.07, asphalt, 8);

  const solid = new Batch();
  const glowB = new Batch();
  const decal = new Batch();
  const lampB = new Batch();

  // road markings
  for (const r of ROADS) {
    const horiz = r.z1 === r.z2;
    const len = horiz ? r.x2 - r.x1 : r.z2 - r.z1;
    for (let s = 2; s < len - 2; s += 6) {
      const x = horiz ? r.x1 + s : r.x1, z = horiz ? r.z1 : r.z1 + s;
      if (ROADS.some((o) => o !== r && (o.z1 === o.z2) !== horiz && x > Math.min(o.x1, o.x2) - o.w / 2 - 2 && x < Math.max(o.x1, o.x2) + o.w / 2 + 2 && z > Math.min(o.z1, o.z2) - o.w / 2 - 2 && z < Math.max(o.z1, o.z2) + o.w / 2 + 2)) continue;
      if (!r.highway && x === -15 && z < -78 && z > -162) continue;
      const lanes = r.highway ? [-r.w / 4, 0, r.w / 4] : [0];
      for (const l of lanes) decal.box(l === 0 ? "#ffd23f" : "#f4f4f4", horiz ? x : x + l, 0.07, horiz ? z + l : z, horiz ? 3 : 0.25, 0.02, horiz ? 0.25 : 3);
    }
    if (r.highway) for (const s of [-1, 1]) {
      const off = s * (r.w / 2 - 0.5);
      if (horiz) decal.box("#f4f4f4", (r.x1 + r.x2) / 2, 0.07, r.z1 + off, len, 0.02, 0.25);
    }
  }
  for (const x of [-72, -15, 58]) for (const z of [-66, 8]) for (let i = -3; i <= 3; i += 1.5) {
    decal.box("#f4f4f4", x + i, 0.07, z + 7, 0.8, 0.02, 3);
    decal.box("#f4f4f4", x + i, 0.07, z - 7, 0.8, 0.02, 3);
    decal.box("#f4f4f4", x + 7, 0.07, z + i, 3, 0.02, 0.8);
    decal.box("#f4f4f4", x - 7, 0.07, z + i, 3, 0.02, 0.8);
  }

  /* water */
  const waterU = { time: { value: 0 }, deep: { value: new THREE.Color("#1f78c8") }, shallow: { value: new THREE.Color("#4fc3e8") }, hor: skyU.hor, fogC: { value: fog.color } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: waterU,
    vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fragmentShader: `uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 hor; uniform vec3 fogC; varying vec3 vW;
      void main(){ vec2 p=vW.xz; float w=sin(p.x*0.35+time*1.2+sin(p.y*0.2)*2.)*0.5+sin(p.y*0.5-time+p.x*0.12)*0.5;
      float w2=sin(p.x*1.3+p.y*0.9+time*2.)*sin(p.y*1.1-time*1.5);
      vec3 v=normalize(cameraPosition-vW); float f=pow(1.-max(v.y,0.),3.);
      vec3 c=mix(deep,shallow,0.35+w*0.18); c=mix(c,hor,f*0.6); float w3=sin(p.x*3.1+p.y*1.7+time*2.3)*sin(p.y*2.7-p.x*0.8-time*1.7); c+=smoothstep(0.9,1.,w3*w2+0.25)*0.22*(1.-f)*(1.-smoothstep(40.,160.,length(cameraPosition-vW)));
      float d=length(cameraPosition-vW); c=mix(c,fogC,smoothstep(150.,700.,d)); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  }));
  water.position.y = -0.7;
  scene.add(water);
  // pond sits above ground level, so give it its own surface
  const pond = new THREE.Mesh(new THREE.PlaneGeometry(40, 32).rotateX(-Math.PI / 2), water.material);
  pond.position.set(-64, 0.12, -228);
  scene.add(pond);
  solid.box("#b9b2a6", -64, 0, -244.5, 42, 0.4, 1); solid.box("#b9b2a6", -64, 0, -211.5, 42, 0.4, 1);
  solid.box("#b9b2a6", -84.5, 0, -228, 1, 0.4, 34); solid.box("#b9b2a6", -43.5, 0, -228, 1, 0.4, 34);
  // seawalls
  solid.box("#b8b0a8", -285, -2, 64.2, 830, 2.02, 0.6);
  solid.box("#b8b0a8", 130.2, -2, 12, 0.6, 2.02, 104);
  solid.box("#d9c49a", 199, -2, -39.8, 138, 2.02, 0.6);
  solid.box("#b8b0a8", 268.2, -2, -370, 0.6, 2.02, 660);
  for (const p of PIERS) {
    const cx = (p.minX + p.maxX) / 2, w = p.maxX - p.minX, z0 = p.minZ + 4, len = p.maxZ - z0;
    solid.box("#b98558", cx, -0.3, z0 + len / 2, w + 0.6, 0.36, len);
    for (let z = z0; z < p.maxZ; z += 1.2) decal.box("#9c6c45", cx, 0.06, z, w + 0.6, 0.01, 0.1);
    for (const s of [-1, 1]) {
      solid.box("#ffffff", cx + s * (w / 2 + 0.2), 1, z0 + len / 2, 0.15, 0.12, len);
      for (let z = z0; z <= p.maxZ; z += 4) {
        solid.box("#8a5f3e", cx + s * (w / 2 + 0.2), -2, z, 0.35, 3.1, 0.35);
        if ((z - z0) % 8 === 0) lampB.ball("#ffe9a8", cx + s * (w / 2 + 0.2), 1.35, z, 0.28, 1, UNIT.ico0);
      }
    }
    solid.box("#ffffff", cx, 1, p.maxZ + 0.2, w + 0.6, 0.12, 0.15);
  }
  // shoreline railing downtown
  for (let x = -128; x < 128; x += 4) {
    if (Math.abs(x + 2) < 6) continue;
    solid.box("#f4f4f8", x, 0, 63.8, 0.15, 1, 0.15);
    solid.box("#f4f4f8", x + 2, 0.95, 63.8, 4, 0.1, 0.12);
  }

  /* buildings */
  const facades: Record<"glass" | "brick" | "condo", THREE.BufferGeometry[]> = { glass: [], brick: [], condo: [] };
  const addSign = (text: string, x: number, y: number, z: number, w: number, h: number, bg: string, fg = "#fff", ry = 0, sub?: string, dbl = false) => {
    const s = sign(text, w, h, bg, fg, sub, dbl);
    s.position.set(x, y, z);
    s.rotation.y = ry;
    scene.add(s);
    return s;
  };
  const animated: ((t: number, dt: number) => void)[] = [];

  const build = (b: Building) => {
    const { x, z, w, d, h, color } = b;
    const r = makeRng(b.seed * 7 + 3);
    const front = z + d / 2;
    switch (b.kind) {
      case "glass":
      case "condo": {
        const top = h * (0.7 + r() * 0.2);
        facades[b.kind].push(facadeGeo(w, top, d, x, 0, z, color, 24));
        facades[b.kind].push(facadeGeo(w * 0.72, h - top + 6, d * 0.72, x, top, z, color, 24));
        solid.box("#eef1f7", x, top, z, w + 0.5, 0.6, d + 0.5);
        solid.box("#eef1f7", x, h + 6, z, w * 0.72 + 0.5, 0.7, d * 0.72 + 0.5);
        solid.box("#4a5470", x, 0, z, w + 0.3, 3.6, d + 0.3);
        for (let o = -w / 2 + 2; o <= w / 2 - 2; o += 3.5) glowB.box("#cfe8ff", x + o, 0.5, z, 2.6, 2.5, d + 0.4);
        for (let o = -d / 2 + 2; o <= d / 2 - 2; o += 3.5) glowB.box("#cfe8ff", x, 0.5, z + o, w + 0.4, 2.5, 2.6);
        solid.box("#eef1f7", x, 3.4, z, w + 1.2, 0.4, d + 1.2);
        if (b.kind === "condo") for (let y = 6; y < top; y += 6) solid.box("#ffffff", x, y, z, w + 1, 0.3, d + 1);
        if (r() < 0.6) { solid.cyl("#cfd5e0", x, h + 6, z, 0.3, 10, UNIT.cyl6); glowB.ball("#ff4f6d", x, h + 16.3, z, 0.6); }
        else glowB.box(r.pick(RAINBOW), x, h + 5, z, w * 0.72 + 0.2, 0.6, d * 0.72 + 0.2);
        break;
      }
      case "brick":
      case "shop": {
        facades.brick.push(facadeGeo(w, h, d, x, 0, z, color, 12));
        solid.box("#fff4e6", x, h, z, w + 0.6, 0.7, d + 0.6);
        solid.box("#8d8496", x + w * 0.2, h + 0.7, z, 2.5, 1.5, 2.5);
        const awn = r.pick(RAINBOW);
        for (const s of [-1, 1]) {
          glowB.box("#ffeccc", x, 0.5, z + s * (d / 2 + 0.03), w * 0.75, 2.4, 0.1);
          for (let i = 0; i < 6; i += 1) solid.add(UNIT.box, i % 2 ? "#ffffff" : awn, x - w * 0.4 + (i + 0.5) * (w * 0.8 / 6), 3.4, z + s * (d / 2 + 0.8), w * 0.8 / 6, 0.15, 1.8, 0, s * 0.35);
        }
        break;
      }
      case "house": {
        solid.box(color, x, 0, z, w, h, d);
        solid.add(UNIT.cone4, r.pick(["#8c5a6b", "#5d6d8c", "#a0524a", "#6b7f6a"]), x, h + 1.8, z, w + 1.2, 3.6, d + 1.2);
        solid.box("#a0524a", x + 2.5, h + 1, z - 1, 1, 3, 1);
        for (const s of [-1, 1]) {
          solid.box("#7a4a6b", x, 0, z + s * (d / 2 + 0.03), 1.5, 2.6, 0.1);
          for (const o of [-2.8, 2.8]) {
            solid.box("#ffffff", x + o, 1.5, z + s * (d / 2 + 0.03), 2, 1.9, 0.1);
            glowB.box("#ffe6a8", x + o, 1.7, z + s * (d / 2 + 0.06), 1.6, 1.5, 0.1);
          }
          solid.ball("#5fae5a", x - 3, 0.5, z + s * (d / 2 + 0.8), 0.9, 0.8, UNIT.ico);
          solid.ball("#ff8fb8", x + 3, 0.5, z + s * (d / 2 + 0.8), 0.8, 0.8, UNIT.ico);
        }
        break;
      }
      case "cafe": {
        solid.box(color, x, 0, z, w, h, d);
        solid.box("#fff4e6", x, h, z, w + 0.8, 0.6, d + 0.8);
        glowB.box("#ffe2a8", x, 0.8, front + 0.03, w * 0.8, 2.8, 0.1);
        solid.box("#6b3f2a", x, 0, front + 0.08, 2, 3, 0.1);
        for (let i = 0; i < 8; i += 1) solid.add(UNIT.box, i % 2 ? "#fff" : "#e85d75", x - w / 2 + (i + 0.5) * (w / 8), 4, front + 1, w / 8, 0.18, 2.4, 0, 0.3);
        const cafe = x < 100;
        addSign(cafe ? "MAPLE BEAN CAFE" : "HARBOUR SNACKS", x, h + 1.8, front, w, 2.4, cafe ? "#6b3f2a" : "#1d6f9a", "#fff4e0", 0, undefined, true);
        if (cafe) for (const o of [-9, 9]) {
          solid.cyl("#ffffff", x + o, 0, front + 3, 0.08, 2.6);
          solid.cyl("#ffffff", x + o, 0.9, front + 3, 0.8, 0.08);
          solid.add(UNIT.cone, o < 0 ? "#ff6fae" : "#3ccfc0", x + o, 2.9, front + 3, 3.4, 1, 3.4);
        }
        break;
      }
      case "station": {
        const dir = z > 0 || x > 100 ? 1 : -1; // side the platform is on
        const f = z + dir * (d / 2);
        solid.box("#f4f6f4", x, 0, z, w, h, d);
        solid.box(color, x, h, z + dir * 1.5, w + 3, 0.7, d + 4);
        solid.box(color, x, 0, z, w + 0.1, 1.2, d + 0.1);
        glowB.box("#d8fff0", x, 1.2, f + dir * 0.04, w * 0.7, 3, 0.1);
        for (const s of [-1, 1]) solid.cyl("#f4f6f4", x + s * (w / 2), 0, f + dir * 3, 0.25, h);
        const st = STATIONS.find((s) => s.bx === x)!;
        addSign("LAKE LINE", x, h + 2.2, f + dir * 3.4, 12, 3, "#178a5e", "#fff", dir > 0 ? 0 : Math.PI, st.name, true);
        glowB.cyl("#5ef2b0", st.x, 0.05, st.z, 2.6, 0.06);
        decal.cyl("#178a5e", st.x, 0.06, st.z, 2.1, 0.07);
        break;
      }
      case "mall": {
        solid.box(color, x, 0, z, w, h, d);
        solid.box("#ffffff", x, h, z, w + 1, 0.8, d + 1);
        solid.add(UNIT.dome, "#bfe9ff", x, h + 0.5, z, 22, 14, 22);
        for (let i = -3; i <= 3; i += 1) {
          glowB.box(i % 2 ? "#fff0fa" : "#ffd1ec", x + i * 4.8, 0.4, front + 0.05, 4, 5, 0.1);
          solid.box("#ffffff", x + i * 4.8 + 2.4, 0, front + 0.2, 0.6, 6, 0.5);
        }
        solid.box("#d6338a", x, 5.6, front + 1.8, 16, 0.7, 3.6);
        glowB.box("#ff7ac0", x, h - 1.2, z, w + 0.3, 0.5, d + 0.3);
        addSign("SPARKLE GALLERIA", x, 9.2, front + 0.1, 24, 4.4, "#c2187a", "#fff");
        addSign("SPARKLE GALLERIA", x - w / 2 - 0.1, 8, z, 22, 4, "#c2187a", "#fff", -Math.PI / 2);
        const s = new THREE.Mesh(starGeo(3.5, 1), new THREE.MeshBasicMaterial({ color: "#ffd23f" }));
        s.position.set(x, h + 12, z);
        s.add(glowSprite("#ffb3e6", 16, 0.6));
        scene.add(s);
        animated.push((t) => { s.rotation.y = t; });
        break;
      }
      case "studio": {
        solid.box(color, x, 0, z, w, h, d);
        solid.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 20), "#ffd9b8", x, h, z, 8, w, d, 0, 0, Math.PI / 2);
        for (let i = 0; i < 9; i += 1) solid.box(i % 2 ? "#ff7a45" : color, x - w / 2 + 2 + i * 4, 0, front + 0.1, 4, h, 0.2);
        solid.box("#2b2350", x, 0, front + 0.25, 8, 5.5, 0.2);
        glowB.box("#ff3b5c", x + 6, 4.5, front + 0.3, 2.6, 1, 0.2);
        addSign("CHANNEL MAPLE", x, 8.6, front + 0.3, 22, 4.6, "#2b2350", "#ffd23f", 0, "STUDIOS · Home of Rooftop Rangers");
        addSign("ON AIR", x + 6, 5, front + 0.45, 2.6, 1, "#ff3b5c");
        solid.cyl("#e8e8f0", x + 12, h, z - 6, 0.4, 12);
        solid.add(UNIT.dome, "#ffffff", x + 12, h + 12, z - 6, 7, 4, 7, 0, Math.PI * 0.8);
        // clapperboard on the roof
        solid.box("#2b2350", x - 8, h + 3, front - 3, 9, 5.5, 0.6);
        for (let i = 0; i < 6; i += 1) solid.add(UNIT.box, i % 2 ? "#fff" : "#2b2350", x - 11.8 + i * 1.5, h + 9.6 + i * 0.35, front - 3, 1.5, 1.3, 0.6, 0, 0, 0.23);
        break;
      }
      case "arena": {
        solid.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), color, x, 5, z, w + 2, 10, d + 2);
        solid.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), "#f4f6ff", x, 10.5, z, w + 3, 1.2, d + 3);
        solid.add(new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#e8eeff", x, 11, z, w, 16, d);
        glowB.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 32, 1, true), "#7ef9ff", x, 8.6, z, w + 2.2, 0.7, d + 2.2);
        glowB.add(new THREE.CylinderGeometry(0.5, 0.5, 1, 32, 1, true), "#ff7ac0", x, 7.4, z, w + 2.2, 0.4, d + 2.2);
        for (let i = 0; i < 20; i += 1) {
          const a = (i / 20) * Math.PI * 2;
          solid.box("#f4f6ff", x + Math.cos(a) * (w / 2 + 1), 0, z + Math.sin(a) * (d / 2 + 1), 0.8, 10, 0.8, -a);
        }
        const door = z - d / 2 - 1;
        solid.box("#2b2350", x, 0, door, 12, 6, 2);
        glowB.box("#ffe9b0", x, 0, door - 1.02, 8, 4.4, 0.1);
        decal.box("#e8336d", x, 0.07, door - 3, 5, 0.03, 5);
        addSign("LAKESIDE ARENA", x, 7.6, door - 1.3, 18, 3.4, "#2b2350", "#7ef9ff", Math.PI);
        const beams = new THREE.Group();
        beams.position.set(x, 16, z);
        for (let i = 0; i < 4; i += 1) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(3, 0.4, 70, 10, 1, true).translate(0, 35, 0), beamMat(RAINBOW[i * 2 % 7]));
          m.rotation.set(0.4, (i * Math.PI) / 2, 0, "YXZ");
          beams.add(m);
        }
        scene.add(beams);
        animated.push((t) => { beams.rotation.y = t * 0.4; beams.visible = night > 0.6; });
        break;
      }
      case "hall": {
        for (const s of [-1, 1]) {
          const hh = s < 0 ? h : h + 8;
          for (let i = 0; i < 9; i += 1) {
            const a = 0.35 + i * 0.16;
            const px = x + s * Math.sin(a) * 15, pz = z + 9 - Math.cos(a) * 15, ry = -s * a;
            solid.box(color, px, 0, pz, 2.6, hh, 3, ry);
            for (let y = 5; y < hh - 1; y += 3) glowB.box("#ffe8b8", px, y, pz, 2.0, 0.7, 3.1, ry);
          }
        }
        solid.box("#d8d2c8", x, 0, z, w, 3, d);
        solid.cyl("#d8d2c8", x, 3, z, 3, 3);
        solid.add(UNIT.ball, "#f4f0e8", x, 7.5, z, 14, 5, 12);
        break;
      }
    }
  };
  let night = 0;
  const beamMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  BUILDINGS.forEach(build);

  // Backdrop skyline outside the playable area
  const backdrop = (x: number, z: number, hMax: number) => {
    const w = 12 + rng() * 12, h = 20 + rng() * hMax;
    const kind = rng.pick(["glass", "condo", "glass", "brick"] as const);
    facades[kind].push(facadeGeo(w, kind === "brick" ? h * 0.4 : h, w, x, 0, z, rng.pick(["#9cc3e6", "#b5c7f0", "#a0d8d8", "#e8b4a0", "#c9b8e8"]), kind === "brick" ? 12 : 24));
    if (kind !== "brick" && rng() < 0.5) glowB.box(rng.pick(RAINBOW), x, h, z, w * 0.6, 1.2, w * 0.6);
  };
  for (let i = 0; i < 26; i += 1) backdrop(-150 - rng() * 130, -90 + rng() * 140, 70);
  for (let i = 0; i < 8; i += 1) backdrop(-150 - rng() * 100, -110 - rng() * 30, 30);

  const facadeMats: THREE.MeshLambertMaterial[] = [];
  for (const k of ["glass", "brick", "condo"] as const) {
    const mat = new THREE.MeshLambertMaterial({ map: facade(k, false), emissiveMap: facade(k, true), emissive: "#ffffff", emissiveIntensity: 0, vertexColors: true });
    facadeMats.push(mat);
    const m = new THREE.Mesh(mergeGeometries(facades[k]), mat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  /* Sky Needle */
  {
    const { x, z } = LANDMARKS.needle;
    solid.cyl("#d8d4e0", x, 0, z, 5, 3);
    solid.add(new THREE.CylinderGeometry(2, 3.6, 62, 6), "#e6e2ea", x, 31, z);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      solid.add(new THREE.CylinderGeometry(0.4, 2.2, 50, 4), "#d4d0dc", x + Math.cos(a) * 2.6, 25, z + Math.sin(a) * 2.6, 1, 1, 1);
    }
    solid.add(new THREE.CylinderGeometry(8, 3, 5, 24), "#f0eef4", x, 58, z);
    solid.add(new THREE.CylinderGeometry(8.4, 8.4, 4, 24), "#f0eef4", x, 62.5, z);
    solid.add(new THREE.CylinderGeometry(5, 8, 3, 24), "#e04f7a", x, 66, z);
    solid.add(new THREE.CylinderGeometry(1.4, 2, 16, 8), "#e6e2ea", x, 75, z);
    solid.add(new THREE.CylinderGeometry(2.8, 2.4, 2.5, 12), "#f0eef4", x, 80, z);
    for (let i = 0; i < 6; i += 1) solid.add(new THREE.CylinderGeometry(1.1 - i * 0.17, 1.25 - i * 0.17, 5, 8), i % 2 ? "#ffffff" : "#ff4f6d", x, 85.5 + i * 5, z);
    const ringMat = new THREE.MeshBasicMaterial({ color: "#ff5cc8" });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(8.55, 8.55, 1.8, 24, 1, true), ringMat);
    ring.position.set(x, 62.5, z);
    const halo = glowSprite("#ff5cc8", 40, 0.35);
    halo.position.set(x, 62, z);
    const tip = glowSprite("#ff3355", 8);
    tip.position.set(x, 114, z);
    scene.add(ring, halo, tip);
    animated.push((t) => {
      ringMat.color.setHSL((t * 0.05) % 1, 0.9, 0.62);
      halo.material.color.copy(ringMat.color);
      halo.material.opacity = 0.15 + night * 0.5;
      tip.visible = Math.sin(t * 3) > -0.3;
    });
    addSign("SKY NEEDLE", x, 4.2, z + 5.2, 8, 1.8, "#2b2350", "#ffd23f");
  }

  /* Spark Square screens */
  {
    const texes = [0, 1, 2, 3, 4, 5].map(billboardTex);
    const screens: [number, number, number, number, number][] = [[22, 14, -34.6, 16, 9], [22, 25, -34.6, 14, 7.9], [0, 12, -34.6, 12, 6.75], [43, 13, -34.6, 12, 6.75], [43, 23, -34.6, 11, 6.2], [0, 21, -34.6, 10, 5.6]];
    screens.forEach(([x, y, z, w, h], i) => {
      solid.box("#231c3d", x, y - h / 2 - 0.4, z, w + 0.8, h + 0.8, 0.6);
      const mat = new THREE.MeshBasicMaterial({ map: texes[i] });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z + 0.35);
      scene.add(m);
      animated.push((t) => { mat.map = texes[(i + Math.floor(t / 6 + i * 0.5)) % 6]; });
    });
    addSign("SPARK SQUARE", 22, 6.5, -34.4, 14, 2.6, "#231c3d", "#ffd23f");
    // planters
    for (const [x, z] of [[-4, -26], [48, -28], [-4, -2], [40, -1]]) {
      solid.cyl("#ffffff", x, 0, z, 1.6, 0.7);
      solid.ball("#5fbf5a", x, 1.1, z, 1.4, 0.7, UNIT.ico);
      for (let i = 0; i < 6; i += 1) solid.ball(RAINBOW[i], x + Math.cos(i) * 1, 1.7, z + Math.sin(i * 1.7) * 1, 0.3, 1, UNIT.ico);
    }
  }

  /* City letters */
  {
    const { x, z } = LANDMARKS.sign;
    solid.box("#f4f4f8", x, 0, z, 24, 0.6, 2);
    "TORONTO".split("").forEach((ch, i) => {
      const tex = canvasTex(128, 160, (c) => {
        c.font = `900 150px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle";
        c.lineWidth = 12; c.strokeStyle = "#fff"; c.strokeText(ch, 64, 86);
        c.fillStyle = RAINBOW[i]; c.fillText(ch, 64, 86);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.4), new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
      m.position.set(x - 10.2 + i * 3.4, 2.7, z);
      scene.add(m);
    });
    decal.box("#8fd3f4", x, 0.05, z - 8, 26, 0.04, 8);
  }

  /* Ferris wheel */
  {
    const { x, z } = LANDMARKS.wheel;
    const R0 = 12, cy = 15;
    for (const s of [-1, 1]) for (const f of [-1, 1]) solid.add(UNIT.box, "#ffffff", x + s * 2.6, cy / 2, z + f * 1.8, 0.6, cy + 1, 0.6, 0, 0, s * 0.33);
    const wheel = new THREE.Group();
    wheel.position.set(x, cy, z);
    const wb = new Batch(), wg = new Batch();
    for (const f of [-1, 1]) {
      wb.add(new THREE.TorusGeometry(R0, 0.25, 6, 48), "#ffffff", 0, 0, f);
      for (let i = 0; i < 12; i += 1) wb.add(UNIT.box, "#ffd1ec", Math.cos((i / 12) * 6.283) * 6, Math.sin((i / 12) * 6.283) * 6, f, 12, 0.18, 0.18, 0, 0, (i / 12) * 6.283);
    }
    for (let i = 0; i < 36; i += 1) wg.ball(RAINBOW[i % 7], Math.cos((i / 36) * 6.283) * R0, Math.sin((i / 36) * 6.283) * R0, 1.3, 0.45, 1, UNIT.ico0);
    wb.add(UNIT.cyl, "#ff5c8a", 0, 0, 0, 2.4, 4.4, 2.4, 0, Math.PI / 2);
    wheel.add(wb.mesh(solidMat), wg.mesh(glowMat, false));
    scene.add(wheel);
    const cabs = Array.from({ length: 12 }, (_, i) => {
      const b = new Batch();
      b.box(RAINBOW[i % 7], 0, -2.4, 0, 2.2, 1.2, 1.8);
      b.box("#ffffff", 0, -0.4, 0, 2.4, 0.3, 2);
      b.box("#ffffff", 0, -1.3, 0, 0.15, 1.3, 0.15);
      const m = b.mesh(solidMat, false);
      scene.add(m);
      return m;
    });
    animated.push((t) => {
      wheel.rotation.z = t * 0.12;
      cabs.forEach((c, i) => { const a = t * 0.12 + (i / 12) * Math.PI * 2; c.position.set(x + Math.cos(a) * R0, cy + Math.sin(a) * R0, z); });
    });
  }

  /* Mural */
  {
    const { x, z } = LANDMARKS.mural;
    solid.box("#fff4e6", x, 0, z, 16, 9, 1.2);
    const tex = canvasTex(512, 288, (c, w, h) => {
      c.fillStyle = "#2b2d6e"; c.fillRect(0, 0, w, h);
      RAINBOW.forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 22; c.beginPath(); c.arc(w / 2, h + 20, 230 - i * 22, Math.PI, 0); c.stroke(); });
      c.fillStyle = "#fff";
      for (const cx of [70, 440]) for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(cx + (i - 2) * 22, 250 - (i % 2) * 14, 28, 0, 7); c.fill(); }
      c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(256, 250, 50, 0, 7); c.fill();
      c.font = `900 40px ${FONT}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText("DREAM BIG", 256, 44);
    });
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 8.4), new THREE.MeshBasicMaterial({ map: tex }));
      m.position.set(x, 4.5, z + s * 0.62);
      if (s < 0) m.rotation.y = Math.PI;
      scene.add(m);
    }
  }

  /* Garage + race start */
  {
    const { x, z } = LANDMARKS.garage;
    solid.box("#3a86ff", x, 0, z, 7, 3.6, 4);
    solid.box("#ffd23f", x, 3.6, z + 0.5, 8, 0.5, 5.4);
    solid.box("#dfe6f0", x, 0, z + 2.02, 4.5, 2.8, 0.1);
    for (let i = 0; i < 5; i++) solid.box("#b8c2d0", x, 0.4 + i * 0.5, z + 2.08, 4.5, 0.06, 0.05);
    addSign("GEAR GARAGE", x, 5, z + 2.5, 7.5, 1.7, "#1d3f8a", "#ffd23f", 0, undefined, true);
    const rx = LOC.racer.x, rz = LOC.racer.z - 3;
    for (const s of [-1, 1]) solid.cyl("#333344", rx + s * 4, 0, rz, 0.2, 6);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) solid.box((i + j) % 2 ? "#222" : "#fff", rx - 3.5 + i, 6 + j, rz, 1, 1, 0.3);
    addSign("CITY RACES", rx, 5.2, rz + 0.2, 7, 1.4, "#ff4f6d", "#fff", 0, undefined, true);
  }

  /* Lantern grove */
  const lanterns: THREE.Mesh[] = [];
  {
    const { x, z } = LANDMARKS.grove;
    solid.box("#7a5aa8", x, 0, z, 16, 1, 8);
    solid.box("#9a7ac8", x, 1, z, 15, 0.1, 7);
    for (const s of [-1, 1]) solid.cyl("#c8553d", x + s * 7.5, 0, z - 3, 0.45, 9);
    solid.box("#c8553d", x, 8.5, z - 3, 19, 0.8, 1);
    solid.box("#3d2a55", x, 9.3, z - 3, 21, 0.6, 1.6);
    addSign("LANTERN GROVE", x, 11.2, z - 3, 12, 2.4, "#3d2a55", "#ffe6a3", 0, undefined, true);
    LANTERNS.forEach((l, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), new THREE.MeshBasicMaterial({ color: l.color }));
      m.scale.y = 1.25;
      m.position.set(x - 5.4 + i * 3.6, 5.6, z - 1);
      m.add(glowSprite(l.color, 6, 0.6));
      solid.box("#3d2a55", m.position.x, 6.8, z - 1, 0.08, 2, 0.08);
      scene.add(m);
      lanterns.push(m);
    });
    solid.box("#c8553d", x, 8.6, z - 2, 15, 0.3, 2.4);
    for (let i = 0; i < 28; i += 1) {
      const a = (i / 28) * Math.PI * 2;
      const lx = x + Math.cos(a) * 17, lz = z + 8 + Math.sin(a) * 13;
      glowB.add(UNIT.ball, ["#ffd98a", "#ffb3c6", "#ffcf70"][i % 3], lx, 4 + Math.sin(i * 1.3) * 0.6, lz, 0.7, 0.9, 0.7);
      if (i % 4 === 0) solid.cyl("#6b4a3a", lx, 0, lz, 0.12, 4.2, UNIT.cyl6);
    }
  }

  /* Whitby lighthouse + harbour */
  {
    const { x, z } = LANDMARKS.lighthouse;
    solid.cyl("#a8a0a0", x, -2, z, 4.5, 3);
    for (let i = 0; i < 5; i++) solid.add(new THREE.CylinderGeometry(2.6 - (i + 1) * 0.2, 2.6 - i * 0.2, 3.4, 16), i % 2 ? "#ff4f6d" : "#ffffff", x, 1 + 1.7 + i * 3.4, z);
    solid.cyl("#333344", x, 18, z, 2.4, 0.4);
    glowB.cyl("#fff3b0", x, 18.4, z, 1.4, 2.4);
    solid.add(UNIT.cone, "#ff4f6d", x, 22, z, 4.4, 2.6, 4.4);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 0.5, 50, 10, 1, true).translate(0, 25, 0).rotateZ(Math.PI / 2), beamMat("#fff3b0"));
    beam.position.set(x, 19.6, z);
    scene.add(beam);
    animated.push((t) => { beam.rotation.y = t * 0.8; beam.visible = night > 0.3; });
    for (const s of [-1, 1]) solid.cyl("#1d6f9a", 226 + s * 5, 0, -41, 0.3, 6);
    addSign("WHITBY HARBOUR", 226, 6.4, -41, 11, 2, "#1d6f9a", "#fff", 0, undefined, true);
    for (const s of [-1, 1]) solid.cyl("#6b3f2a", -15 + s * 7, 0, -150, 0.35, 8);
    addSign("WELCOME TO RIDGE HILL", -15, 8.4, -150, 16, 2.4, "#7a3e65", "#fff4e0", 0, undefined, true);
  }

  /* Highway signs */
  const gantry = (text: string, x: number, z: number, ry: number, span: number) => {
    const g = Math.abs(Math.sin(ry)) > 0.5;
    for (const s of [-1, 1]) solid.cyl("#9aa3b5", x + (g ? 0 : s * span), 0, z + (g ? s * span : 0), 0.3, 9);
    solid.box("#9aa3b5", x, 8.6, z, g ? 0.4 : span * 2, 0.4, g ? span * 2 : 0.4);
    addSign(text, x, 8.6, z, 12, 3, "#1f7a4a", "#fff", ry, undefined, true).children.forEach((m) => { m.position.z *= 5; });
  };
  gantry("401 EAST · WHITBY", 100, -110, -Math.PI / 2, 9.5);
  gantry("404 NORTH · RIDGE HILL", -15, -128, 0, 8.5);

  /* Trees, lamps, props */
  const leaf = [["#4fae5a", "#6cc56a"], ["#f08a3c", "#f5b041"], ["#2f8f6a", "#3aa37a"], ["#ff9ec7", "#ffc2dc"]];
  const treeB = new Batch();
  const tree = (x: number, z: number, s: number, kind: number) => {
    treeB.cyl("#8a5f45", x, 0, z, 0.3 * s, 3 * s, UNIT.lowCyl);
    const [a, b] = leaf[kind];
    if (kind === 2) {
      for (let i = 0; i < 3; i++) treeB.add(UNIT.lowCone, i % 2 ? b : a, x, (3.4 + i * 1.7) * s, z, (4.4 - i * 1.1) * s, 3.2 * s, (4.4 - i * 1.1) * s);
    } else {
      treeB.ball(a, x, 4.2 * s, z, 2.3 * s, 0.9, UNIT.ico);
      treeB.ball(b, x + 1.1 * s, 5.2 * s, z + 0.5 * s, 1.6 * s, 0.9, UNIT.ico0);
      treeB.ball(b, x - 1.2 * s, 3.9 * s, z - 0.6 * s, 1.5 * s, 0.9, UNIT.ico0);
    }
  };
  TREES.forEach((t) => tree(t.x, t.z, t.s, t.kind));
  for (let i = 0; i < 45; i++) tree(-130 + rng() * 400, -265 - rng() * 80, 1.4 + rng(), rng.int(0, 2));
  for (let i = 0; i < 30; i++) tree(-135 - rng() * 60, -260 + rng() * 110, 1.4 + rng(), rng.int(0, 2));
  // distant hills and islands
  for (let i = 0; i < 12; i++) solid.add(UNIT.dome, i % 2 ? "#6aa86a" : "#7cb874", -400 + i * 90, -2, -420 - rng() * 60, 220, 60 + rng() * 60, 160);
  for (const [x, z, s] of [[-60, 190, 1], [40, 230, 1.3], [150, 170, 0.8]]) {
    solid.add(UNIT.dome, "#e8d6a8", x, -1, z, 90 * s, 6, 40 * s);
    solid.add(UNIT.dome, "#6fbf6a", x, 0, z, 76 * s, 9, 30 * s);
    for (let i = 0; i < 9; i++) treeB.ball("#4fae5a", x + (rng() - 0.5) * 55 * s, 5, z + (rng() - 0.5) * 14, 4, 1, UNIT.ico);
  }

  const lampPos: number[] = [];
  const lamp = (x: number, z: number) => {
    solid.cyl("#3d3a5c", x, 0, z, 0.12, 5, UNIT.cyl6);
    lampB.ball("#fff0c0", x, 5.2, z, 0.45, 1, UNIT.ico0);
    lampPos.push(x, 5.2, z);
  };
  for (let x = -120; x <= 120; x += 20) if (Math.abs(x) > 6) lamp(x + 3, 62.8);
  for (let z = -56; z <= 50; z += 22) for (const x of [-72, -15, 58]) if (Math.abs(z - 8) > 8) lamp(x + 5.6, z);
  for (let x = -110; x < 250; x += 40) lamp(x, -100.5);
  for (let x = -50; x < 70; x += 24) lamp(x, -205);
  const lampGlow = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lampPos, 3)),
    new THREE.PointsMaterial({ map: glowTex(), color: "#ffd98a", size: 6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(lampGlow);
  // flower beds in parks
  for (let i = 0; i < 160; i++) {
    const p = PLAZAS.filter((q) => q.kind === "park")[i % 2];
    decal.add(UNIT.ico0, RAINBOW[i % 7], p.minX + rng() * (p.maxX - p.minX), 0.2, p.minZ + rng() * (p.maxZ - p.minZ), 0.4, 0.4, 0.4);
  }
  // elevated Lake Line along the western edge
  solid.box("#c9c2d6", -138, 10, -150, 5, 1, 420);
  for (let z = -350; z < 60; z += 24) solid.box("#b3abc4", -138, 0, z, 1.6, 10, 1.6);

  scene.add(solid.mesh(solidMat), treeB.mesh(solidMat), glowB.mesh(glowMat, false));
  const decals = decal.mesh(solidMat, false);
  scene.add(decals);
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  scene.add(lampB.mesh(lampMat, false));

  /* clouds */
  const cb = new Batch();
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.283, r = 250 + rng() * 350, y = 110 + rng() * 80;
    for (let k = 0; k < 5; k++) cb.add(UNIT.ico0, "#ffffff", Math.cos(a) * r + k * 14 - 28, y + (k % 2) * 5, Math.sin(a) * r + (k % 3) * 6, 34 - Math.abs(k - 2) * 6, 16, 22);
  }
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, fog: false });
  const clouds = cb.mesh(cloudMat, false);
  scene.add(clouds);

  /* life */
  const life = new THREE.Group();
  scene.add(life);
  const movers: { o: THREE.Object3D; f: (t: number) => void }[] = [];
  const carGeos = ["#ff6b6b", "#ffd23f", "#4d96ff", "#f8f8f8", "#9b5cff", "#ff9f1c"].map((c) => carBatch(new Batch(), c).geometry());
  const traffic = (horiz: boolean, fixed: number, from: number, to: number, n: number, speed: number) => {
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const o = new THREE.Mesh(carGeos[(i + n) % 6], solidMat);
      const lane = fixed + dir * (horiz ? 2.4 : -2.4) * (speed > 15 ? 1.8 : 1);
      o.rotation.y = horiz ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI;
      const len = to - from, off = (i / n) * len;
      life.add(o);
      movers.push({ o, f: (t) => {
        const s = (off + t * speed) % len;
        const p = dir > 0 ? from + s : to - s;
        o.position.set(horiz ? p : lane, 0, horiz ? lane : p);
        o.scale.setScalar(Math.min(1, s / 8, (len - s) / 8) + 0.001);
      } });
    }
  };
  traffic(true, -110, -125, 250, 10, 20);
  traffic(true, -66, -125, 122, 5, 10);
  traffic(false, 58, -100, 54, 3, 9);
  traffic(false, -72, -100, 54, 3, 9);
  for (const dir of [1, -1]) {
    const o = makeStreetcar();
    o.rotation.y = (dir * Math.PI) / 2;
    life.add(o);
    movers.push({ o, f: (t) => { const s = (t * 8 + (dir > 0 ? 0 : 120)) % 240; o.position.set(dir > 0 ? -120 + s : 120 - s, 0, 8 + dir * 2.3); o.scale.setScalar(Math.min(1, s / 10, (240 - s) / 10) + 0.001); } });
  }
  const train = makeTrain();
  scene.add(train);
  train.rotation.y = Math.PI / 2;
  animated.push((t) => { train.position.set(-138, 11, -130 + Math.sin(t * 0.08) * 170); });

  const boats = [0, 1, 2, 3, 4, 5].map((i) => {
    const b = makeBoat(RAINBOW[i]);
    scene.add(b);
    return b;
  });
  animated.push((t) => boats.forEach((b, i) => {
    const a = t * 0.03 + i * 1.3;
    const [cx, cz, r] = i < 4 ? [-80 + i * 60, 125 + (i % 2) * 25, 22] : [180 + (i - 4) * 80, 10 + (i - 4) * 20, 18];
    b.position.set(cx + Math.cos(a) * r, -0.6 + Math.sin(t * 1.5 + i) * 0.1, cz + Math.sin(a) * r);
    b.rotation.set(0, -a, Math.sin(t + i) * 0.06);
  }));

  /* interactive props */
  const sparks = new Map<string, THREE.Object3D>();
  const sGeo = starGeo(0.6, 0.25);
  const sMat = new THREE.MeshBasicMaterial({ color: "#ffd23f" });
  for (const s of SPARKS) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(sGeo, sMat), glowSprite("#ffcf40", 3, 0.7));
    g.position.set(s.x, 1.3, s.z);
    scene.add(g);
    sparks.set(s.id, g);
  }
  const rings = new Map<SpotId, THREE.Object3D>();
  const ringGeo = new THREE.RingGeometry(2.6, 3.1, 40).rotateX(-Math.PI / 2);
  const ringMatG = new THREE.MeshBasicMaterial({ color: "#ffc93c", transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const camIcon = (() => { const b = new Batch(); b.box("#2b2350", 0, -0.35, 0, 1.1, 0.7, 0.5); b.add(UNIT.cyl, "#7ef9ff", 0, 0, 0.3, 0.45, 0.2, 0.45, 0, Math.PI / 2); b.box("#ff4f8b", 0.3, 0.35, 0, 0.3, 0.15, 0.3); return b.geometry(); })();
  for (const s of SPOTS) {
    const g = new THREE.Group();
    g.position.set(s.x, 0.12, s.z);
    const icon = new THREE.Mesh(camIcon, solidMat);
    icon.position.y = 3.4;
    g.add(new THREE.Mesh(ringGeo, ringMatG), icon);
    scene.add(g);
    rings.set(s.id, g);
  }
  const posters = new Map<ClueId, THREE.Object3D>();
  for (const [id, c] of Object.entries(CLUES)) {
    const g = new THREE.Group();
    const b = new Batch();
    for (const s of [-1, 1]) b.box("#3d3a5c", s * 0.9, 0, 0, 0.15, 3, 0.15);
    b.box("#3d3a5c", 0, 1.1, 0, 2.2, 1.9, 0.1);
    const s = sign("CLUE", 2, 1.7, "#7b2ff7", "#ffd23f", "★ ★ ★", true);
    s.position.set(0, 2.05, 0);
    s.children.forEach((m) => { m.position.z *= 1.3; });
    const gl = glowSprite("#c77dff", 5, 0.6);
    gl.position.y = 2;
    g.add(b.mesh(solidMat), s, gl);
    g.position.set(c.x, 0, c.z - 1);
    scene.add(g);
    posters.set(id as ClueId, g);
  }

  const sunDir = new THREE.Vector3();
  const setTime = (t: number) => {
    const k = skyAt(t);
    night = k.night;
    skyU.top.value.copy(k.top);
    skyU.hor.value.copy(k.hor);
    skyU.sunCol.value.copy(k.sun);
    fog.color.copy(k.hor);
    sun.color.copy(k.sun);
    sun.intensity = k.si;
    hemi.intensity = k.hemi;
    hemi.color.set("#e6f2ff").lerp(new THREE.Color("#b8b0ff"), k.night);
    sunDir.set(-0.55, k.el, 0.6).normalize();
    skyU.sunDir.value.copy(sunDir);
    facadeMats.forEach((m) => { m.emissiveIntensity = k.night * 0.95; });
    starMat.opacity = Math.max(0, k.night - 0.4) * 1.6;
    (lampGlow.material as THREE.PointsMaterial).opacity = k.night * 0.9;
    cloudMat.color.set("#ffffff").lerp(k.hor, 0.25 + k.night * 0.6);
    waterU.deep.value.set("#1f78c8").lerp(new THREE.Color("#1a2466"), k.night);
    waterU.shallow.value.set("#4fc3e8").lerp(new THREE.Color("#4a4aa0"), k.night);
  };
  setTime(0);

  return {
    scene, sun, setTime, sparks, rings, posters, lanterns,
    setDetail: (level) => {
      life.visible = level > 0;
      movers.forEach((m, i) => { m.o.visible = level > 1 || i % 2 === 0; });
    },
    update: (t, dt, focus) => {
      waterU.time.value = t;
      sky.position.copy(focus);
      stars.position.copy(focus);
      clouds.position.set(focus.x, 0, focus.z);
      clouds.rotation.y = t * 0.004;
      const snapX = Math.round(focus.x / 2) * 2, snapZ = Math.round(focus.z / 2) * 2;
      sun.target.position.set(snapX, 0, snapZ);
      sun.position.set(snapX + sunDir.x * 120, sunDir.y * 120 + 20, snapZ + sunDir.z * 120);
      for (const f of animated) f(t, dt);
      if (life.visible) for (const m of movers) if (m.o.visible) m.f(t);
      for (const s of sparks.values()) if (s.visible) { s.rotation.y = t * 2.5; s.position.y = 1.3 + Math.sin(t * 2.5 + s.position.x) * 0.2; }
      for (const r of rings.values()) { r.children[1].rotation.y = t * 1.5; r.children[1].position.y = 3.4 + Math.sin(t * 2) * 0.2; }
    },
  };
}
