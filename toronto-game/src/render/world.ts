import * as THREE from "three";
import { AREAS, areaById, CLUES, regionAt, SPARKS, SPOTS, type Area, type Pt } from "../core/map";
import { makeRng } from "../core/rng";
import type { ClueId, Region, SpotId, Vec2 } from "../core/types";
import { buildChunks, buildGround, layered, RAINBOW, setCityNight, streamChunks, type Chunk } from "./city";
import { Batch, glowSprite, glowTex, sign, solidMat, starGeo, UNIT } from "./kit";
import { buildProps } from "./landmarks";
import { carBatch, makeBoat, makeStreetcar, makeTrain } from "./vehicles";

export type World = {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  setTime: (t: number) => void;
  /** `wide` keeps more detail in view for the title flyover. */
  update: (t: number, dt: number, focus: THREE.Vector3, wide?: boolean) => void;
  sparks: Map<string, THREE.Object3D>;
  rings: Map<SpotId, THREE.Object3D>;
  posters: Map<ClueId, THREE.Object3D>;
  lanterns: THREE.Mesh[];
  setDetail: (level: number) => void;
};

const rng = makeRng(2027);

/** A path that vehicles follow. */
function track(pts: Pt[]) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = acc[acc.length - 1];
  const at = (s: number, off: number, out: THREE.Vector3) => {
    s = Math.max(0, Math.min(len, s));
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const L = acc[i] - acc[i - 1] || 1, a = pts[i - 1], dx = (pts[i][0] - a[0]) / L, dz = (pts[i][1] - a[1]) / L, k = s - acc[i - 1];
    out.set(a[0] + dx * k - dz * off, 0, a[1] + dz * k + dx * off);
    return Math.atan2(dx, dz);
  };
  return { len, at };
}

