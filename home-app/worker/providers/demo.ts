import type { Camera, CameraEvent, EventKind, Garage, ThermoMode, Thermostat } from "../../shared/types";
import type { Store, StoredMedia } from "../store";
import { AppError, bad, utf8 } from "../util";
import { demoScene } from "./demo-scenes";
import { setpointCommand } from "./nest";
import type { GarageProvider, LiveSession, NestProvider, RingProvider, TapStatus, WaterProvider } from "./types";

interface DemoData {
  seeded: number;
  thermo: Thermostat;
  remembered: { heat: number; cool: number };
  lights: Record<string, boolean>;
  sirens: Record<string, number>;
  snaps: Record<string, number>;
  water: { on: boolean; since: number; last: number };
  garage: { enabled: boolean; from: number; to: number; at: number; light: boolean };
}

const TRAVEL = 6000;
const MIN = 60_000;

const CAMS: { id: string; provider: "nest" | "ring"; name: string; doorbell: boolean; battery: number | null; extras: boolean; events: [EventKind, number][] }[] = [
  { id: "front", provider: "ring", name: "Front door", doorbell: true, battery: 78, extras: false, events: [["doorbell", 12], ["person", 13], ["motion", 95], ["person", 260], ["motion", 610]] },
  { id: "driveway", provider: "ring", name: "Driveway", doorbell: false, battery: null, extras: true, events: [["motion", 47], ["person", 180], ["motion", 420], ["live", 900]] },
  { id: "backyard", provider: "nest", name: "Backyard", doorbell: false, battery: null, extras: false, events: [["motion", 130], ["person", 340], ["motion", 1300]] },
];

export function seedDemo(store: Store, now: number) {
  if (store.get("demo")) return;
  const data: DemoData = {
    seeded: now,
    thermo: { id: "hall", name: "Hallway", online: true, ambient: 20.5, humidity: 41, mode: "HEAT", modes: ["HEAT", "COOL", "HEATCOOL", "OFF"], heat: 21.5, cool: null, eco: false, ecoAvailable: true, hvac: "HEATING" },
    remembered: { heat: 21.5, cool: 24 },
    lights: { driveway: false },
    sirens: {},
    snaps: {},
    water: { on: false, since: 0, last: 900 },
    garage: { enabled: false, from: 0, to: 0, at: 0, light: false },
  };
  store.set("demo", data);
  store.set("water:schedules", [
    { id: "s1", time: "06:30", days: [1, 3, 5], minutes: 15, enabled: true },
    { id: "s2", time: "20:00", days: [0, 6], minutes: 10, enabled: false },
  ]);
  const actor = "demo@localhost";
  store.audit({ at: now - 26 * 60 * MIN, actor: "schedule", service: "tuya", action: "water.start", summary: "Watered for 15 min", outcome: "ok" });
  store.audit({ at: now - 9 * 60 * MIN, actor, service: "ring", action: "camera.light", summary: "Turned off the Driveway light", outcome: "ok" });
  store.audit({ at: now - 3 * 60 * MIN, actor, service: "nest", action: "thermo.set", summary: "Set Hallway to 21.5°", outcome: "ok" });
}

export class Demo implements NestProvider, Omit<RingProvider, "load">, Omit<WaterProvider, "load"> {
  constructor(
    private store: Store,
    private now: () => number,
  ) {
    seedDemo(store, now());
  }

  private get d() {
    return this.store.get<DemoData>("demo")!;
  }
  private edit(fn: (d: DemoData) => void) {
    const d = this.d;
    fn(d);
    this.store.set("demo", d);
  }

  // ---- climate ----
  private sync(d: DemoData) {
    const t = d.thermo;
    const a = t.ambient ?? 20;
    t.heat = t.eco ? 16 : t.mode === "HEAT" || t.mode === "HEATCOOL" ? d.remembered.heat : null;
    t.cool = t.eco ? 27 : t.mode === "COOL" || t.mode === "HEATCOOL" ? d.remembered.cool : null;
    t.hvac = t.heat !== null && a < t.heat ? "HEATING" : t.cool !== null && a > t.cool ? "COOLING" : "OFF";
  }
  private thermo(id: string) {
    if (id !== this.d.thermo.id) throw new AppError("Unknown device.", 404, "not_found");
    return this.d.thermo;
  }
  async setMode(id: string, mode: ThermoMode) {
    this.thermo(id);
    this.edit((d) => {
      d.thermo.mode = mode;
      d.thermo.eco = false;
      this.sync(d);
    });
  }
  async setTemp(id: string, heat?: number, cool?: number) {
    const { params } = setpointCommand(this.thermo(id), heat, cool);
    this.edit((d) => {
      if (params.heatCelsius !== undefined) d.remembered.heat = params.heatCelsius;
      if (params.coolCelsius !== undefined) d.remembered.cool = params.coolCelsius;
      this.sync(d);
    });
  }
  async setEco(id: string, on: boolean) {
    if (on && this.thermo(id).mode === "OFF") throw bad("Choose a mode before turning on Eco.");
    this.edit((d) => {
      d.thermo.eco = on;
      this.sync(d);
    });
  }

