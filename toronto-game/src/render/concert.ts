import * as THREE from "three";
import { HAIRS, SKINS, TOPS } from "../core/catalog";
import { LANTERNS } from "../core/puzzles";
import { makeRng } from "../core/rng";
import type { Look, Worn } from "../core/types";
import { animate, crowdGeo, disposeRig, makeRig, type Rig } from "./character";
import { Particles, PARTY } from "./fx";
import { Batch, canvasTex, FONT, glowMat, glowSprite, glowTex, solidMat, starGeo, UNIT } from "./kit";

/** The Starlight Social stage, a separate little scene. */
export class Concert {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
  readonly fx = new Particles(2500, 1.1);
  private band: Rig[] = [];
  private star: Rig | null = null;
  private beams: THREE.Mesh[] = [];
  private crowd: THREE.InstancedMesh[] = [];
  private crowdBase: { x: number; z: number; p: number }[][] = [];
  private tiles: THREE.Mesh[] = [];
  private screen: THREE.MeshBasicMaterial;
  private pulse = [0, 0, 0, 0];
  private m = new THREE.Matrix4();
  private fw = 0;
  hype = 0;
  celebrate = false;
  calm = false;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color("#120a2e");
    s.fog = new THREE.Fog("#120a2e", 40, 110);
    s.add(new THREE.HemisphereLight("#d8c8ff", "#402060", 2.2));
    const key = new THREE.DirectionalLight("#fff0f8", 2);
    key.position.set(4, 12, 14);
    s.add(key, this.fx.points);

    const b = new Batch(), g = new Batch();
    b.box("#1c1240", 0, -0.5, 10, 120, 0.5, 100);
    b.box("#2e1f66", 0, 0, -2, 30, 1.5, 14);
    g.box("#ff4f8b", 0, 1.2, 5.02, 30, 0.25, 0.1);
    b.box("#3a2a80", 0, 0, 8, 5, 1.5, 6);
    g.box("#7ef9ff", 0, 1.2, 8, 5.05, 0.2, 6.05);
    for (const x of [-15, 15]) { b.box("#8a86a8", x, 0, -6, 0.8, 16, 0.8); b.box("#15102a", x * 1.2, 0, 0, 4, 9, 3); for (let i = 0; i < 3; i++) g.add(new THREE.TorusGeometry(1.1, 0.12, 6, 20), PARTY[i], x * 1.2, 1.8 + i * 2.8, 1.55); }
    b.box("#8a86a8", 0, 16, -6, 31, 0.8, 0.8);
    b.box("#8a86a8", 0, 16, 3, 31, 0.6, 0.6);
    for (let i = 0; i < 40; i++) { const a = Math.PI * (i / 39); g.ball(PARTY[i % 6], Math.cos(a) * 13, 2 + Math.sin(a) * 12.5, -7.5, 0.35); }
    // drum kit
    b.add(UNIT.cyl, "#ff4f8b", 0, 2.4, -4.5, 1.8, 1.2, 1.8, 0, Math.PI / 2);
    for (const x of [-1.4, 1.4]) b.cyl("#ffd23f", x, 3.6, -4.6, 0.7, 0.05);
    s.add(b.mesh(solidMat, false), g.mesh(glowMat, false));

