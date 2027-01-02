import * as THREE from "three";
import { HOPS, LOC, RAMPS, STATIONS, type Area, type Prop } from "../core/map";
import { LANTERNS } from "../core/puzzles";
import { RAINBOW } from "./city";
import { Batch, canvasTex, FONT, glowMat, glowSprite, sign, solidMat, starGeo, UNIT } from "./kit";

type Anim = (t: number, night: number) => void;
export type Props = { group: THREE.Group; anims: Anim[]; lanterns: THREE.Mesh[] };

const cyl = (rt: number, rb: number, h: number, n = 24) => new THREE.CylinderGeometry(rt, rb, h, n);
const beamMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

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

const RAMP_TEXT = { downtown: ["GARDINER", "to the DVP, 404 & 401"], ridge: ["TO HIGHWAY 404", "Toronto & Whitby"], whitby: ["HIGHWAY 401", "Toronto & Richmond Hill"] };

/** Hand-built landmarks. Each is modelled around its own origin with the front facing +z. */
export function buildProps(A: Area): Props {
  const group = new THREE.Group();
  const anims: Anim[] = [];
  const lanterns: THREE.Mesh[] = [];
  const solid = new Batch(), glow = new Batch(), decal = new Batch();
  let G = group, P: Prop;
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; G.add(o); return o; };
  const addSign = (text: string, x: number, y: number, z: number, w: number, h: number, bg: string, fg = "#fff", ry = 0, sub?: string, dbl = false) => put(sign(text, w, h, bg, fg, sub, dbl), x, y, z, ry);
  const plane = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0) => put(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex })), x, y, z, ry);
  const localX = (p: { x: number; z: number }) => (p.x - P.x) * Math.cos(P.rot) - (p.z - P.z) * Math.sin(P.rot);
  const station = STATIONS.find((s) => s.id === A.id)!;
  const arch = (text: string, w: number, h: number, post: string, bg: string, fg = "#fff", sub?: string) => {
    for (const s of [-1, 1]) solid.cyl(post, s * (w / 2), 0, 0, 0.3, h + 1);
    addSign(text, 0, h, 0, w, sub ? 3 : 2.2, bg, fg, 0, sub, true);
  };
  const shop = (w: number, h: number, d: number, body: string, stripe: string, bg: string, text: string) => {
    const f = d / 2;
    solid.box(body, 0, 0, 0, w, h, d).box("#fff4e6", 0, h, 0, w + 0.8, 0.5, d + 0.8);
    glow.box("#ffe2a8", 0, 0.8, f + 0.03, w * 0.8, 2.4, 0.1);
    solid.box("#6b3f2a", 0, 0, f + 0.08, 1.8, 2.8, 0.1);
    for (let i = 0; i < 8; i += 1) solid.add(UNIT.box, i % 2 ? "#fff" : stripe, -w / 2 + (i + 0.5) * (w / 8), 3.6, f + 0.9, w / 8, 0.18, 2, 0, 0.3);
    addSign(text, 0, h + 1.5, f, w, 2.2, bg, "#fff4e0", 0, undefined, true);
  };

  const make: Record<string, (w: number, h: number, d: number) => void> = {
    needle: () => {
      const k = 1.15, Y = (y: number) => y * k;
      solid.cyl("#d8d4e0", 0, 0, 0, 4.6, 3);
      solid.add(cyl(2.2, 3.8, Y(62), 6), "#e6e2ea", 0, Y(31), 0);
      for (let i = 0; i < 3; i += 1) { const a = (i / 3) * Math.PI * 2; solid.add(cyl(0.4, 2.2, Y(50), 4), "#d4d0dc", Math.cos(a) * 2.6, Y(25), Math.sin(a) * 2.6); }
      solid.add(cyl(9, 3, 5), "#f0eef4", 0, Y(58), 0).add(cyl(9.4, 9.4, 4.5), "#f0eef4", 0, Y(58) + 4.7, 0).add(cyl(5.5, 9, 3), "#e04f7a", 0, Y(58) + 8.4, 0);
      solid.add(cyl(1.5, 2.2, Y(18), 8), "#e6e2ea", 0, Y(75), 0).add(cyl(3, 2.6, 2.8, 12), "#f0eef4", 0, Y(80), 0);
      for (let i = 0; i < 6; i += 1) solid.add(cyl(1.1 - i * 0.17, 1.25 - i * 0.17, Y(5), 8), i % 2 ? "#ffffff" : "#ff4f6d", 0, Y(85.5 + i * 5), 0);
      const ringMat = new THREE.MeshBasicMaterial({ color: "#ff5cc8", fog: false });
      put(new THREE.Mesh(new THREE.CylinderGeometry(9.55, 9.55, 2, 24, 1, true), ringMat), 0, Y(58) + 4.7, 0);
      const halo = put(glowSprite("#ff5cc8", 44, 0.35), 0, Y(58) + 4, 0);
      const tip = put(glowSprite("#ff3355", 10), 0, Y(114), 0);
      anims.push((t, night) => {
        ringMat.color.setHSL((t * 0.05) % 1, 0.9, 0.62);
        halo.material.color.copy(ringMat.color);
        halo.material.opacity = 0.15 + night * 0.5;
        tip.visible = Math.sin(t * 3) > -0.3;
      });
      addSign("SKY NEEDLE", 0, 4.2, 4.8, 8, 1.8, "#2b2350", "#ffd23f");
    },
    dome: (w) => {
      const r = w / 2;
      solid.add(cyl(r, r, 9, 32), "#c9d3e6", 0, 4.5, 0).add(cyl(r + 0.4, r + 0.4, 1, 32), "#3a6fd8", 0, 9.3, 0);
      solid.add(new THREE.SphereGeometry(0.5, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#f6f8ff", 0, 9.6, 0, w, 22, w);
      for (const o of [-0.5, 0, 0.5]) solid.add(new THREE.TorusGeometry(r * Math.sqrt(1 - o * o), 0.35, 4, 24, Math.PI), "#c9d3e6", o * r, 9.6, 0, 1, 11 / r, 1, Math.PI / 2);
      glow.add(new THREE.CylinderGeometry(r + 0.1, r + 0.1, 1.6, 32, 1, true), "#ffe8b8", 0, 5.5, 0);
      addSign("MAPLE DOME", r + 0.3, 5.5, 0, 14, 3, "#2a55b8", "#fff", Math.PI / 2);
    },
    arena: (w, h, d) => {
      const f = d / 2;
      solid.box("#e3cfa8", 0, 0, 0, w, 10, d).box("#5d7fd0", 0, 10, 0, w - 1, 4, d - 1).box("#f4f6ff", 0, 14, 0, w, 0.8, d);
      solid.add(new THREE.SphereGeometry(0.5, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#e8eeff", 0, 14.6, 0, w - 2, (h - 14) * 2, d - 2);
      glow.box("#7ef9ff", 0, 12.6, 0, w - 0.8, 0.6, d - 0.8).box("#ff7ac0", 0, 11.2, 0, w - 0.8, 0.4, d - 0.8);
      for (let i = -5; i <= 5; i++) if (Math.abs(i) > 2) glow.box("#ffe8b8", i * 2.1, 2, 0, 1.1, 6, d + 0.1);
      for (let i = -4; i <= 4; i++) glow.box("#ffe8b8", 0, 2, i * 2.2, w + 0.1, 6, 1.1);
      solid.box("#2b2350", 0, 0, f, 11, 6, 1.2);
      glow.box("#ffe9b0", 0, 0, f + 0.62, 8, 4.4, 0.1);
      decal.box("#e8336d", 0, 0.04, f + 3.5, 5, 0.03, 6);
      addSign("LAKESIDE ARENA", 0, 8, f + 0.5, 18, 3.4, "#2b2350", "#7ef9ff");
      addSign("LAKESIDE ARENA", 0, 12, -f + 0.3, 14, 2.6, "#2b2350", "#7ef9ff", Math.PI);
      const beams = put(new THREE.Group(), 0, 16, 0);
      for (let i = 0; i < 4; i += 1) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(3, 0.4, 80, 10, 1, true).translate(0, 40, 0), beamMat(RAINBOW[(i * 2) % 7]));
        m.rotation.set(0.4, (i * Math.PI) / 2, 0, "YXZ");
        beams.add(m);
      }
      anims.push((t, night) => { beams.rotation.y = t * 0.4; beams.visible = night > 0.6; });
    },
    studio: (w, h, d) => {
      const f = d / 2;
      solid.box("#ff9a5c", 0, 0, 0, w, h, d).add(cyl(0.5, 0.5, 1, 20), "#ffd9b8", 0, h, 0, 6, w, d, 0, 0, Math.PI / 2);
      for (let i = 0; i < 8; i += 1) solid.box(i % 2 ? "#ff7a45" : "#ffa877", -w / 2 + (i + 0.5) * (w / 8), 0, f + 0.1, w / 8, h, 0.2);
      solid.box("#2b2350", 0, 0, f + 0.25, 6, 5, 0.2);
      addSign("CHANNEL MAPLE", 0, 8.4, f + 0.3, 18, 4.2, "#2b2350", "#ffd23f", 0, "STUDIOS · Home of Rooftop Rangers");
      addSign("ON AIR", 5, 4.6, f + 0.3, 2.6, 1, "#ff3b5c");
      solid.cyl("#e8e8f0", 7, h, -3, 0.4, 10).add(UNIT.dome, "#ffffff", 7, h + 10, -3, 6, 3.5, 6, 0, Math.PI * 0.8);
      solid.box("#2b2350", -5, h + 2, f - 3, 8, 5, 0.6);
      for (let i = 0; i < 6; i += 1) solid.add(UNIT.box, i % 2 ? "#fff" : "#2b2350", -8.4 + i * 1.35, h + 8 + i * 0.32, f - 3, 1.35, 1.2, 0.6, 0, 0, 0.23);
    },
    hall: (w, h, d) => {
      for (const s of [-1, 1]) {
        const hh = s < 0 ? h - 4 : h + 4;
        for (let i = 0; i < 9; i += 1) {
          const a = 0.4 + i * 0.15, px = s * Math.sin(a) * 14.5, pz = 9.5 - Math.cos(a) * 14.5, ry = -s * a;
          solid.box("#d9d3c7", px, 0, pz, 2.5, hh, 3, ry);
          for (let y = 5; y < hh - 1; y += 3) glow.box("#ffe8b8", px, y, pz, 2.0, 0.7, 3.1, ry);
        }
      }
      solid.box("#cfc8bc", 0, 0, 0, w, 3, d).cyl("#d8d2c8", 0, 3, 1, 3, 3).add(UNIT.ball, "#f4f0e8", 0, 7.5, 1, 13, 5, 11);
    },
    sign: (w) => {
      solid.box("#f4f4f8", 0, 0, 0, w + 1, 0.6, 2);
      const step = w / 7;
      const tex = canvasTex(1024, 180, (c) => {
        c.font = `900 170px ${FONT}`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 12; c.strokeStyle = "#fff";
        "TORONTO".split("").forEach((ch, i) => { const x = ((i + 0.5) * 1024) / 7; c.strokeText(ch, x, 98, 130); c.fillStyle = RAINBOW[i]; c.fillText(ch, x, 98, 130); });
      });
      put(new THREE.Mesh(new THREE.PlaneGeometry(step * 7, (step * 7 * 180) / 1024), new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide })), 0, 2.4, 0);
      decal.box("#8fd3f4", 0, 0.04, -8, 26, 0.04, 10);
      for (const x of [-7, 0, 7]) solid.add(new THREE.TorusGeometry(5.5, 0.35, 6, 20, Math.PI), "#ffffff", x, 0, -8, 1, 1, 1, Math.PI / 2);
    },
    mall: (w, h, d) => {
      const f = d / 2, door = localX(LOC.mall);
      solid.box("#ffb3d6", 0, 0, 0, w, h, d).box("#ffffff", 0, h, 0, w + 1, 0.8, d + 1);
      solid.add(cyl(0.5, 0.5, 1, 20), "#bfe9ff", 0, h + 0.5, 0, 9, w - 8, d * 0.7, 0, 0, Math.PI / 2);
      for (let x = -w / 2 + 3; x < w / 2 - 2; x += 4.8) {
        glow.box(Math.round(x) % 2 ? "#fff0fa" : "#ffd1ec", x, 0.4, f + 0.05, 4, 5, 0.1);
        solid.box("#ffffff", x + 2.4, 0, f + 0.2, 0.6, 6, 0.5);
      }
      solid.box("#d6338a", door, 5.6, f + 1.6, 14, 0.7, 3.2).box("#c2187a", door, 0, f + 0.1, 5, 4.6, 0.2);
      glow.box("#ff7ac0", 0, h - 1.2, 0, w + 0.3, 0.5, d + 0.3);
      addSign("SPARKLE GALLERIA", door, 9, f + 0.1, 24, 4.4, "#c2187a");
      addSign("SPARKLE GALLERIA", -door, 9, f + 0.1, 20, 3.8, "#c2187a");
      addSign("SPARKLE GALLERIA", w / 2 + 0.1, 8, 0, 12, 3, "#c2187a", "#fff", Math.PI / 2);
      const s = put(new THREE.Mesh(starGeo(3.5, 1), new THREE.MeshBasicMaterial({ color: "#ffd23f" })), door, h + 10, 0);
      s.add(glowSprite("#ffb3e6", 16, 0.6));
      anims.push((t) => { s.rotation.y = t; });
    },
    screens: (w, h, d) => {
      const f = d / 2;
      solid.box("#3a3160", 0, 0, 0, w, h, d);
      const texes = [0, 1, 2, 3, 4, 5].map(billboardTex);
      [[0, 11.5, 13], [0, 19.5, 11], [-10.8, 10.5, 8], [10.8, 10.5, 8], [-10.8, 16.5, 8], [10.8, 16.5, 8]].forEach(([x, y, sw], i) => {
        const sh = (sw * 9) / 16;
        solid.box("#231c3d", x, y - sh / 2 - 0.3, f, sw + 0.6, sh + 0.6, 0.5);
        const mat = plane(texes[i], sw, sh, x, y, f + 0.3).material;
        anims.push((t) => { mat.map = texes[(i + Math.floor(t / 6 + i * 0.5)) % 6]; });
      });
      addSign("SPARK SQUARE", 0, 5.6, f + 0.1, 14, 2.6, "#231c3d", "#ffd23f");
    },
    union: (w, h, d) => {
      const f = d / 2;
      solid.box("#e6dcc8", 0, 0, -1, w, h, d - 2).box("#d8ccb4", 0, h, 0, w + 0.8, 1, d + 0.8).box("#e6dcc8", 0, h + 1, 0, 22, 3, d);
      glow.box("#ffe8b8", 0, 1, f - 2 + 0.05, w * 0.9, 8, 0.1);
      for (let x = -20; x <= 20; x += 2.5) solid.cyl("#f4ecdc", x, 0, f - 0.8, 0.6, h);
      solid.box("#178a5e", 0, 0, f, 8, 4.5, 0.6);
      glow.box("#d8fff0", 0, 0, f + 0.32, 6, 3.6, 0.1);
      addSign("UNION STATION", 0, h + 2.6, f + 0.05, 18, 2.6, "#5a4a3a", "#fff4e0");
      addSign("LAKE LINE", 0, 6.2, f + 0.4, 12, 3, "#178a5e", "#fff", 0, "Trains & subway");
    },
    clock: (w, h) => {
      solid.box("#b97a5e", 0, 0, 0, w, h, w).box("#e0c8a8", 0, h - 7, 0, w + 0.6, 0.6, w + 0.6).box("#e0c8a8", 0, h, 0, w + 0.8, 0.8, w + 0.8);
      solid.add(UNIT.cone4, "#5f9e8a", 0, h + 5.8, 0, w, 10, w);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, x = Math.sin(a) * (w / 2 + 0.05), z = Math.cos(a) * (w / 2 + 0.05);
        glow.add(UNIT.cyl, "#fff6dc", x, h - 3.4, z, 4, 0.2, 4, a, Math.PI / 2);
        solid.box("#2b2350", x * 1.06, h - 3.4, z * 1.06, 0.3, 1.5, 0.1, a).box("#2b2350", x * 1.06 + Math.cos(a) * 0.5, h - 3.5, z * 1.06 - Math.sin(a) * 0.5, 1.1, 0.3, 0.1, a);
      }
    },
    wheel: () => {
      const R0 = 9.5, cy = 12.5;
      for (const s of [-1, 1]) for (const f of [-1, 1]) solid.add(UNIT.box, "#ffffff", s * 2.4, cy / 2, f * 1.7, 0.6, cy + 1, 0.6, 0, 0, s * 0.33);
      const wheel = put(new THREE.Group(), 0, cy, 0);
      const wb = new Batch(), wg = new Batch();
      for (const f of [-1, 1]) {
        wb.add(new THREE.TorusGeometry(R0, 0.25, 6, 48), "#ffffff", 0, 0, f);
        for (let i = 0; i < 12; i += 1) wb.add(UNIT.box, "#ffd1ec", Math.cos((i / 12) * 6.283) * R0 / 2, Math.sin((i / 12) * 6.283) * R0 / 2, f, R0, 0.18, 0.18, 0, 0, (i / 12) * 6.283);
      }
      for (let i = 0; i < 36; i += 1) wg.ball(RAINBOW[i % 7], Math.cos((i / 36) * 6.283) * R0, Math.sin((i / 36) * 6.283) * R0, 1.3, 0.45, 1, UNIT.ico0);
      wb.add(UNIT.cyl, "#ff5c8a", 0, 0, 0, 2.4, 4.4, 2.4, 0, Math.PI / 2);
      wheel.add(wb.mesh(solidMat), wg.mesh(glowMat, false));
      const cab = new THREE.InstancedMesh(new Batch().box("#ffffff", 0, -2.4, 0, 2.2, 1.2, 1.8).box("#ffffff", 0, -0.4, 0, 2.4, 0.3, 2).box("#ffffff", 0, -1.3, 0, 0.15, 1.3, 0.15).geometry(), solidMat, 12);
      for (let i = 0; i < 12; i++) cab.setColorAt(i, new THREE.Color(RAINBOW[i % 7]));
      cab.frustumCulled = false;
      G.add(cab);
      const m = new THREE.Matrix4();
      anims.push((t) => {
        wheel.rotation.z = t * 0.12;
        for (let i = 0; i < 12; i++) { const a = t * 0.12 + (i / 12) * Math.PI * 2; cab.setMatrixAt(i, m.makeTranslation(Math.cos(a) * R0, cy + Math.sin(a) * R0, 0)); }
        cab.instanceMatrix.needsUpdate = true;
      });
    },
    mural: (w, h) => {
      solid.box("#fff4e6", 0, 0, 0, w, h, 1.2);
      const tex = canvasTex(512, 288, (c, cw, ch) => {
        c.fillStyle = "#2b2d6e"; c.fillRect(0, 0, cw, ch);
        RAINBOW.forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 22; c.beginPath(); c.arc(cw / 2, ch + 20, 230 - i * 22, Math.PI, 0); c.stroke(); });
        c.fillStyle = "#fff";
        for (const cx of [70, 440]) for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(cx + (i - 2) * 22, 250 - (i % 2) * 14, 28, 0, 7); c.fill(); }
        c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(256, 250, 50, 0, 7); c.fill();
        c.font = `900 40px ${FONT}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText("DREAM BIG", 256, 44);
      });
      plane(tex, 15.4, 8.4, 0, 4.5, 0.62);
      plane(tex, 15.4, 8.4, 0, 4.5, -0.62, Math.PI);
    },
    garage: () => {
      solid.box("#3a86ff", 0, 0, 0, 7, 3.6, 4).box("#ffd23f", 0, 3.6, 0.5, 8, 0.5, 5.4).box("#dfe6f0", 0, 0, 2.02, 4.5, 2.8, 0.1);
      for (let i = 0; i < 5; i++) solid.box("#b8c2d0", 0, 0.4 + i * 0.5, 2.08, 4.5, 0.06, 0.05);
      addSign("GEAR GARAGE", 0, 5, 2.5, 7.5, 1.7, "#1d3f8a", "#ffd23f", 0, undefined, true);
    },
    racer: () => {
      for (const s of [-1, 1]) solid.cyl("#333344", s * 4, 0, 0, 0.2, 6);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) solid.box((i + j) % 2 ? "#222" : "#fff", -3.5 + i, 6 + j, 0, 1, 1, 0.3);
      addSign("CITY RACES", 0, 5.2, 0, 7, 1.4, "#ff4f6d", "#fff", 0, undefined, true).children.forEach((m) => { m.position.z *= 4; });
    },
    subway: (w, h, d) => {
      solid.box("#8a90a8", 0, 0, 0, w, h - 0.6, d).box("#ffc93c", 0, h - 0.6, 0.3, w + 0.6, 0.6, d + 0.8).box("#2b2350", 0, 0, d / 2 + 0.03, 2.8, 3, 0.1);
      addSign("SUBWAY", 0, h + 1, d / 2, 5, 1.6, "#2b2350", "#ffc93c", 0, undefined, true);
    },
    ramp: (w) => {
      const [t, sub] = RAMP_TEXT[A.id];
      arch(t, w, 8, "#9aa3b5", "#1f5fa8", "#fff", sub);
    },
    station: (w, h, d) => {
      const f = d / 2;
      solid.box("#f4f6f4", 0, 0, 0, w, h, d).box("#1f9e6e", 0, h, 1, w + 3, 0.7, d + 3).box("#1f9e6e", 0, 0, 0, w + 0.1, 1.2, d + 0.1);
      glow.box("#d8fff0", 0, 1.2, f + 0.04, w * 0.7, 3, 0.1);
      for (const s of [-1, 1]) solid.cyl("#f4f6f4", s * (w / 2), 0, f + 2, 0.25, h);
      addSign("LAKE LINE", 0, h + 2.2, f + 2.4, 12, 3, "#178a5e", "#fff", 0, station.name, true);
    },
    cafe: (w, h, d) => {
      shop(w, h, d, "#c98a6a", "#e85d75", "#6b3f2a", "MAPLE BEAN CAFE");
      for (const o of [-5, 5]) {
        solid.cyl("#ffffff", o, 0, d / 2 + 3, 0.08, 2.6).cyl("#ffffff", o, 0.9, d / 2 + 3, 0.8, 0.08);
        solid.add(UNIT.cone, o < 0 ? "#ff6fae" : "#3ccfc0", o, 2.9, d / 2 + 3, 3, 1, 3);
      }
    },
    snacks: (w, h, d) => shop(w, h, d, "#7cc6e0", "#1d6f9a", "#1d6f9a", "HARBOUR SNACKS"),
    grove: () => {
      solid.box("#7a5aa8", 0, 0, 0, 16, 1, 8).box("#9a7ac8", 0, 1, 0, 15, 0.1, 7);
      for (const s of [-1, 1]) solid.cyl("#c8553d", s * 7.5, 0, -3, 0.45, 9);
      solid.box("#c8553d", 0, 8.5, -3, 19, 0.8, 1).box("#3d2a55", 0, 9.3, -3, 21, 0.6, 1.6);
      addSign("LANTERN GROVE", 0, 11.2, -3, 12, 2.4, "#3d2a55", "#ffe6a3", 0, undefined, true);
      LANTERNS.forEach((l, i) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), new THREE.MeshBasicMaterial({ color: l.color }));
        m.scale.y = 1.25;
        // Kept in world space so sparks can burst from them.
        m.position.set(P.x - 5.4 + i * 3.6, 5.6, P.z - 1);
        m.add(glowSprite(l.color, 6, 0.6));
        solid.box("#3d2a55", -5.4 + i * 3.6, 6.8, -1, 0.08, 2, 0.08);
        group.add(m);
        lanterns.push(m);
      });
      solid.box("#c8553d", 0, 8.6, -2, 15, 0.3, 2.4);
      for (let i = 0; i < 28; i += 1) {
        const a = (i / 28) * Math.PI * 2, lx = Math.cos(a) * 17, lz = 8 + Math.sin(a) * 13;
        glow.add(UNIT.ico0, ["#ffd98a", "#ffb3c6", "#ffcf70"][i % 3], lx, 4 + Math.sin(i * 1.3) * 0.6, lz, 0.7, 0.9, 0.7);
        if (i % 4 === 0) solid.cyl("#6b4a3a", lx, 0, lz, 0.12, 4.2, UNIT.cyl6);
      }
    },
    welcome: (w) => arch("WELCOME TO RICHMOND HILL", w, 8, "#6b3f2a", "#7a3e65", "#fff4e0"),
    arch: (w) => arch("WHITBY HARBOUR", w, 6.4, "#1d6f9a", "#1d6f9a"),
    lighthouse: () => {
      solid.cyl("#a8a0a0", 0, 0, 0, 3.8, 1);
      for (let i = 0; i < 5; i++) solid.add(cyl(2.6 - (i + 1) * 0.2, 2.6 - i * 0.2, 3.4, 16), i % 2 ? "#ff4f6d" : "#ffffff", 0, 2.7 + i * 3.4, 0);
      solid.cyl("#333344", 0, 18, 0, 2.4, 0.4);
      glow.cyl("#fff3b0", 0, 18.4, 0, 1.4, 2.4);
      solid.add(UNIT.cone, "#ff4f6d", 0, 22, 0, 4.4, 2.6, 4.4);
      const beam = put(new THREE.Mesh(new THREE.CylinderGeometry(4, 0.5, 50, 10, 1, true).translate(0, 25, 0).rotateZ(Math.PI / 2), beamMat("#fff3b0")), 0, 19.6, 0);
      anims.push((t, night) => { beam.rotation.y = t * 0.8; beam.visible = night > 0.3; });
    },
  };

  for (const p of A.props) {
    P = p;
    G = new THREE.Group();
    G.position.set(p.x, 0, p.z);
    G.rotation.y = p.rot;
    G.updateMatrix();
    group.add(G);
    solid.frame = glow.frame = decal.frame = G.matrix;
    make[p.kind]?.(p.w, p.h, p.d);
  }
  solid.frame = glow.frame = decal.frame = null;

  // Pads that mark where to travel from.
  const pad = (p: { x: number; z: number }, r: number, rim: string, fill: string) => { glow.cyl(rim, p.x, 0.04, p.z, r, 0.04); decal.cyl(fill, p.x, 0.06, p.z, r * 0.82, 0.05); };
  pad(station, 2.6, "#5ef2b0", "#178a5e");
  pad(RAMPS.find((s) => s.id === A.id)!, 4, "#8fc4ff", "#1f5fa8");
  if (A.id === "downtown") pad(HOPS[0], 2, "#ffe27a", "#c98a00");

  group.add(solid.mesh(solidMat), glow.mesh(glowMat, false), decal.mesh(solidMat, false));
  return { group, anims, lanterns };
}