type Zone = { group: THREE.Group; chunks: Chunk[]; life: THREE.Group; movers: { o: THREE.Object3D; f: (t: number) => void }[]; anims: ((t: number, night: number) => void)[] };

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
  const fog = new THREE.Fog("#cdeeff", 140, 560);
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

  const waterU = { time: { value: 0 }, deep: { value: new THREE.Color("#1f78c8") }, shallow: { value: new THREE.Color("#4fc3e8") }, hor: skyU.hor, fogC: { value: fog.color } };
  const waterMat = layered(new THREE.ShaderMaterial({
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
  }), 2);
  let night = 0, detail = 1;
  const lampGlow = new THREE.PointsMaterial({ map: glowTex(), color: "#ffd98a", size: 6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const carGeos = ["#ff6b6b", "#ffd23f", "#4d96ff", "#f8f8f8", "#9b5cff", "#ff9f1c"].map((c) => carBatch(new Batch(), c).geometry());
  const lanterns: THREE.Mesh[] = [];
  const holders = new Map<Region, THREE.Group>(AREAS.map((a) => [a.id, new THREE.Group()]));
  for (const g of holders.values()) scene.add(g);
  const holder = (p: Vec2) => holders.get(regionAt(p.x, p.z))!;
  const zones = new Map<Region, Zone>();

  /** Each area is built the first time it is visited. */
  const buildZone = (A: Area): Zone => {
    const group = holders.get(A.id)!;
    const props = buildProps(A);
    lanterns.push(...props.lanterns);
    group.add(buildGround(A, waterMat), props.group);
    const chunks = buildChunks(A, group);
    group.add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(A.lamps.flatMap(([x, z]) => [x, 5.2, z]), 3)), lampGlow));
    const life = new THREE.Group();
    group.add(life);
    const movers: Zone["movers"] = [];
    const drive = (o: THREE.Object3D, tr: ReturnType<typeof track>, dir: number, lane: number, speed: number, off: number, y = 0) => {
      life.add(o);
      movers.push({ o, f: (t) => {
        const s = (off + t * speed) % tr.len;
        const yaw = tr.at(dir > 0 ? s : tr.len - s, lane * dir, o.position);
        o.position.y = y;
        o.rotation.y = dir > 0 ? yaw : yaw + Math.PI;
        o.scale.setScalar(Math.min(1, s / 10, (tr.len - s) / 10) + 0.001);
      } });
    };
    const hw = A.roads.find((r) => r.cls === 0);
    A.traffic.forEach((pts, k) => {
      const tr = track(pts), fast = !!hw && hw.pts[0][0] === pts[0][0] && hw.pts[0][1] === pts[0][1];
      const n = Math.min(fast ? 8 : 4, Math.max(2, Math.round(tr.len / (fast ? 60 : 90))));
      for (let i = 0; i < n; i++) drive(new THREE.Mesh(carGeos[(i + k) % 6], solidMat), tr, i % 2 ? 1 : -1, fast ? 2.6 : 1.8, fast ? 20 : 10, (i / n) * tr.len);
    });
    A.trams.forEach((pts) => { const tr = track(pts); for (const dir of [1, -1]) drive(makeStreetcar(), tr, dir, 1.8, 8, dir > 0 ? 0 : tr.len / 2); });
    const rail = A.rail.map(track).sort((a, b) => b.len - a.len)[0];
    if (rail) {
      const train = makeTrain();
      train.scale.setScalar(0.8);
      group.add(train);
      const ahead = new THREE.Vector3();
      props.anims.push((t) => {
        const s = rail.len / 2 + Math.sin(t * 0.06) * Math.max(0, rail.len / 2 - 40);
        rail.at(s - 20, 0, train.position); rail.at(s + 20, 0, ahead);
        train.rotation.y = Math.atan2(ahead.x - train.position.x, ahead.z - train.position.z) - Math.PI / 2;
        train.position.lerp(ahead, 0.5);
      });
    }
    A.boats.forEach(([cx, cz, r], i) => {
      const b = makeBoat(RAINBOW[i % 7]);
      if (r < 6) b.scale.setScalar(0.6);
      group.add(b);
      props.anims.push((t) => {
        const a = t * (0.7 / r) + i * 1.3;
        b.position.set(cx + Math.cos(a) * r, 0.1 + Math.sin(t * 1.5 + i) * 0.1, cz + Math.sin(a) * r);
        b.rotation.set(0, -a, Math.sin(t + i) * 0.06);
      });
    });
    const z = { group, chunks, life, movers, anims: props.anims };
    zones.set(A.id, z);
    return z;
  };

  /* clouds */
  const cb = new Batch();
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.283, r = 250 + rng() * 350, y = 170 + rng() * 80;
    for (let k = 0; k < 5; k++) cb.add(UNIT.ico0, "#ffffff", Math.cos(a) * r + k * 14 - 28, y + (k % 2) * 5, Math.sin(a) * r + (k % 3) * 6, 34 - Math.abs(k - 2) * 6, 16, 22);
  }
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, fog: false });
  const clouds = cb.mesh(cloudMat, false);
  scene.add(clouds);

  /* interactive props */
  const sparks = new Map<string, THREE.Object3D>();
  const sGeo = starGeo(0.6, 0.25);
  const sMat = new THREE.MeshBasicMaterial({ color: "#ffd23f" });
  for (const s of SPARKS) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(sGeo, sMat), glowSprite("#ffcf40", 3, 0.7));
    g.position.set(s.x, 1.3, s.z);
    holder(s).add(g);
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
    holder(s).add(g);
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
    g.position.set(c.x, 0, c.z);
    holder(c).add(g);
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
    setCityNight(k.night);
    starMat.opacity = Math.max(0, k.night - 0.4) * 1.6;
    lampGlow.opacity = k.night * 0.9;
    cloudMat.color.set("#ffffff").lerp(k.hor, 0.25 + k.night * 0.6);
    waterU.deep.value.set("#1f78c8").lerp(new THREE.Color("#1a2466"), k.night);
    waterU.shallow.value.set("#4fc3e8").lerp(new THREE.Color("#4a4aa0"), k.night);
  };
  setTime(0);

  let current: Region | null = null;
  return {
    scene, sun, setTime, sparks, rings, posters, lanterns,
    setDetail: (level) => { detail = level; },
    update: (t, _dt, focus, wide = false) => {
      const id = regionAt(focus.x, focus.z);
      const fresh = id !== current;
      const zone = zones.get(id) ?? buildZone(areaById(id));
      if (fresh) { current = id; for (const [k, g] of holders) g.visible = k === id; }
      fog.near = wide ? 260 : [100, 140, 160][detail];
      fog.far = wide ? 800 : [400, 500, 600][detail];
      streamChunks(zone.chunks, focus.x, focus.z, wide ? 420 : [60, 90, 130][detail], fog.far, fresh ? 99 : 1);
      waterU.time.value = t;
      sky.position.copy(focus);
      stars.position.copy(focus);
      clouds.position.set(focus.x, 0, focus.z);
      clouds.rotation.y = t * 0.004;
      const snapX = Math.round(focus.x / 2) * 2, snapZ = Math.round(focus.z / 2) * 2;
      sun.target.position.set(snapX, 0, snapZ);
      sun.position.set(snapX + sunDir.x * 120, sunDir.y * 120 + 20, snapZ + sunDir.z * 120);
      for (const f of zone.anims) f(t, night);
      zone.life.visible = detail > 0;
      if (zone.life.visible) zone.movers.forEach((m, i) => {
        m.o.visible = detail > 1 || i % 2 === 0;
        if (!m.o.visible) return;
        m.f(t);
        if (wide) return;
        const dx = Math.abs(m.o.position.x - focus.x), dz = Math.abs(m.o.position.z - focus.z);
        // Traffic fades out of the way up close so it never blocks the camera.
        if (dx + dz > 260) m.o.visible = false;
        else { const k = THREE.MathUtils.clamp((Math.hypot(dx, dz) - 5) / 5, 0, 1); m.o.scale.multiplyScalar(k); m.o.visible = k > 0.05; }
      });
      for (const s of sparks.values()) if (s.visible && s.parent!.visible) { s.rotation.y = t * 2.5; s.position.y = 1.3 + Math.sin(t * 2.5 + s.position.x) * 0.2; }
      for (const r of rings.values()) { r.children[1].rotation.y = t * 1.5; r.children[1].position.y = 3.4 + Math.sin(t * 2) * 0.2; }
    },
  };
}