    const tex = canvasTex(1024, 512, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, "#ff3d8b"); gr.addColorStop(0.5, "#7b2ff7"); gr.addColorStop(1, "#00b4d8");
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      const r = makeRng(4);
      c.fillStyle = "rgba(255,255,255,0.5)";
      for (let i = 0; i < 80; i++) { c.beginPath(); c.arc(r() * w, r() * h, r() * 5 + 1, 0, 7); c.fill(); }
      c.fillStyle = "#fff"; c.textAlign = "center"; c.shadowColor = "#000"; c.shadowBlur = 20;
      c.font = `900 110px ${FONT}`; c.fillText("STARLIGHT", w / 2, 220); c.fillText("SOCIAL", w / 2, 340);
      c.font = `700 44px ${FONT}`; c.fillText("★ The Starlings ★", w / 2, 430);
    });
    this.screen = new THREE.MeshBasicMaterial({ map: tex });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), this.screen);
    scr.position.set(0, 8, -8.5);
    s.add(scr);

    for (let i = 0; i < 8; i++) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 2.6, 22, 14, 1, true).translate(0, -11, 0),
        new THREE.MeshBasicMaterial({ color: LANTERNS[i % 4].color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.set(-14 + i * 4, 16, i % 2 ? 3 : -6);
      s.add(beam);
      this.beams.push(beam);
    }
    for (let i = 0; i < 12; i++) {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PARTY[i % 6], transparent: true, opacity: 0.5 }));
      t.position.set(-13.75 + i * 2.5, 1.52, 3.6);
      s.add(t);
      this.tiles.push(t);
    }
    const looks: [Look, Worn][] = [
      [{ skin: SKINS[1], hair: "#ff5c8a", top: "#fff", bottom: "#333", style: "buns" }, { top: "disco-top", bottom: "galaxy-skirt", shoes: "star-boots", extra: "star-clip" }],
      [{ skin: SKINS[5], hair: HAIRS[0], top: "#fff", bottom: "#333", style: "curly" }, { top: "aurora-jacket", bottom: "gold-pants", shoes: "glow-sneakers", extra: "heart-shades" }],
      [{ skin: SKINS[3], hair: HAIRS[6], top: "#fff", bottom: "#333", style: "scarf" }, { top: "moon-jacket", bottom: "comet-pants", shoes: "ruby-boots", extra: "beat-phones" }],
      [{ skin: SKINS[0], hair: HAIRS[3], top: "#fff", bottom: "#333", style: "ponytail" }, { top: "legend-top", bottom: "spark-skirt", shoes: "star-boots", extra: "fairy-wings" }],
    ];
    [[-7.5, 2.2], [-3.8, 1.2], [3.8, 1.2], [7.5, 2.2]].forEach(([x, z], i) => {
      const r = makeRig(...looks[i]);
      r.root.position.set(x, 1.5, z);
      r.root.scale.setScalar(1.7);
      s.add(r.root);
      this.band.push(r);
    });

    const r = makeRng(11);
    const sticks: number[] = [], stickC: number[] = [];
    for (let k = 0; k < 6; k++) {
      const mesh = new THREE.InstancedMesh(crowdGeo(TOPS[k], SKINS[k], HAIRS[(k * 3) % 8]), solidMat, 40);
      const base: { x: number; z: number; p: number }[] = [];
      for (let i = 0; i < 40; i++) {
        let x = (r() - 0.5) * 44; const z = 8 + r() * 22;
        if (Math.abs(x) < 4 && z < 14) x += 8 * Math.sign(x || 1);
        base.push({ x, z, p: r() * 6 });
        if (i % 2) { sticks.push(x + 0.4, 2.6, z); const c = new THREE.Color(PARTY[(i + k) % 6]); stickC.push(c.r, c.g, c.b); }
      }
      mesh.frustumCulled = false;
      this.crowd.push(mesh); this.crowdBase.push(base); s.add(mesh);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sticks, 3));
    sg.setAttribute("color", new THREE.Float32BufferAttribute(stickC, 3));
    this.sticks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.3, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.add(this.sticks);
    for (const x of [-11, 11]) {
      const st = new THREE.Mesh(starGeo(1.6, 0.5), new THREE.MeshBasicMaterial({ color: "#ffd23f" }));
      st.position.set(x, 11, -5);
      st.add(glowSprite("#ffb3e6", 8, 0.6));
      s.add(st);
      this.starsDeco.push(st);
    }
  }
  private sticks: THREE.Points;
  private starsDeco: THREE.Mesh[] = [];

  setStar(look: Look, worn: Worn) {
    if (this.star) disposeRig(this.star);
    this.star = makeRig(look, worn);
    this.star.root.position.set(0, 1.5, 4.6);
    this.star.root.scale.setScalar(1.8);
    this.scene.add(this.star.root);
  }

  hit(lane: number) {
    this.pulse[lane] = 1;
    this.hype = Math.min(1, this.hype + 0.08);
    this.fx.burst(-9 + lane * 6, 2, 4, 14, 7, [LANTERNS[lane].color, "#ffffff"], 0.9, 6);
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 68 : 50;
    this.frame();
  }
  private framed = "";
  /** Keep the performers in the upper part of the screen, clear of the lanes or credits. */
  private frame() {
    const a = this.camera.aspect, key = `${a}${this.celebrate}`;
    if (key === this.framed) return;
    this.framed = key;
    const lift = a < 1 ? 0.2 : this.celebrate ? 0.16 : 0.2;
    this.camera.setViewOffset(1000 * a, 1000, 0, 1000 * lift, 1000 * a, 1000);
  }

  update(t: number, dt: number) {
    const mv = this.calm ? 0.2 : 1;
    this.hype = Math.max(0.2, this.hype - dt * 0.1);
    const portrait = this.camera.aspect < 1;
    this.frame();
    const dist = (portrait ? 27 : this.camera.aspect < 1.6 ? 21 : 18.5) + (this.celebrate ? 5 : 0);
    const sway = Math.sin(t * 0.25) * (this.celebrate ? 8 : 3) * mv;
    this.camera.position.set(sway, this.celebrate ? 7 : 5.2, dist);
    this.camera.lookAt(0, this.celebrate ? 5 : 4.2, 2);
    this.band.forEach((r, i) => animate(r, this.celebrate ? "cheer" : "dance", t + i * 0.7, dt));
    if (this.star) animate(this.star, this.celebrate ? (Math.floor(t / 3) % 2 ? "spin" : "cheer") : "dance", t, dt);
    this.pulse = this.pulse.map((p) => Math.max(0, p - dt * 3));
    this.beams.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 1.3 * mv + i) * 0.5;
      b.rotation.x = Math.cos(t * 0.9 * mv + i * 2) * 0.35 - 0.2;
      (b.material as THREE.MeshBasicMaterial).opacity = 0.1 + this.pulse[i % 4] * 0.2 + (this.celebrate ? 0.08 : 0);
    });
    this.tiles.forEach((tl, i) => { (tl.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.5 * Math.max(0, Math.sin(t * 5 * mv + i)); });
    this.starsDeco.forEach((s) => { s.rotation.y = t * 1.5; });
    const amp = (this.celebrate ? 0.9 : 0.25 + this.hype * 0.5) * mv;
    this.crowd.forEach((mesh, k) => {
      this.crowdBase[k].forEach((c, i) => mesh.setMatrixAt(i, this.m.makeRotationY(Math.PI).setPosition(c.x, Math.abs(Math.sin(t * 5.2 + c.p)) * amp, c.z)));
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.sticks.position.set(Math.sin(t * 2.6) * 0.3 * mv, Math.abs(Math.sin(t * 5.2)) * amp, 0);
    if (this.celebrate) {
      this.fw -= dt;
      if (this.fw <= 0) {
        this.fw = this.calm ? 1.6 : 0.45;
        this.fx.firework((Math.random() - 0.5) * 40, 12 + Math.random() * 8, -12, 10);
        this.fx.burst((Math.random() - 0.5) * 20, 14, 4, 30, 6, PARTY, 3, 3);
      }
    }
    this.fx.update(dt);
  }
}
