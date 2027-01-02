import * as THREE from "three";
import { sound } from "./audio";
import { HAIRS, itemById, PAINTS, SKINS, TOPS } from "./core/catalog";
import { SHORT_CREDIT } from "./core/credits";
import { angleDiff, AREAS, cameraClearance, dist, findPath, hoodAt, HOPS, isFree, LANDMARKS, LOC, RAMPS, SPAWN_YAW, steerToward, streetAt, trip, moveVector, moveWithCollision, nearestFree, RACES, REGION_NAMES, regionAt, SPARKS, spotById, STATIONS, STOPS, segDist, TREES, yawTo } from "./core/map";
import { CHART_START, CONCERT_BPM, concertPass, LANTERNS, makeChart, type Note } from "./core/puzzles";
import { makeRng } from "./core/rng";
import * as R from "./core/rules";
import { canPersist, clearSlot, DEFAULT_LOOK, importLegacy, loadSlot, newGame, SLOTS, writeSlot } from "./core/save";
import { loadSettings, saveSettings } from "./core/settings";
import { BRIEFS, INTRO, NPCS, OUTROS, type Line } from "./core/story";
import { EMOTES, MISSIONS, type ClueId, type Difficulty, type Emote, type Filter, type Look, type Region, type SaveData, type SpotId, type StationId, type Vec2, type Worn } from "./core/types";
import { Input, type Action } from "./input";
import { animate, crowdGeo, disposeRig, makeRig, type Pose, type Rig } from "./render/character";
import { Concert } from "./render/concert";
import { BlobShadows, makeBeacon, makeGate, Particles, PARTY } from "./render/fx";
import { label, solidMat } from "./render/kit";
import { makeCar, makeDrone, makeScooter } from "./render/vehicles";
import { createWorld, type World } from "./render/world";
import { $, btn, h, icon } from "./ui/dom";
import { drawMinimap, drawRegion, type MapView } from "./ui/mapdraw";
import * as M from "./ui/menus";
import { UI, type Panel } from "./ui/ui";
import { lanternGame } from "./ui/widgets";

const NONE: Worn = { top: null, bottom: null, shoes: null, extra: null };
const FILTER_CSS: Record<Filter, string> = { clear: "", golden: "sepia(0.45) saturate(1.6) hue-rotate(-12deg) brightness(1.05)", mint: "hue-rotate(35deg) saturate(1.3) brightness(1.08)", mono: "grayscale(1) contrast(1.15)" };
const DIFFS: [Difficulty, string, string][] = [["relaxed", "🌤️ Relaxed", "Gentler puzzles, more guidance"], ["classic", "⭐ Classic", "A proper challenge"], ["expert", "🔥 Expert", "Tough puzzles for big brains"]];
const isTouchDevice = () => matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints > 1 && /Mac|iPhone|iPad|Android/.test(navigator.userAgent + navigator.platform));

type Npc = { id: string; rig: Rig; tag: THREE.Sprite; home: number };