  // ---- cameras ----
  private cameras(provider: "nest" | "ring"): Camera[] {
    const d = this.d;
    return CAMS.filter((c) => c.provider === provider).map((c) => {
      const light = c.extras ? Boolean(d.lights[c.id]) : null;
      const url = `/api/cameras/${provider}/${c.id}/snapshot?v=${d.snaps[c.id] ?? 0}${light ? "l" : ""}`;
      const events: CameraEvent[] = c.events.map(([kind, ago], i) => ({ id: `${c.id}-${i}`, kind, at: d.seeded - ago * MIN }));
      return {
        id: c.id, provider, name: c.name, doorbell: c.doorbell, online: true, battery: c.battery, light,
        siren: c.extras ? (d.sirens[c.id] ?? 0) > this.now() : null,
        live: true,
        snapshot: { url, type: "image", at: provider === "nest" ? events[0].at : (d.snaps[c.id] ?? d.seeded - 2 * MIN) },
        canRefreshSnapshot: provider === "ring",
        events,
      };
    });
  }
  private cam(id: string, extras = false) {
    const c = CAMS.find((x) => x.id === id);
    if (!c) throw new AppError("Unknown camera.", 404, "not_found");
    if (extras && !c.extras) throw bad("This camera doesn't support that.");
    return c;
  }
  async load() {
    return { thermostats: [this.d.thermo], cameras: this.cameras("nest") };
  }
  async setLight(id: string, on: boolean) {
    this.cam(id, true);
    this.edit((d) => void (d.lights[id] = on));
  }
  async setSiren(id: string, on: boolean) {
    this.cam(id, true);
    this.edit((d) => void (d.sirens[id] = on ? this.now() + 30_000 : 0));
  }
  async snapshot(id: string, fresh: boolean): Promise<StoredMedia> {
    this.cam(id);
    if (fresh) this.edit((d) => void (d.snaps[id] = this.now()));
    const d = this.d;
    const body = utf8(demoScene(id, d.lights[id])).buffer as ArrayBuffer;
    return { type: "image/svg+xml", at: d.snaps[id] ?? d.seeded - 2 * MIN, body };
  }
  async startLive(id: string): Promise<LiveSession> {
    this.cam(id);
    return { upstream: "demo", sdp: "", expiresAt: this.now() + 5 * MIN };
  }
  async stopLive() {}

  // ---- water ----
  private tap(): TapStatus {
    const w = this.d.water;
    return { name: "Backyard tap", online: true, on: w.on, battery: 86, batteryState: null, workState: w.on ? "manual" : "idle", lastRunSeconds: w.last, deviceTimer: true };
  }
  async open() {
    this.edit((d) => {
      if (!d.water.on) d.water = { ...d.water, on: true, since: this.now() };
    });
  }
  async close() {
    this.edit((d) => {
      if (d.water.on) d.water = { on: false, since: 0, last: Math.max(1, Math.round((this.now() - d.water.since) / 1000)) };
    });
  }

  // ---- garage ----
  get garageEnabled() {
    return this.d.garage.enabled;
  }
  enableGarage(on: boolean) {
    this.edit((d) => void (d.garage = { enabled: on, from: 0, to: 0, at: 0, light: false }));
  }
  private door(): Garage {
    const g = this.d.garage;
    const moved = (this.now() - g.at) / TRAVEL;
    const dist = Math.abs(g.to - g.from);
    const pos = moved >= dist ? g.to : g.from + Math.sign(g.to - g.from) * moved;
    const state = pos !== g.to ? (g.to > g.from ? "opening" : "closing") : pos === 0 ? "closed" : pos === 1 ? "open" : "partial";
    return { state, position: pos, obstructed: false, light: g.light };
  }
  async move(action: "open" | "close" | "stop") {
    const pos = this.door().position ?? 0;
    this.edit((d) => {
      d.garage = { ...d.garage, from: pos, to: action === "open" ? 1 : action === "close" ? 0 : pos, at: this.now() };
    });
  }

  get ring(): RingProvider {
    return { load: async () => this.cameras("ring"), setLight: this.setLight.bind(this), setSiren: this.setSiren.bind(this), snapshot: this.snapshot.bind(this), startLive: this.startLive.bind(this), stopLive: this.stopLive.bind(this) };
  }
  get water(): WaterProvider {
    return { load: async () => this.tap(), open: this.open.bind(this), close: this.close.bind(this) };
  }
  get garage(): GarageProvider {
    return { load: async () => this.door(), move: this.move.bind(this), setLight: async (on) => this.edit((d) => void (d.garage.light = on)) };
  }
}
