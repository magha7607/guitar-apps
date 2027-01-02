import * as THREE from "three";
import { canvasTex, glowTex, starGeo } from "./kit";

export const PARTY = ["#ff4f8b", "#ffd23f", "#3ccf91", "#3a9bff", "#b06bff", "#ff8c42"];

export class Particles {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private base: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grav: Float32Array;
  private i = 0;
  private c = new THREE.Color();
  scale = 1;

  constructor(private n = 1500, size = 0.7) {
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.points.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, color: string, vx: number, vy: number, vz: number, life = 1, grav = 4) {
    const i = (this.i = (this.i + 1) % this.n);
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.c.set(color).toArray(this.base, i * 3);
    this.life[i] = this.max[i] = life;
    this.grav[i] = grav;
  }

  burst(x: number, y: number, z: number, count = 30, speed = 5, colors = PARTY, life = 1.2, grav = 5) {
    const n = Math.ceil(count * this.scale);
    for (let k = 0; k < n; k += 1) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = speed * (0.5 + Math.random() * 0.5);
      this.emit(x, y, z, colors[k % colors.length], Math.cos(a) * r * s, u * s + speed * 0.3, Math.sin(a) * r * s, life * (0.6 + Math.random() * 0.4), grav);
    }
  }

  firework(x: number, y: number, z: number, speed = 16) {
    const col = [PARTY[Math.floor(Math.random() * 6)], PARTY[Math.floor(Math.random() * 6)], "#ffffff"];
    const n = Math.ceil(90 * this.scale);
    for (let k = 0; k < n; k += 1) {
      const u = 1 - (2 * (k + 0.5)) / n, a = k * 2.39996, r = Math.sqrt(1 - u * u);
      this.emit(x, y, z, col[k % 3], Math.cos(a) * r * speed, u * speed, Math.sin(a) * r * speed, 1.8, 4);
    }
  }

  update(dt: number) {
    const drag = Math.exp(-dt * 1.5);
    for (let i = 0; i < this.n; i += 1) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -9999; continue; }
      this.vel[j] *= drag; this.vel[j + 2] *= drag; this.vel[j + 1] = this.vel[j + 1] * drag - this.grav[i] * dt;
      const f = Math.min(1, (this.life[i] / this.max[i]) * 1.6);
      for (let a = 0; a < 3; a += 1) { this.pos[j + a] += this.vel[j + a] * dt; this.col[j + a] = this.base[j + a] * f; }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

export function makeBeacon(color: string) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 60, 16, 1, true).translate(0, 30, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) } },
    vertexShader: "varying float vY; void main(){ vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "uniform vec3 c; varying float vY; void main(){ gl_FragColor=vec4(c, 0.32*(1.-vY/60.)); }",
  }));
  const gem = new THREE.Mesh(starGeo(0.55, 0.25), new THREE.MeshBasicMaterial({ color }));
  gem.position.y = 3.6;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }));
  ring.position.y = 0.14;
  g.add(beam, gem, ring);
  return g;
}

export function makeGate() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.TorusGeometry(5, 0.45, 8, 40), new THREE.MeshBasicMaterial({ color: "#3cf0c8" }));
  const inner = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: "#3cf0c8", transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
  m.position.y = inner.position.y = 4;
  g.add(m, inner);
  return g;
}

/** Soft round shadows under characters and rides, in one draw call, for when real shadows are off. */
export class BlobShadows {
  readonly mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private n = 0;
  constructor(max = 64) {
    const map = canvasTex(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
      g.addColorStop(0, "rgba(30,15,60,0.5)"); g.addColorStop(0.6, "rgba(30,15,60,0.32)"); g.addColorStop(1, "rgba(30,15,60,0)");
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), max);
    this.mesh.frustumCulled = false;
  }
  add(x: number, z: number, w = 1.5, d = w, yaw = 0) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.m.makeRotationY(yaw).scale(new THREE.Vector3(w, 1, d)).setPosition(x, 0.1, z);
    this.mesh.setMatrixAt(this.n++, this.m);
  }
  flush() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.n = 0; }
}