export class Game implements M.Host {
  ui: UI;
  s: SaveData = newGame();
  settings = loadSettings(matchMedia("(prefers-reduced-motion: reduce)").matches);
  thumbs = new Map<number, string>();

  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1400);
  private world: World;
  private fx = new Particles(1500, 0.6);
  private blobs = new BlobShadows();
  private bigFx = new Particles(2000, 3);
  private input: Input;
  private concert: Concert | null = null;
  private mode: "title" | "play" | "concert" = "title";
  private slot = 0;
  private rig!: Rig;
  private rigKey = "";
  private car!: THREE.Group;
  private scooter!: THREE.Group;
  private rideKey = "";
  private drone = makeDrone();
  private npcs: Npc[] = [];
  private walkers: { m: THREE.Mesh; a: Vec2; b: Vec2; t: number; v: number; on: boolean; region: Region }[] = [];
  private beacons: THREE.Group[] = [];
  private gigBeacon = makeBeacon("#2ee6a8");
  private gate = makeGate();
  private arrow: THREE.Mesh;

  private pos = new THREE.Vector3();
  private vy = 0;
  private face = 0;
  private yaw = 0;
  private pitch = 0.22;
  private zoom = 7;
  private camDist = 7;
  private speed = 0;
  private lookIdle = 9;
  private emote: Emote | null = null;
  private emoteT = 0;
  private view: "follow" | "mirror" | "photo" = "follow";
  private photoSpot: SpotId | null = null;
  private time = 0;
  private tod = 0.1;
  private region: Region = "downtown";
  private saveT = 0;
  private hudT = 0;
  private fwT = 0;
  private party = 0;
  private obj: R.Objective = R.objective(this.s);
  private near: ReturnType<typeof R.pickTargets> = { main: null, ride: null };
  private touchSeen = isTouchDevice();
  private quality = 1;
  private ratio = 1;
  private perf = { t: 0, n: 0, slow: 0, jitter: 0 };
  private rhythm: { update: (dt: number) => void } | null = null;
  private hud!: Record<"root" | "money" | "fans" | "sparks" | "title" | "text" | "gig" | "gigText" | "timer" | "use" | "useL" | "ride" | "rideL" | "jump" | "dist" | "where", HTMLElement> & { map: HTMLCanvasElement };

  constructor(private canvas: HTMLCanvasElement, root: HTMLElement) {
    const touch = this.touchSeen;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch || devicePixelRatio < 2, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.world = createWorld();
    this.input = new Input(canvas);
    this.buildHud(root);
    this.ui = new UI(root);
    this.ui.onChange = (open) => {
      this.input.setEnabled(!open && this.mode === "play");
      document.body.classList.toggle("modal", open);
      this.ui.dock(!open && this.mode === "play" ? $(".tl") : null);
    };
    this.input.onAction = (a) => this.action(a);
    this.input.onTouch = () => { if (!this.touchSeen) { this.touchSeen = true; this.applySettings(); } };

    const sc = this.world.scene;
    sc.add(this.blobs.mesh, this.fx.points, this.bigFx.points, this.gigBeacon, this.gate, this.drone);
    const shape = new THREE.Shape([new THREE.Vector2(0, 0.7), new THREE.Vector2(0.55, -0.3), new THREE.Vector2(0, -0.05), new THREE.Vector2(-0.55, -0.3)]);
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff3d8b", side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }));
    this.arrow.renderOrder = 5;
    sc.add(this.arrow);
    this.spawnPeople();
    this.setRig(this.s.look, NONE);
    this.syncRides();

    window.addEventListener("resize", () => this.resize());
    // iOS reports the new size late after rotating.
    window.addEventListener("orientationchange", () => setTimeout(() => this.resize(), 300));
    window.visualViewport?.addEventListener("resize", () => this.resize());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.save(); });
    window.addEventListener("pagehide", () => this.save());
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.save(); });
    canvas.addEventListener("webglcontextrestored", () => location.reload());
    this.applySettings();
    const imported = importLegacy();
    this.showTitle();
    if (imported !== null) this.ui.toast("Welcome back! Your saved adventure moved into the new city.", "good");
    let last = performance.now();
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const raw = Math.max(0, (now - last) / 1000);
      last = now;
      this.frame(Math.min(raw, 0.1), raw);
    };
    requestAnimationFrame(loop);
  }

  /* ---------- setup ---------- */
  private spawnPeople() {
    const at: Record<string, Vec2> = { ...LOC, cafe: STOPS.ridge, harbour: STOPS.whitby };
    const off: Record<string, Vec2> = { dee: { x: 1.5, z: 3.5 }, wren: { x: 4, z: -2 }, producer: { x: 0, z: -1.5 }, noor: { x: 1, z: 2.5 }, rosa: { x: 2.5, z: 1 } };
    for (const [id, n] of Object.entries(NPCS)) {
      const rig = makeRig(n.look, { ...NONE, ...n.worn });
      const p = at[n.at], o = off[id] ?? { x: 0, z: 0 };
      rig.root.position.set(p.x + o.x, 0, p.z + o.z);
      rig.root.rotation.y = n.face;
      const tag = label(n.name);
      tag.position.y = 2.75;
      rig.root.add(tag);
      this.world.scene.add(rig.root);
      this.npcs.push({ id, rig, tag, home: n.face });
    }
    const r = makeRng(77);
    const geos = Array.from({ length: 8 }, (_, i) => crowdGeo(TOPS[i % 7], SKINS[(i * 3) % 7], HAIRS[i % 8]));
    for (const A of AREAS) {
      const n = A.id === "downtown" ? 36 : 12;
      for (let i = 0; i < n; i++) {
        const [a, b] = A.walks[i % A.walks.length];
        const m = new THREE.Mesh(geos[i % 8], solidMat);
        const j = r() * 2 - 1;
        this.walkers.push({ m, a: { x: a.x + j, z: a.z + j }, b: { x: b.x + j, z: b.z + j }, t: r(), v: (1.4 + r()) / Math.hypot(b.x - a.x, b.z - a.z), on: true, region: A.id });
        this.world.scene.add(m);
      }
    }
  }

  private setRig(look: Look, worn: Worn) {
    const key = JSON.stringify([look, worn]);
    if (key === this.rigKey) return;
    this.rigKey = key;
    if (this.rig) disposeRig(this.rig);
    this.rig = makeRig(look, worn);
    this.world.scene.add(this.rig.root);
  }
  private syncRides() {
    const key = `${this.s.paint}${this.s.upgrades.includes("turbo")}`;
    if (key !== this.rideKey) {
      this.rideKey = key;
      for (const o of [this.car, this.scooter]) if (o) { o.removeFromParent(); o.traverse((c) => c instanceof THREE.Mesh && c.geometry.dispose()); }
      const col = PAINTS.find((p) => p.id === this.s.paint)!.color;
      this.car = makeCar(col);
      this.scooter = makeScooter(this.s.paint === "mint" ? "#ff5c9d" : col, this.s.upgrades.includes("turbo"));
      this.world.scene.add(this.car, this.scooter);
    }
    this.car.position.set(this.s.car.x, 0, this.s.car.z);
    this.scooter.position.set(this.s.scooter.x, 0, this.s.scooter.z);
  }

  applySettings() {
    const st = this.settings;
    saveSettings(st);
    sound.setVolume(st.music, st.sfx);
    const b = document.body.classList;
    b.toggle("touch", st.touch === "on" || (st.touch === "auto" && this.touchSeen));
    b.toggle("calm", st.calm);
    b.toggle("contrast", st.contrast);
    b.toggle("lefty", st.leftHanded);
    document.documentElement.style.setProperty("--scale", String(st.textSize));
    this.input.mouseLock = st.mouseLock;
    this.fx.scale = this.bigFx.scale = st.calm ? 0.35 : 1;
    this.setQuality(st.quality === "auto" ? (this.touchSeen ? 1 : 2) : { low: 0, medium: 1, high: 2 }[st.quality]);
  }
  private setQuality(q: number) {
    this.quality = q;
    const cap = [1, 1.5, 2][q];
    // Cap both sharpness and total pixels, so big iPads stay as light as phones.
    const budget = Math.sqrt([0.8e6, 1.3e6, 3.7e6][q] / Math.max(1, innerWidth * innerHeight));
    this.ratio = Math.min(devicePixelRatio, cap, Math.max(0.75, budget));
    const shadows = q > 0 && !(q === 1 && this.touchSeen && this.settings.quality === "auto");
    this.world.sun.castShadow = shadows;
    this.blobs.mesh.visible = !shadows;
    const size = q === 2 ? 2048 : 1024;
    if (this.world.sun.shadow.mapSize.x !== size) { this.world.sun.shadow.mapSize.set(size, size); this.world.sun.shadow.map?.dispose(); this.world.sun.shadow.map = null; }
    this.world.setDetail(q);
    this.walkers.forEach((w, i) => { w.on = i % 4 < [1, 3, 4][q]; });
    this.resize();
  }
  private baseFov() { return innerWidth < innerHeight ? 72 : 58; }
  private setFov(f: number) { if (this.camera.fov !== f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); } }
  private resize() {
    const w = window.innerWidth || 1, hh = window.innerHeight || 1;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, hh, false);
    this.camera.aspect = w / hh;
    this.camera.fov = this.baseFov();
    this.camera.updateProjectionMatrix();
    this.concert?.resize(w / hh);
  }
  private adapt(raw: number) {
    if (this.settings.quality !== "auto" || raw > 0.5) return;
    const p = this.perf;
    p.t += raw; p.n += 1;
    if (raw > 0.045) p.jitter += 1;
    if (p.t < 3) return;
    const fps = p.n / p.t;
    p.t = p.n = 0;
    // iOS Low Power Mode holds every page at 30 fps, so only treat that as slow when it is uneven.
    const capped = fps > 27 && fps < 32 && p.jitter < p.n * 0.1;
    p.jitter = 0;
    if (fps < 40 && !capped) {
      if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.resize(); }
      else if (fps < 28 && ++p.slow > 1 && this.quality > 0) { p.slow = 0; this.setQuality(this.quality - 1); }
    } else p.slow = 0;
  }

  /* ---------- title ---------- */
  private showTitle() {
    this.mode = "title";
    this.view = "follow";
    this.input.setEnabled(false);
    this.ui.dock(null);
    this.hud.root.hidden = true;
    document.body.classList.remove("playing");
    sound.play("title");
    this.tod = 0.62;
    this.world.setTime(this.tod);
    this.setBeacons([]);
    this.gigBeacon.visible = this.gate.visible = this.arrow.visible = this.drone.visible = false;
    this.rig.root.visible = false;
    const saves = Array.from({ length: SLOTS }, (_, i) => loadSlot(i));
    const latest = saves.reduce((b, s, i) => (s && (b < 0 || s.savedAt > saves[b]!.savedAt) ? i : b), -1);
    const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    $("#title")?.remove();
    const el = h("div", { id: "title" },
      h("div", "logo", h("span", "kicker", "✦ A city adventure ✦"), h("h1", null, h("span", null, "Toronto"), h("span", null, "Dreams"))),
      h("div", "titlemenu",
        latest >= 0 ? btn(["▶ Continue", h("small", null, `Player ${latest + 1} · ${R.MISSION_INFO[saves[latest]!.stage].title}`)], () => this.start(latest, saves[latest]!), "primary huge", { id: "continue" }) : btn("▶ Play", () => this.creator(0), "primary huge", { id: "play" }),
        h("div", "titlerow",
          latest >= 0 ? btn("👥 Players", () => this.slots()) : null,
          btn(icon("gear"), () => M.settingsMenu(this), "ghost", { "aria-label": "Settings" }),
          btn(icon("help"), () => M.helpMenu(this.ui), "ghost", { "aria-label": "How to play" }),
          btn([icon("share"), "Share"], () => void M.share(this.ui), "ghost", { id: "share" })),
        ios && !standalone ? btn("📲 Add to Home Screen for fullscreen", () => {
          const p = this.ui.panel("Add to Home Screen", { icon: "📲" });
          p.body.append(h("ol", "clues", h("li", null, "Tap the Share button in Safari's toolbar."), h("li", null, "Choose “Add to Home Screen”."), h("li", null, "Open Toronto Dreams from its new icon.")), h("p", "muted", "The Home Screen app keeps its own saves, separate from Safari."));
          p.foot.append(btn("Got it", p.close, "primary"));
        }, "linkish") : null,
        h("p", "fine", canPersist() ? "No ads, no chat. Progress stays on this device." : "Saving is blocked in this browser, so progress will be lost when you close the page."),
        btn(`Map ${SHORT_CREDIT} (ODbL) · Credits`, () => M.creditsMenu(this.ui), "mapcredit", { id: "credits" })));
    this.ui.root.prepend(el);
  }

  private slots() {
    const p = this.ui.panel("Choose a player", { icon: "👥" });
    p.body.append(h("div", "list", Array.from({ length: SLOTS }, (_, i) => {
      const s = loadSlot(i);
      return h("div", "rowitem", h("span", "big", s ? R.MISSION_INFO[s.stage].icon : "➕"),
        h("div", "grow", h("b", null, `Player ${i + 1}`), h("small", null, s ? `${R.MISSION_INFO[s.stage].title} · ${s.followers} fans · ${s.difficulty}` : "Empty slot")),
        s ? btn("🗑", () => this.ui.confirm("Erase this save?", `Player ${i + 1}'s progress will be gone forever.`, "Erase", () => { clearSlot(i); this.showTitle(); this.slots(); }, () => this.slots()), "ghost", { "aria-label": `Erase player ${i + 1}` }) : null,
        btn(s ? "Play" : "New", () => { this.ui.closeAll(); if (s) this.start(i, s); else this.creator(i); }, "primary"));
    })));
  }

  private creator(slot: number) {
    let look = { ...DEFAULT_LOOK };
    let diff: Difficulty = "classic";
    $("#title").hidden = true;
    this.pos.set(LOC.spawn.x, 0, LOC.spawn.z);
    this.face = SPAWN_YAW + Math.PI;
    this.rig.root.visible = true;
    const p = this.ui.panel("Create your star", { icon: "✨", cls: "side", wide: true, onClose: () => { this.view = "follow"; this.showTitle(); } });
    const step1 = () => {
      p.body.replaceChildren(M.lookEditor(look, (l) => { look = l; this.preview(NONE, l); }));
      p.foot.replaceChildren(btn("Next", step2, "primary", { "data-focus": true }));
    };
    const step2 = () => {
      this.ui.guard();
      const draw = () => p.body.replaceChildren(h("h3", null, "How tricky should puzzles be?"), h("div", "stack", DIFFS.map(([d, n, t]) => btn([h("b", null, n), h("small", null, t)], () => { diff = d; draw(); }, `diff ${d === diff ? "on" : ""}`, { "aria-pressed": String(d === diff), "data-diff": d }))));
      draw();
      p.foot.replaceChildren(btn("Back", step1, "ghost"), btn("Start!", () => { this.ui.closeAll(); this.view = "follow"; this.start(slot, newGame(look, diff), true); }, "primary", { id: "start" }));
    };
    this.preview(NONE, look);
    step1();
  }

  /*---------- lifecycle ---------- */
  private start(slot: number, s: SaveData, fresh = false) {
    $("#title")?.remove();
    sound.unlock();
    this.slot = slot;
    this.s = s;
    this.thumbs.clear();
    this.mode = "play";
    this.view = "follow";
    this.pos.set(s.x, 0, s.z);
    this.yaw = this.face = s.yaw;
    this.vy = this.speed = this.party = 0;
    this.emote = null;
    this.region = regionAt(s.x, s.z);
    this.route = null;
    this.tod = this.targetTod();
    this.world.setTime(this.tod);
    this.hud.root.hidden = false;
    document.body.classList.add("playing");
    this.input.setEnabled(true);
    this.ui.dock($(".tl"));
    if (s.ride === "car") this.car.rotation.y = this.face;
    this.refresh();
    this.music();
    this.save();
    if (fresh) this.say(INTRO, () => this.ui.toast(document.body.classList.contains("touch") ? `Use your ${this.settings.leftHanded ? "right" : "left"} thumb to walk over to Lila.` : "Walk with W A S D. Drag or use ← → to look."));
    else this.ui.banner(REGION_NAMES[this.region], R.MISSION_INFO[s.stage].title, "place");
  }
  private music() { sound.play(this.region === "downtown" ? "city" : "chill"); }
  private targetTod() { return this.s.stage === "done" ? 0.8 : [0.05, 0.15, 0.3, 0.4, 0.5, 0.68, 0.74, 0.9][MISSIONS.indexOf(this.s.stage)]; }
  save() {
    if (this.mode === "title") return;
    Object.assign(this.s, { x: this.pos.x, z: this.pos.z, yaw: this.yaw });
    writeSlot(this.slot, this.s);
  }
  quit() { this.save(); this.showTitle(); }
  private say(lines: Line[], done?: () => void) { M.dialogue(this.ui, lines, done, this.settings.calm); }

  /* ---------- host ---------- */
  refresh() {
    const s = this.s;
    if (this.view !== "mirror") this.setRig(s.look, s.worn);
    this.syncRides();
    this.obj = R.objective(s);
    for (const b of R.awardBadges(s)) { this.ui.toast(`${b.icon} Badge unlocked: ${b.name}`, "good"); }
    for (const [id, m] of this.world.sparks) m.visible = !s.sparks.includes(id);
    for (const [id, m] of this.world.posters) m.visible = s.stage === "backstage" && !s.clues.includes(id);
    this.setBeacons(this.obj.targets);
    this.drone.visible = s.upgrades.includes("buddy");
    const H = this.hud;
    H.money.textContent = `$${s.money}`;
    H.fans.textContent = s.followers.toLocaleString("en-CA");
    H.sparks.textContent = `${s.sparks.length}/${SPARKS.length}`;
    H.title.textContent = `${R.MISSION_INFO[s.stage].icon} ${this.obj.title}`;
    H.text.textContent = this.obj.text;
    const g = R.gigText(s);
    H.gig.hidden = !g;
    H.gigText.textContent = g ?? "";
    this.hudT = 0;
    if (this.mode === "play") this.save();
  }
  private setBeacons(t: Vec2[]) {
    while (this.beacons.length < t.length) { const b = makeBeacon("#ff3d8b"); this.beacons.push(b); this.world.scene.add(b); }
    this.beacons.forEach((b, i) => { b.visible = i < t.length; if (t[i]) b.position.set(t[i].x, 0, t[i].z); });
  }

  apply(o: R.Outcome, p?: Panel): boolean {
    if (!o.ok) { sound.bad(); if (p) p.msg(o.reason); else this.ui.toast(o.reason, "bad"); return false; }
    const r = o.reward;
    if (o.text && !r) { sound.ok(); if (p) p.msg(o.text, false); else this.ui.toast(o.text, "good"); }
    if (r) {
      const bits = [r.money ? `+$${r.money}` : "", r.fans ? `+${r.fans} fans` : "", r.bonus ? "Flawless bonus!" : "", r.item ? `New: ${itemById(r.item)!.name}` : ""].filter(Boolean).join("  ·  ");
      if (r.mission) {
        sound.fanfare();
        this.ui.banner(r.text, bits, "win");
        this.fx.burst(this.pos.x, this.pos.y + 2, this.pos.z, 120, 9);
        this.doEmote("cheer", 2.5);
        const m = r.mission;
        if (m !== "finale") {
          this.input.setEnabled(false);
          this.hold = true;
          setTimeout(() => { this.hold = false; if (this.mode === "play") this.say(OUTROS[m]); }, this.settings.calm ? 300 : 1300);
        }
      } else { sound.coin(); this.ui.toast(`🎉 ${r.text} ${bits}`, "good"); this.fx.burst(this.pos.x, 2, this.pos.z, 50, 6); }
    }
    this.refresh();
    return true;
  }

  preview(w: Worn | null, look?: Look) {
    if (w) { if (this.view !== "mirror") this.mirrorSet = false; this.view = "mirror"; this.setRig(look ?? this.s.look, w); if (this.s.ride !== "none" && this.mode === "play") this.dismount(); }
    else { this.view = "follow"; this.setRig(this.s.look, this.s.worn); }
  }
  mapView(): MapView {
    return { pos: this.pos, yaw: this.face, targets: this.obj.targets, gig: R.gigTarget(this.s), sparks: this.s.upgrades.includes("finder") ? this.s.sparks : null, clues: false, rides: [this.s.scooter, this.s.car], route: this.route?.pts };
  }

  private hold = false;
  private fade(mid: () => void, text: string | HTMLElement = "", ms = text ? 1100 : 350) {
    this.hold = true;
    const f = h("div", "fade", typeof text !== "string" ? text : text ? h("div", "fadetext", text) : null);
    this.ui.root.append(f);
    this.input.setEnabled(false);
    setTimeout(() => { this.hold = false; mid(); f.classList.add("out"); if (!this.ui.open && this.mode === "play") this.input.setEnabled(true); setTimeout(() => f.remove(), 500); }, ms);
  }
  private place(p: Vec2, yaw: number) {
    this.pos.set(p.x, 0, p.z); this.yaw = this.face = yaw; this.vy = this.speed = 0;
    this.region = regionAt(p.x, p.z); this.music();
    this.route = null;
  }
  travel(id: StationId, mode: R.TravelMode = "rail") {
    const from = this.region, road = mode === "road";
    if (road) sound.horn(); else sound.train();
    const c = h("canvas", { width: 720, height: 480, "aria-hidden": "true" });
    const ms = this.settings.calm ? 1200 : 2000, t0 = performance.now();
    const draw = () => {
      const k = this.settings.calm ? 1 : Math.min(1, (performance.now() - t0) / (ms - 300));
      drawRegion(c, { here: from, trip: { to: id, mode, t: k * k * (3 - 2 * k) } });
      if (k < 1) requestAnimationFrame(draw);
    };
    draw();
    const via = trip(from, id)[mode];
    this.fade(() => {
      const st = R.travel(this.s, id, mode);
      this.place(st, st.yaw);
      this.car.rotation.y = road ? st.yaw : this.car.rotation.y;
      this.refresh();
      this.ui.banner(REGION_NAMES[id], road ? `Arriving by ${st.place}` : `Lake Line · ${st.place}`, "place");
    }, h("div", "trip", c, h("div", "fadetext", `${road ? "🚗" : "🚆"} ${REGION_NAMES[id]} · ${via}`)), ms);
  }
  hop(i: number) {
    sound.train();
    this.fade(() => { const st = R.hop(this.s, i); this.place(st, st.yaw); this.refresh(); this.ui.banner(st.name, "Subway · now arriving", "place"); }, `🚇 Subway to ${HOPS[i].name}`);
  }
  unstick() {
    const st = STATIONS.find((s) => s.id === regionAt(this.pos.x, this.pos.z))!;
    if (this.s.ride !== "none") this.dismount();
    this.fade(() => { this.place(st, st.yaw); this.refresh(); });
  }
  summon(k: "scooter" | "car") {
    if (this.s.ride !== "none") this.dismount();
    const side = moveVector(this.yaw, 2.5, 1);
    this.s[k] = nearestFree({ x: this.pos.x + side.x, z: this.pos.z + side.z }, 1.2);
    sound.horn();
    this.fx.burst(this.s[k].x, 1, this.s[k].z, 40, 5);
    this.refresh();
  }
  startRace(id: string) {
    const o = R.startRace(this.s, id);
    if (!this.apply(o)) return;
    const k = id === "loop" ? "scooter" : "car";
    if (this.s.ride === "none" || (k === "car" && this.s.ride !== "car")) { this.s.ride = k; this.speed = 0; }
    const g = RACES.find((r) => r.id === id)!.gates[0];
    this.yaw = this.face = yawTo(this.pos, g);
    this.refresh();
  }

  /* ---------- actions ---------- */
  private action(a: Action) {
    if (this.mode !== "play" || this.ui.open || this.hold) return;
    sound.unlock();
    this.near = R.pickTargets(this.s, this.pos);
    switch (a) {
      case "use": if (this.near.main) this.interact(this.near.main); else if (this.near.ride) this.mount(this.near.ride.id as "car"); break;
      case "ride": if (this.s.ride !== "none") this.dismount(); else if (this.near.ride) this.mount(this.near.ride.id as "car"); break;
      case "jump": if (this.s.ride === "none" && this.pos.y <= 0.001) { this.vy = this.s.upgrades.includes("springs") ? 13 : 8; this.s.stats.jumps++; sound.jump(); } else if (this.s.ride === "car") sound.horn(); break;
      case "phone": M.phone(this); break;
      case "map": M.phone(this, "map"); break;
      case "pause": M.pauseMenu(this); break;
      case "hint": M.phone(this); break;
      case "emote": if (this.s.ride === "none") { this.emoteIdx = (this.emoteIdx + 1) % EMOTES.length; this.doEmote(EMOTES[this.emoteIdx], 3); this.face = this.yaw + Math.PI; } break;
    }
  }
  private emoteIdx = -1;
  private doEmote(e: Emote, t: number) { this.emote = e; this.emoteT = t; }
  private mount(k: "scooter" | "car") {
    this.s.ride = k; this.speed = 0; this.emote = null; this.pos.y = 0; this.vy = 0;
    if (k === "car") { this.pos.set(this.s.car.x, 0, this.s.car.z); this.face = this.car.rotation.y; sound.horn(); } else sound.ok();
    this.refresh();
  }
  private dismount() {
    const k = this.s.ride;
    if (k === "none") return;
    this.s[k] = { x: this.pos.x, z: this.pos.z };
    this.s.ride = "none"; this.speed = 0;
    if (k === "car") { const side = moveVector(this.face, -2, 0); const p = nearestFree({ x: this.pos.x + side.x, z: this.pos.z + side.z }); this.pos.set(p.x, 0, p.z); }
    this.refresh();
  }

  private chat(id: string): Line { const n = NPCS[id]; return [n.name, n.chat[Math.floor(Math.random() * n.chat.length)]]; }
  private briefThen(then?: () => void) {
    const lines = BRIEFS[this.s.stage]!;
    this.say(lines, () => { R.brief(this.s); this.refresh(); if (then) then(); else if (this.obj.steps.length && this.s.stage !== "outfit") M.phone(this); });
  }

  private interact(t: R.Target) {
    const s = this.s, ui = this.ui;
    const [kind, arg] = t.id.split(":");
    if (kind === "spot") return this.openCam(arg as SpotId);
    if (kind === "station") return M.travelMenu(this, arg as StationId);
    if (kind === "ramp") return M.travelMenu(this, arg as StationId, "road");
    if (kind === "hop") return void M.choice(ui, "Subway", "🚇", `Hop on the subway to ${HOPS[1].name}?`, [["🚇 Ride to Union Station", () => this.hop(1)], ["Stay here", () => {}, "ghost"]]);
    if (kind === "clue") { const o = R.readClue(s, arg as ClueId); sound.spark(); this.refresh(); if (o.ok) this.say([["Clue poster", o.text!]], s.clues.length === 3 ? () => ui.toast("All three clues found! Head to Lakeside Arena.", "good") : undefined); return; }
    const stop = R.stopFor(t.id);
    if (R.canDeliver(s, stop)) { const o = R.deliver(s, stop); if (o.ok) this.fx.burst(t.x, 2, t.z, 40, 6, [STOPS[stop].color, "#ffffff"]); this.apply(o); return; }
    const gigs = R.gigsOpen(s);
    const pz = R.puzzles(s);
    switch (t.id) {
      case "lila":
        if (s.stage === "outfit" && !s.briefed) return this.briefThen();
        if (s.stage === "rising") {
          if (s.followers >= s.goal) { this.apply(R.checkRising(s)); return; }
          if (!s.briefed) return this.briefThen();
          return this.say([["Lila", `Only ${s.goal - s.followers} followers to go! Check your journal for gigs.`]]);
        }
        if (s.stage === "done") return this.remixMenu();
        return this.say([this.chat("lila")]);
      case "cam":
        if (s.stage === "viral") return s.briefed ? M.phone(this) : this.briefThen();
        if (!gigs) return this.say([["Cam", "Love the energy! Get your concert outfit sorted, then come find me."]]);
        return void M.choice(ui, "Cam", "🎬", "Trends change fast around here. Want today's challenge?", [["📸 Take a trend gig", () => this.apply(R.startTrend(s))]]);
      case "courier":
        if (s.stage === "route") return s.briefed ? M.phone(this) : this.briefThen();
        if (!gigs) return this.say([this.chat("courier")]);
        return void M.choice(ui, "Courier Max", "📦", "Got a parcel that needed to be there five minutes ago. Interested?", [["⚡ Start express delivery", () => this.apply(R.startExpress(s))]]);
      case "mall":
        if (s.stage === "outfit") { if (!s.briefed) { R.brief(s); this.refresh(); } return M.outfitShop(this); }
        if (!gigs) return M.boutique(this);
        return void M.choice(ui, "Sparkle Galleria", "🛍️", "Welcome back! What are you in the mood for?", [["👗 Shop for clothes", () => M.boutique(this)], ["🏷️ Flash Sale challenge", () => M.startQuiz(this, "flash")]]);
      case "garage": return M.garage(this);
      case "producer":
        if (s.stage === "tv") return s.briefed ? this.tvStep() : this.briefThen(() => this.tvStep());
        if (!gigs) return this.say([this.chat("producer")]);
        return void M.choice(ui, "Producer Juno", "📺", this.chat("producer")[1], [["🧠 Play TV trivia", () => M.startQuiz(this, "quiz")]]);
      case "arena":
        if (s.stage === "backstage") {
          if (s.clues.length < 3) return this.say([["Stage manager Dee", `The code is ${pz.code.formula}. You've found ${s.clues.length} of 3 clue posters. Come back with all of them!`]]);
          return M.codePanel(this, pz.code, { hint: true, submit: (n) => R.enterCode(s, n) });
        }
        if (s.stage === "finale") return this.say([["Stage manager Dee", "There you are! You're on in thirty seconds. Tap each lane as the notes reach the line."], ["Stage manager Dee", `Hit ${Math.round(concertPass(s.difficulty) * 100)}% and the crowd is yours. Ready?`]], () => this.startConcert());
        if (s.stage === "done") return void M.choice(ui, "Lakeside Arena", "🎤", `The crowd wants an encore! Your best: ${s.stats.concertBest}%.`, [["🎸 Play an encore", () => this.startConcert()]]);
        return this.say([this.chat("dee")]);
      case "grove": {
        const lit = (i: number) => { const l = this.world.lanterns[i]; l.scale.set(1.5, 1.8, 1.5); this.fx.burst(l.position.x, l.position.y, l.position.z, 16, 4, [LANTERNS[i].color]); };
        if (s.stage === "pattern") {
          const go = () => lanternGame(ui, { rounds: pz.lanterns, slow: s.hinted.includes("pattern") || s.difficulty === "relaxed", onMiss: () => R.lanternMiss(s), onLit: lit, done: () => this.apply(R.finishLanterns(s)) });
          const menu = () => M.choice(ui, "Lantern Grove", "🏮", s.hinted.includes("pattern") ? "The lanterns will glow slowly for you." : "Ready for three rounds?", [["▶ Start", go], ...(s.hinted.includes("pattern") || s.difficulty === "relaxed" ? [] : [[`💡 Slower lanterns ($${R.hintCost(s)})`, () => { R.buyHint(s); this.refresh(); go(); }] as [string, () => void]])]);
          return s.briefed ? void menu() : this.briefThen(() => void menu());
        }
        if (R.isDone(s, "pattern")) return void M.choice(ui, "Endless Lanterns", "🏮", `How long a chain can you remember? Best: ${s.stats.lanternBest}.`, [["▶ Start", () => lanternGame(ui, { onLit: lit, slow: s.difficulty === "relaxed", done: (n) => this.apply(R.finishEndless(s, n)) })]]);
        return this.say([this.chat("wren")]);
      }
      case "racer": return gigs ? M.raceMenu(this) : this.say([this.chat("rio")]);
      case "cafe": return this.say([this.chat("noor")]);
      case "harbour": return this.say([this.chat("rosa")]);
    }
  }

  private tvStep() {
    const pz = R.puzzles(this.s);
    const o = { hint: true, submit: (g: (string | null)[]) => R.solveTv(this.s, g), after: (r: R.Outcome) => { this.apply(r); if (this.s.stage === "tv") this.tvStep(); } };
    if (this.s.tvStep === 0) M.schedulePanel(this, pz.schedule, o); else M.editPanel(this, pz.edit, o);
  }
  private remixMenu() {
    const pz = R.remixPuzzles(this.s);
    const ord = (k: "schedule" | "edit") => ({ submit: (g: (string | null)[]) => R.finishRemix(this.s, k, g), after: (r: R.Outcome) => { this.apply(r); } });
    M.choice(this.ui, "Puzzle Remix", "🧩", `Fresh, extra-tricky puzzles. Solve 3 to win the Legend Top (${Math.min(3, this.s.stats.remixes)}/3).`, [
      ["📺 Schedule remix", () => M.schedulePanel(this, pz.schedule, ord("schedule"))],
      ["🎞️ Episode remix", () => M.editPanel(this, pz.edit, ord("edit"))],
      ["🔐 Code remix", () => M.codePanel(this, pz.code, { submit: (n) => R.finishRemix(this.s, "code", n) })],
    ]);
  }

  /* ---------- photo mode ---------- */
  private openCam(id: SpotId) {
    const s = this.s;
    if (s.stage === "viral" && !s.briefed) return void this.apply(R.film(s, id, true));
    if (s.stage === "viral") {
      const pz = R.puzzles(s).viral;
      if (pz.order[s.filmed.length] !== id) return void this.apply(R.film(s, id, true));
    }
    this.dismount();
    const sp = spotById(id);
    this.photoSpot = id;
    this.pos.set(sp.x, 0, sp.z);
    this.face = yawTo(sp, { x: sp.lookX, z: sp.lookZ }) + Math.PI + 0.35;
    this.view = "photo";
    document.body.classList.add("photo");
    M.cameraMode(this, id);
  }
  camPose(e: Emote | null, f: Filter) { this.emote = e; this.emoteT = e ? 1e9 : 0; this.canvas.style.filter = FILTER_CSS[f]; }
  endCam() { this.setFov(this.baseFov()); this.view = "follow"; this.photoSpot = null; this.emote = null; this.canvas.style.filter = ""; document.body.classList.remove("photo"); }
  shoot(id: SpotId, e: Emote | null, f: Filter) {
    this.renderer.render(this.world.scene, this.camera);
    const c = document.createElement("canvas");
    c.width = 320; c.height = 240;
    const g = c.getContext("2d")!;
    const sw = this.canvas.width, sh = this.canvas.height, k = Math.max(320 / sw, 240 / sh);
    g.drawImage(this.canvas, (320 - sw * k) / 2, (240 - sh * k) / 2, sw * k, sh * k);
    const o = R.film(this.s, id, true, e, f);
    if (!o.ok) return void this.apply(o);
    this.thumbs.set(this.s.photos[0].id, c.toDataURL("image/jpeg", 0.7));
    sound.shutter();
    const fl = h("div", "flash"); this.ui.root.append(fl); setTimeout(() => fl.remove(), 500);
    this.ui.closeAll();
    this.endCam();
    this.apply(o);
  }

  /* ---------- concert ---------- */
  private startConcert() {
    this.dismount();
    this.fade(() => {
      this.concert ??= new Concert();
      const c = this.concert;
      c.setStar(this.s.look, this.s.worn);
      c.calm = this.settings.calm; c.celebrate = false; c.hype = 0.2;
      c.fx.scale = this.settings.calm ? 0.35 : 1;
      c.resize(innerWidth / innerHeight);
      this.mode = "concert";
      this.ui.dock(null);
      this.hud.root.hidden = true;
      this.input.setEnabled(false);
      this.runRhythm(c);
    }, "🎤 Live from Lakeside Arena…");
  }
  private leaveConcert(after?: () => void) {
    this.rhythm = null;
    this.ui.closeAll();
    this.fade(() => { this.mode = "play"; this.hud.root.hidden = false; this.ui.dock($(".tl")); this.music(); this.refresh(); after?.(); });
  }
  private runRhythm(c: Concert) {
    const easy = this.s.hinted.includes("finale") && this.s.stage === "finale";
    const notes: (Note & { el?: HTMLElement; done?: boolean })[] = makeChart(this.s.seed + this.s.stats.gigs, easy ? "relaxed" : this.s.difficulty).map((n) => ({ ...n }));
    const lead = easy ? 2.2 : 1.6, win = easy || this.s.difficulty === "relaxed" ? 0.26 : 0.2;
    const end = notes[notes.length - 1].t + 1.5;
    let t = -1, hits = 0, combo = 0;
    // Line the music's downbeat up with the first bar of notes.
    const bar = 240 / CONCERT_BPM;
    sound.play("none"); sound.play("concert", ((CHART_START - t) % bar) || bar);
    const keys = [["KeyD", "ArrowLeft"], ["KeyF", "ArrowDown"], ["KeyJ", "ArrowUp"], ["KeyK", "ArrowRight"]];
    const judge = h("div", "judge", "Get ready!");
    const score = h("div", "rscore");
    const lanes = LANTERNS.map((l, i) => {
      const lane = h("div", { class: "lane", style: `--c:${l.color}`, "data-lane": i }, h("div", "hitline", h("span", null, l.shape), h("kbd", null, "DFJK"[i])));
      lane.addEventListener("pointerdown", (e) => { e.preventDefault(); press(i); });
      return lane;
    });
    const drawScore = () => { score.textContent = `${hits}/${notes.length} · ${combo > 2 ? `🔥 ${combo} combo` : `Goal ${Math.round(concertPass(this.s.difficulty) * 100)}%`}`; };
    const say = (txt: string, cls: string) => { judge.textContent = txt; judge.className = `judge ${cls}`; judge.style.animation = "none"; void judge.offsetWidth; judge.style.animation = ""; };
    const press = (i: number) => {
      lanes[i].classList.add("tap"); setTimeout(() => lanes[i].classList.remove("tap"), 110);
      const n = notes.find((n) => !n.done && n.lane === i && Math.abs(n.t - t) < win);
      if (!n) return;
      n.done = true; n.el?.remove(); hits++; combo++;
      sound.note(i); c.hit(i);
      say(Math.abs(n.t - t) < win / 2 ? "Perfect!" : "Great!", "hit");
      drawScore();
    };
    const el = h("div", "rhythm", h("div", "rtop", score, btn("✕", () => this.leaveConcert(), "round", { "aria-label": "Leave concert" })), judge, h("div", "lanes", lanes));
    const p = this.ui.custom(el, { locked: true });
    p.onKey = (e) => { const i = keys.findIndex((k) => k.includes(e.code)); if (i >= 0) { e.preventDefault(); if (!e.repeat) press(i); } };
    drawScore();
    this.rhythmNotes = () => ({ t, notes });
    this.rhythm = { update: (dt) => {
      t += dt;
      const line = lanes[0].firstElementChild as HTMLElement, H = line.offsetTop + line.offsetHeight / 2;
      for (const n of notes) {
        if (n.done || n.t - t > lead) continue;
        if (!n.el) { n.el = h("div", "note", LANTERNS[n.lane].shape); lanes[n.lane].append(n.el); }
        n.el.style.transform = `translateY(${(1 - (n.t - t) / lead) * H}px)`;
        if (t - n.t > win) { n.done = true; n.el.remove(); combo = 0; say("Miss", "miss"); drawScore(); }
      }
      if (t > end) { this.rhythm = null; this.endConcert(hits / notes.length); }
    } };
  }
  rhythmNotes: (() => { t: number; notes: (Note & { done?: boolean })[] }) | null = null;

  private endConcert(acc: number) {
    const first = this.s.stage === "finale";
    const o = R.finishConcert(this.s, acc);
    this.ui.closeAll();
    if (!o.ok) {
      sound.bad();
      const p = this.ui.panel("So close!", { icon: "🎤", locked: true, cls: "choice" });
      p.body.append(h("p", null, o.reason));
      p.foot.append(btn("Leave", () => this.leaveConcert(), "ghost"));
      if (first && !this.s.hinted.includes("finale")) p.foot.append(btn("Easier mode", () => { this.s.hinted.push("finale"); this.runRhythm(this.concert!); }));
      p.foot.append(btn("Try again", () => this.runRhythm(this.concert!), "primary", { "data-focus": true }));
      return;
    }
    if (!first) return this.leaveConcert(() => this.apply(o));
    this.save();
    const c = this.concert!;
    c.celebrate = true; c.setStar(this.s.look, this.s.worn);
    sound.fanfare(); sound.cheer();
    const s = this.s;
    const stat = (v: string | number, l: string) => h("div", null, h("b", null, String(v)), h("small", null, l));
    R.awardBadges(s);
    const el = h("div", "credits",
      h("div", "credcard", h("span", "kicker", "★ The end? Just the beginning! ★"), h("h1", null, "You're a City Legend!"),
        h("p", null, "The Starlings took their final bow with you right beside them. Toronto won't forget tonight."),
        h("div", "credstats", stat(`${Math.round(acc * 100)}%`, "notes hit"), stat(s.followers.toLocaleString("en-CA"), "followers"), stat(`${s.badges.length}/${R.BADGES.length}`, "badges"), stat(s.stats.perfect, "flawless"), stat(`${Math.max(1, Math.round(s.playTime / 60))} min`, "played")),
        h("p", "unlock", "👑 Encore Crown unlocked · Remix puzzles, encores, and the Grand City Tour are open!"),
        h("p", "mapline", `Map data ${SHORT_CREDIT} (ODbL). Contains information licensed under the Open Government Licence – Toronto.`),
        h("div", "titlerow", btn([icon("share"), "Share"], () => void M.share(this.ui), "ghost"), btn("Keep exploring ▶", () => this.leaveConcert(() => { this.party = 40; this.say(OUTROS.finale); }), "primary", { "data-focus": true, id: "keep" }))));
    setTimeout(() => { if (this.mode === "concert") this.ui.custom(el, { locked: true }); }, 2500);
  }

  /* ---------- HUD ---------- */
  private buildHud(root: HTMLElement) {
    const stat = (ico: string, lab: string) => { const b = h("b"); return [h("div", { class: "stat", "aria-label": lab, title: lab }, h("span", { "aria-hidden": "true" }, ico), b), b] as const; };
    const [m, money] = stat("💰", "Money"), [f, fans] = stat("💖", "Followers"), [sp, sparks] = stat("✨", "Sparks");
    const title = h("b"), text = h("span", "otext"), distEl = h("small", "odist");
    const gigText = h("span"), timer = h("b", "timer");
    const gig = h("button", { type: "button", class: "gigcard", on: () => this.action("phone") }, timer, gigText);
    const map = h("canvas", { width: 240, height: 240 });
    const act = (a: Action, cls: string, lab: string, ...kids: (Node | string)[]) => {
      const b = h("button", { type: "button", class: cls, "aria-label": lab || undefined }, ...kids);
      // Fire on press so it works while the other thumb holds the joystick.
      let touched = -1e9;
      b.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") { e.preventDefault(); touched = performance.now(); this.action(a); } });
      b.addEventListener("click", () => { b.blur(); if (performance.now() - touched > 700) this.action(a); });
      return b;
    };
    const useL = h("span"), rideL = h("span"), where = h("div", "where");
    const use = act("use", "act use", "", h("kbd", null, "E"), useL);
    const ride = act("ride", "act ride", "", h("kbd", null, "F"), rideL);
    const jump = act("jump", "act jump", "Jump", icon("jump"));
    const knob = h("div", "knob"), base = h("div", "stickbase", knob), zone = h("div", "stickzone", base);
    const hud = h("div", { id: "hud", hidden: true },
      zone,
      h("div", "tl", h("div", "stats", m, f, sp), h("button", { type: "button", class: "objcard", on: () => this.action("phone") }, h("div", "ohead", title, distEl), text), gig),
      h("div", "tr", h("button", { type: "button", class: "minimap", "aria-label": "Open map", on: () => this.action("map") }, map), where,
        h("div", "hudbtns", btn(icon("phone"), () => this.action("phone"), "round", { "aria-label": "Open phone" }), btn(icon("smile"), () => this.action("emote"), "round", { "aria-label": "Emote" }), btn(icon("pause"), () => this.action("pause"), "round", { "aria-label": "Pause" }))),
      h("div", "actions", ride, use, jump),
      h("div", "keyhelp", "WASD move · Shift run · ←→ look · Space jump · E use · F ride · J phone · M map"));
    root.append(hud);
    this.input.bindStick(zone, base, knob);
    this.hud = { root: hud, money, fans, sparks, title, text, gig, gigText, timer, use, useL, ride, rideL, jump, dist: distEl, where, map };
  }

  private updateHud() {
    const H = this.hud, s = this.s;
    this.near = R.pickTargets(s, this.pos);
    const { main, ride } = this.near;
    const setT = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; };
    H.use.hidden = !main;
    if (main) { setT(H.useL, main.label); H.use.classList.toggle("film", main.kind === "film"); }
    const rl = s.ride !== "none" ? (s.ride === "car" ? "Get out" : "Hop off") : ride?.label;
    H.ride.hidden = !rl;
    if (rl) setT(H.rideL, `${(s.ride === "car" || ride?.id === "car") ? "🚗" : "🛴"} ${rl}`);
    H.jump.setAttribute("aria-label", s.ride === "car" ? "Honk" : "Jump");
    H.jump.hidden = s.ride === "scooter";
    if (H.jump.dataset.ride !== s.ride) { H.jump.dataset.ride = s.ride; H.jump.replaceChildren(s.ride === "car" ? "📯" : icon("jump")); }
    const g = s.gig;
    setT(H.timer, g && g.kind !== "trend" ? `⏱ ${Math.ceil(g.left)}s` : "🎯");
    if (g?.kind === "race") setT(H.gigText, R.gigText(s)!);
    const tgt = this.guideTarget();
    setT(H.dist, tgt && !g ? (regionAt(tgt.final.x, tgt.final.z) === this.region ? `${Math.round(dist(this.pos, tgt.final))} m` : "🚆") : "");
    this.route = tgt ? { to: tgt.at, pts: findPath(this.pos, tgt.at) } : null;
    setT(H.where, streetAt(this.pos) || hoodAt(this.pos));
    drawMinimap(H.map, this.mapView(), s.ride === "car" ? 220 : 150);
  }

  /** Next place to head for, routing long trips through the train, highway, or subway. */
  private guideTarget(): { at: Vec2; final: Vec2 } | null {
    const g = R.gigTarget(this.s);
    const list = g ? [g] : this.obj.targets;
    if (!list.length) return null;
    const here = regionAt(this.pos.x, this.pos.z), car = this.s.ride === "car";
    const local = list.filter((t) => regionAt(t.x, t.z) === here);
    const final = (local.length ? local : list).reduce((a, b) => (dist(this.pos, a) < dist(this.pos, b) ? a : b));
    if (!local.length) {
      const st = STATIONS.find((x) => x.id === here)!, ramp = RAMPS.find((x) => x.id === here)!;
      return { at: car || dist(this.pos, ramp) < dist(this.pos, st) - 40 ? ramp : st, final };
    }
    if (here === "downtown" && !car && this.s.gig?.kind !== "race") {
      const walk = dist(this.pos, final);
      for (const [a, b] of [[HOPS[0], HOPS[1]], [HOPS[1], HOPS[0]]]) if (walk > 200 && dist(this.pos, a) + dist(b, final) < walk - 100) return { at: a, final };
    }
    return { at: final, final };
  }
  private route: { to: Vec2; pts: Vec2[] } | null = null;

  /* ---------- frame ---------- */
  private skip = 0;
  private frame(dt: number, raw: number) {
    this.time += dt;
    this.adapt(raw);
    if (this.mode === "concert" && this.concert) {
      this.rhythm?.update(Math.min(raw, 0.25));
      this.concert.update(this.time, dt);
      this.renderer.render(this.concert.scene, this.concert.camera);
      return;
    }
    if (this.mode === "play") this.updatePlay(dt);
    else if (this.view === "mirror") { this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.face + Math.sin(this.time) * 0.5; animate(this.rig, "idle", this.time, dt); this.mirrorCam(); }
    else {
      const a = Math.sin(this.time * 0.05) * 0.3 + 0.35;
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      this.camera.position.set(-60 + Math.sin(a) * 250, 42, 90 + Math.cos(a) * 250);
      // Keep the Sky Needle clear of the logo.
      this.camera.lookAt(this.camera.aspect < 1 ? -100 : -20, this.camera.aspect < 1 ? 30 : 48, 80);
    }
    const focus = this.mode === "play" || this.view === "mirror" ? this.pos : this.camera.position;
    for (const n of this.npcs) {
      const d = dist(n.rig.root.position, focus);
      n.rig.root.visible = d < 110 && this.view !== "photo";
      if (!n.rig.root.visible) continue;
      n.tag.visible = d < 26 && this.view === "follow";
      const want = d < 8 && this.mode === "play" ? yawTo(n.rig.root.position, this.pos) : n.home;
      n.rig.root.rotation.y += angleDiff(n.rig.root.rotation.y, want) * Math.min(1, dt * 5);
      if (d < 50) animate(n.rig, d < 6 && d > 2.5 && this.mode === "play" ? "wave" : "idle", this.time, dt);
    }
    const here = regionAt(focus.x, focus.z);
    for (const w of this.walkers) {
      w.m.visible = w.on && w.region === here && Math.abs(w.a.x - focus.x) + Math.abs(w.a.z - focus.z) < 200;
      if (!w.m.visible) continue;
      w.t += w.v * dt;
      const k = w.t % 2, u = k < 1 ? k : 2 - k;
      w.m.position.set(w.a.x + (w.b.x - w.a.x) * u, Math.abs(Math.sin(this.time * 8 + w.v * 999)) * 0.08, w.a.z + (w.b.z - w.a.z) * u);
      w.m.rotation.y = yawTo(w.a, w.b) + (k < 1 ? 0 : Math.PI);
    }
    for (const l of this.world.lanterns) { l.scale.x += (1 - l.scale.x) * dt * 5; l.scale.z = l.scale.x; l.scale.y = l.scale.x * 1.25; }
    if (this.blobs.mesh.visible) {
      const B = this.blobs;
      if (this.rig.root.visible) B.add(this.pos.x, this.pos.z, 1.5 / (1 + this.pos.y * 0.3));
      for (const n of this.npcs) if (n.rig.root.visible) B.add(n.rig.root.position.x, n.rig.root.position.z);
      for (const w of this.walkers) if (w.m.visible) B.add(w.m.position.x, w.m.position.z, 1.3);
      B.add(this.car.position.x, this.car.position.z, 3.2, 5.6, this.car.rotation.y);
      B.flush();
    }
    this.world.update(this.time, dt, focus, focus !== this.pos);
    this.fx.update(dt); this.bigFx.update(dt);
    // A full menu hides most of the city, so draw it less often to save battery.
    this.skip = (this.skip + 1) % 4;
    if (!(this.skip && this.ui.open && this.view === "follow" && this.ui.layer.firstElementChild?.classList.contains("scrim"))) this.renderer.render(this.world.scene, this.camera);
    this.input.endFrame();
  }

  private updatePlay(dt: number) {
    const s = this.s, inp = this.input, st = this.settings;
    const live = inp.enabled;
    if (live) {
      s.playTime += dt;
      const sens = 0.005 * st.sensitivity;
      this.yaw -= inp.look.x * sens + inp.turn * 2.4 * dt;
      this.pitch = THREE.MathUtils.clamp(this.pitch + inp.look.y * sens * 0.7 * (st.invertY ? -1 : 1), 0.05, 1.1);
      this.zoom = THREE.MathUtils.clamp(this.zoom + inp.zoom, 3.5, 16);
      this.lookIdle = inp.look.x || inp.turn ? 0 : this.lookIdle + dt;
    }
    const mv = live ? inp.move : { x: 0, y: 0 };
    const mag = Math.hypot(mv.x, mv.y);
    const run = st.autoRun || inp.run;
    const top = R.speedFor(s, run);
    let moving = false;

    if (s.ride === "car") {
      let steer = mv.x;
      let target = mv.y > 0.1 ? top * mv.y : mv.y < -0.3 ? -9 : 0;
      if ((inp.stick.x || inp.stick.y) && mag > 0.15) {
        // Touch: point the stick where you want to go.
        const v = moveVector(this.yaw, mv.x, mv.y);
        const diff = angleDiff(this.face, Math.atan2(v.x, v.z));
        steer = THREE.MathUtils.clamp(-diff * 2.5, -1, 1);
        target = top * Math.min(1, mag * 1.2) * (Math.abs(diff) > 1.6 ? 0.5 : 1);
      }
      this.speed += (target - this.speed) * Math.min(1, dt * (target ? 1.6 : 2.2));
      if (Math.abs(this.speed) > 0.3) {
        this.face -= steer * 2.3 * dt * Math.min(1, Math.abs(this.speed) / 6) * Math.sign(this.speed);
        const steps = Math.ceil(dt / 0.034);
        for (let i = 0; i < steps; i++) {
          const d = (this.speed * dt) / steps;
          const n = moveWithCollision(this.pos, Math.sin(this.face) * d, Math.cos(this.face) * d, isFree(this.pos.x, this.pos.z, 1) ? 1 : 0.45);
          const moved = Math.hypot(n.x - this.pos.x, n.z - this.pos.z);
          if (moved < Math.abs(d) * 0.3) this.speed *= 0.8;
          this.pos.x = n.x; this.pos.z = n.z;
        }
        moving = true;
        if (this.lookIdle > 0.8 && this.speed > 2) this.yaw += angleDiff(this.yaw, this.face) * Math.min(1, dt * 3);
      }
      s.car = { x: this.pos.x, z: this.pos.z };
      this.car.position.copy(this.pos); this.car.rotation.set(0, this.face, -steer * Math.min(0.06, Math.abs(this.speed) * 0.003));
    } else {
      const target = mag > 0.05 ? top * Math.min(1, mag * 1.15) : 0;
      this.speed += (target - this.speed) * Math.min(1, dt * (s.ride === "scooter" ? 5 : 12));
      if (mag > 0.05) {
        const v = moveVector(this.yaw, mv.x, mv.y);
        this.face += angleDiff(this.face, Math.atan2(v.x, v.z)) * Math.min(1, dt * 12);
        this.emote = null;
        // Gently swing the camera behind a sideways-moving player on touch.
        if (this.lookIdle > 1.2 && document.body.classList.contains("touch") && mv.y > -0.2) this.yaw -= mv.x * dt * (s.ride === "scooter" ? 1.3 : 0.7);
      }
      if (this.speed > 0.2) {
        const n = moveWithCollision(this.pos, Math.sin(this.face) * this.speed * dt, Math.cos(this.face) * this.speed * dt);
        this.pos.x = n.x; this.pos.z = n.z;
        moving = mag > 0.05;
      }
      if (this.pos.y > 0 || this.vy > 0) { this.vy -= 24 * dt; this.pos.y = Math.max(0, this.pos.y + this.vy * dt); if (!this.pos.y) this.vy = 0; }
      if (s.ride === "scooter") { s.scooter = { x: this.pos.x, z: this.pos.z }; this.scooter.position.copy(this.pos); this.scooter.rotation.y = this.face; }
    }

    if (this.emote && (this.emoteT -= dt) <= 0) this.emote = null;
    const r = this.rig;
    r.root.visible = s.ride !== "car";
    r.root.position.set(this.pos.x, this.pos.y + (s.ride === "scooter" ? 0.26 : 0), this.pos.z);
    r.root.rotation.y = this.view === "mirror" ? this.face + Math.sin(this.time * 0.8) * 0.6 : this.face;
    const pose: Pose = this.emote ?? (s.ride === "scooter" ? "ride" : this.pos.y > 0.05 ? "air" : moving ? (this.speed > 9 ? "run" : "walk") : "idle");
    animate(r, pose, this.time, dt);

    if (moving && s.upgrades.includes("trail") && Math.random() < 0.7) this.fx.emit(this.pos.x, 0.6 + Math.random(), this.pos.z, PARTY[Math.floor(this.time * 8) % 6], 0, 0.5, 0, 0.9, 0);
    if (this.drone.visible) {
      const o = moveVector(this.face, 1.1, -0.6);
      const goal = new THREE.Vector3(this.pos.x + o.x, 2.6 + Math.sin(this.time * 3) * 0.15, this.pos.z + o.z);
      if (this.drone.position.distanceTo(goal) > 30) this.drone.position.copy(goal);
      this.drone.position.lerp(goal, Math.min(1, dt * 4));
      this.drone.rotation.y = this.face;
    }

    if (live) {
      const reach = (s.upgrades.includes("buddy") ? 7 : 1.8) + (s.ride === "car" ? 1.5 : 0);
      for (const sp of SPARKS) if (Math.abs(sp.x - this.pos.x) < reach && Math.abs(sp.z - this.pos.z) < reach && dist(sp, this.pos) < reach && R.collectSpark(s, sp.id)) {
        sound.spark(); this.fx.burst(sp.x, 1.3, sp.z, 30, 5, ["#ffd23f", "#fff6b0"]);
        this.ui.toast("✨ Spark! +$3 · +3 fans", "good"); this.refresh();
      }
      const o = R.tickGig(s, dt, this.pos);
      if (o) { if (o.ok && !o.reward) { sound.note(2); this.fx.burst(this.pos.x, 3, this.pos.z, 30, 8, ["#3cf0c8"]); } else this.apply(o); }
      if ((this.saveT += dt) > 10) { this.saveT = 0; this.save(); }
    }

    // time of day
    const goal = s.stage === "done" ? 0.5 + Math.sin(this.time / 90 + 0.73) * 0.45 : this.targetTod();
    if (Math.abs(goal - this.tod) > 0.002) { this.tod += (goal - this.tod) * Math.min(1, dt * 0.5); this.world.setTime(this.tod); }

    // fireworks over the arena
    this.party -= dt;
    if ((this.party > 0 || s.stage === "finale") && (this.fwT -= dt) < 0) {
      this.fwT = st.calm ? 3 : this.party > 0 ? 0.6 : 1.8;
      const c = this.party > 0 ? { x: this.pos.x + Math.sin(this.yaw) * 60, z: this.pos.z + Math.cos(this.yaw) * 60 } : LANDMARKS.arena;
      this.bigFx.firework(c.x + (Math.random() - 0.5) * 50, (this.party > 0 ? 40 : 60) + Math.random() * 20, c.z + (Math.random() - 0.5) * 50, 18);
      if (this.party > 0 && live) sound.boom();
    }

    // guides
    const show = this.view === "follow";
    const guide = this.guideTarget();
    // When every goal is in another town, light up the way there.
    const away = guide && regionAt(guide.final.x, guide.final.z) !== this.region ? guide.at : null;
    this.beacons.forEach((b, i) => {
      const t = this.obj.targets[i];
      if (t) { const p = away && !this.s.gig ? away : t; b.position.set(p.x, 0, p.z); }
      b.visible = show && !!t && !(away && !this.s.gig && i > 0);
      b.children[1].rotation.y = this.time * 2; b.children[1].position.y = 3.7 + Math.sin(this.time * 3) * 0.2;
      b.children[0].visible = dist(b.position, this.pos) > 6;
    });
    for (const ring of this.world.rings.values()) ring.visible = show;
    const gt = R.gigTarget(s), race = s.gig?.kind === "race";
    this.gigBeacon.visible = !!gt && !race && show;
    this.gate.visible = race;
    if (gt) {
      const gp = away ?? gt; this.gigBeacon.position.set(gp.x, 0, gp.z); this.gigBeacon.children[1].rotation.y = this.time * 2;
      this.gate.position.set(gt.x, 0, gt.z); this.gate.rotation.y = yawTo(gt, this.pos);
    }
    this.arrow.visible = !!guide && show && st.guide && dist(guide.at, this.pos) > 8 && !this.ui.open;
    if (guide && this.arrow.visible) {
      const a = yawTo(this.pos, steerToward(this.pos, guide.at, s.ride === "car" ? 9 : 5)), d = s.ride === "car" ? 3.6 : 1.8;
      this.arrow.position.set(this.pos.x + Math.sin(a) * d, 0.35, this.pos.z + Math.cos(a) * d);
      this.arrow.rotation.y = a;
      this.arrow.scale.setScalar(s.ride === "car" ? 1.8 : 1);
      (this.arrow.material as THREE.MeshBasicMaterial).color.set(gt ? "#2ee6a8" : "#ff3d8b");
    }

    if (this.view === "mirror") this.mirrorCam();
    else if (this.view === "photo") this.photoCam();
    else this.followCam(dt);

    if ((this.hudT -= dt) <= 0) { this.hudT = 0.1; this.updateHud(); }
  }

  private followCam(dt: number) {
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
    const car = this.s.ride === "car";
    const want = this.zoom * (car ? 1.5 : this.s.ride === "scooter" ? 1.15 : 1) * (this.camera.aspect < 1 ? 1.2 : 1);
    const flat = Math.cos(this.pitch) * want, up = Math.sin(this.pitch) * want;
    const dir = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
    const clear = cameraClearance(this.pos, { x: this.pos.x + dir.x * flat, z: this.pos.z + dir.z * flat }, up);
    const d = want * clear;
    this.camDist += (d - this.camDist) * Math.min(1, dt * (d < this.camDist ? 18 : 4));
    const k = this.camDist / want;
    const ty = 1.6 + this.pos.y * 0.5;
    this.camera.position.set(this.pos.x + dir.x * flat * k, ty + up * k + 0.4 + (1 - k) * 1.5, this.pos.z + dir.z * flat * k);
    this.camera.lookAt(this.pos.x, ty + 0.3, this.pos.z);
  }

  private mirrorCam() {
    const W = innerWidth, H = innerHeight, portrait = W / H < 1;
    // Find a clear direction to view the character from.
    if (!this.mirrorSet) {
      // At the Galleria, pose in front of its windows.
      const atMall = dist(this.pos, LOC.mall) < 8;
      let best = this.yaw + Math.PI, bestScore = -1;
      for (let i = 0; i < 16; i++) {
        const a = (atMall ? LANDMARKS.mall.rot + 0.25 : this.face) + i * (Math.PI / 8), at = (d: number) => ({ x: this.pos.x + Math.sin(a) * d, z: this.pos.z + Math.cos(a) * d });
        const cam = at(6.5);
        const score = cameraClearance(this.pos, at(7), 1) * 2 + (atMall ? 0 : cameraClearance(this.pos, at(-14), 1)) + (TREES.some((t) => segDist(t, cam, at(-10)) < 3) ? 0 : 1);
        if (score > bestScore + 0.01) { bestScore = score; best = a; }
      }
      this.face = best; this.mirrorSet = true;
    }
    const d = portrait ? 5.6 : 4.6;
    const el = this.ui.layer.firstElementChild?.firstElementChild as HTMLElement | undefined;
    this.camera.position.set(this.pos.x + Math.sin(this.face) * d, 1.7, this.pos.z + Math.cos(this.face) * d);
    this.camera.lookAt(this.pos.x, 1.15, this.pos.z);
    const offX = portrait || !el || el.offsetLeft < 60 ? 0 : W / 2 - el.offsetLeft / 2, offY = portrait && el ? H / 2 - el.offsetTop / 2 : 0;
    const v = this.camera.view;
    if (!v?.enabled || v.offsetX !== offX || v.offsetY !== offY || v.fullWidth !== W || v.fullHeight !== H) this.camera.setViewOffset(W, H, offX, offY, W, H);
  }
  private mirrorSet = false;

  private photoCam() {
    const sp = spotById(this.photoSpot!);
    const a = yawTo(sp, { x: sp.lookX, z: sp.lookZ });
    const f = moveVector(a, 0, 1), r = moveVector(a, 1, 0);
    const portrait = this.camera.aspect < 1;
    const short = !portrait && innerHeight <= 500;
    // Keep the subject in the part of the screen the controls leave free.
    const offX = short ? -90 : 0, offY = short ? 0 : innerHeight * (portrait ? 0.1 : 0.07);
    const v = this.camera.view;
    if (!v?.enabled || v.offsetX !== offX || v.offsetY !== offY || v.fullWidth !== innerWidth) this.camera.setViewOffset(innerWidth, innerHeight, offX, offY, innerWidth, innerHeight);
    const back = portrait ? 6 : 4.5, side = portrait ? 0.5 : 1.3;
    this.camera.position.set(sp.x - f.x * back + r.x * side, sp.lookY > 40 ? 0.8 : 1.5, sp.z - f.z * back + r.z * side);
    const dd = Math.hypot(sp.lookX - sp.x, sp.lookZ - sp.z);
    const tall = sp.lookY > 40;
    if (tall) this.setFov(portrait ? 92 : 84);
    const lift = tall ? 17 : Math.min(sp.lookY / dd, 0.55) * 11;
    this.camera.lookAt(sp.x + f.x * 20 + r.x * side * 0.5, 1.2 + lift, sp.z + f.z * 20 + r.z * side * 0.5);
  }
}
