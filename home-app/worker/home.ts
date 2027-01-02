import { type Action, type Camera, type Garage, type HomeState, type LiveAnswer, MAX_SCHEDULES, needsConfirmation, type ServiceId, type ServiceStatus, type Thermostat, type WaterSchedule, type WaterTap } from "../shared/types";
import { describe, parseAction, serviceOf } from "./actions";
import { type Deps, maxWaterMinutes, missing, timezone } from "./config";
import { Health, localDb } from "./health/store";
import { Demo } from "./providers/demo";
import { EsphomeGarage, garageMissing } from "./providers/garage";
import { Nest } from "./providers/nest";
import { Ring } from "./providers/ring";
import { Tuya } from "./providers/tuya";
import type { CameraProvider, GarageProvider, NestProvider, RingProvider, TapStatus, WaterProvider } from "./providers/types";
import { upcoming } from "./schedule";
import type { Store, StoredMedia } from "./store";
import { AppError, bad, logError, Queue, randomToken, safeMessage, SingleFlight } from "./util";

const TTL: Record<ServiceId, number> = { nest: 60_000, ring: 60_000, tuya: 60_000, garage: 3_000 };
const CONFIRM_TTL = 90_000;
const LATE_LIMIT = 10 * 60_000;
const STOP_RETRIES = 20;

interface Cached<T> {
  at: number;
  data?: T;
  error?: string;
  retryAt?: number;
  failures?: number;
}
interface Run {
  startedAt: number;
  endsAt: number;
  failures: number;
  retryAt?: number;
  warning?: string;
  idle?: boolean;
}
interface Live {
  provider: "nest" | "ring";
  id: string;
  upstream: string;
  expiresAt: number;
}
type NestData = { thermostats: Thermostat[]; cameras: Camera[] };

export class Home {
  readonly demo: boolean;
  readonly health?: Health;
  private sim?: Demo;
  private liveNest?: Nest;
  private nest?: NestProvider;
  private ring?: RingProvider;
  private water?: WaterProvider;
  private garage?: GarageProvider;
  private garageError?: string;
  private absent: Record<ServiceId, string[]>;
  private flight = new SingleFlight();
  private queue = new Queue();
  private tz: string;
  private maxMinutes: number;

  constructor(
    private deps: Deps,
    private store: Store,
    private setAlarm: (at: number | null) => Promise<void>,
  ) {
    const c = deps.config;
    this.demo = c.DEMO_MODE === "true";
    this.tz = timezone(c);
    this.maxMinutes = maxWaterMinutes(c);
    const db = this.demo ? localDb(store.sql) : deps.healthDb;
    if (db) this.health = new Health(db, deps.now, this.tz, c.APP_ORIGIN ?? "", this.demo);
    if (this.demo) {
      this.sim = new Demo(store, deps.now);
      this.nest = this.sim;
      this.ring = this.sim.ring;
      this.water = this.sim.water;
      this.absent = { nest: [], ring: [], tuya: [], garage: [] };
      return;
    }
    this.absent = {
      nest: missing(c, ["NEST_PROJECT_ID", "NEST_CLIENT_ID", "NEST_CLIENT_SECRET"]),
      ring: missing(c, ["RING_REFRESH_TOKEN"]),
      tuya: missing(c, ["TUYA_ACCESS_ID", "TUYA_ACCESS_SECRET", "TUYA_DEVICE_ID"]),
      garage: garageMissing(c, Boolean(deps.garageFetch)),
    };
    for (const s of ["nest", "ring", "tuya"] as const) {
      if (!this.absent[s].length && (c.TOKEN_ENCRYPTION_KEY?.length ?? 0) < 32) this.absent[s] = ["TOKEN_ENCRYPTION_KEY"];
    }
    if (!this.absent.nest.length) this.nest = this.liveNest = new Nest(deps, store);
    if (!this.absent.ring.length) this.ring = new Ring(deps, store);
    if (!this.absent.tuya.length) this.water = new Tuya(deps, store);
    if (!this.absent.garage.length) {
      try {
        this.garage = new EsphomeGarage(deps);
      } catch (e) {
        this.garageError = safeMessage(e);
      }
    }
  }

  private get door(): GarageProvider | undefined {
    return this.sim ? (this.sim.garageEnabled ? this.sim.garage : undefined) : this.garage;
  }

  // ---------- reading state ----------

  /** Cached read. On failure, back off and keep serving the last good copy. */
  private async read<T>(id: ServiceId, load: () => Promise<T>, force: boolean): Promise<{ status: ServiceStatus; data?: T }> {
    if (this.demo) return { status: { id, state: "demo" }, data: await load() };
    const key = `cache:${id}`;
    const now = this.deps.now();
    let c = this.store.get<Cached<T>>(key) ?? { at: 0 };
    const due = c.error ? now >= (c.retryAt ?? 0) || (force && now - c.at > 10_000) : now - c.at > (force ? 5_000 : TTL[id]);
    if (due) {
      c = await this.flight.run(key, async () => {
        let next: Cached<T>;
        try {
          next = { at: this.deps.now(), data: await load() };
        } catch (e) {
          logError("provider read failed", e, { service: id });
          if (e instanceof AppError && e.code === "reauth" && id === "nest") throw e;
          const failures = (c.failures ?? 0) + 1;
          const wait = id === "garage" ? 5_000 : Math.min(10 * 60_000, 30_000 * 2 ** (failures - 1));
          next = { at: this.deps.now(), data: c.data, error: safeMessage(e), failures, retryAt: this.deps.now() + wait };
        }
        this.store.set(key, next);
        return next;
      });
    }
    if (c.error) return { status: { id, state: "error", message: c.error, stale: c.data !== undefined }, data: c.data };
    return { status: { id, state: "connected" }, data: c.data };
  }

  private invalidate(id: ServiceId) {
    const c = this.store.get<Cached<unknown>>(`cache:${id}`);
    if (c) this.store.set(`cache:${id}`, { at: 0, data: c.data });
  }

  private setup(id: ServiceId): { status: ServiceStatus; data?: undefined } {
    return { status: { id, state: "setup", missing: this.absent[id] } };
  }

  async state(user: string, force = false): Promise<HomeState> {
    const nest = async (): Promise<{ status: ServiceStatus; data?: NestData }> => {
      if (!this.nest) return this.setup("nest");
      const authorize = { status: { id: "nest", state: "authorize", message: "Sign in with Google to finish connecting Nest." } as ServiceStatus };
      if (this.liveNest && !(await this.liveNest.connected())) return authorize;
      try {
        return await this.read("nest", async () => {
          let note: string | undefined;
          await this.liveNest?.pullEvents().catch((e) => {
            logError("nest events failed", e);
            note = "Couldn't fetch new Nest events.";
          });
          const data = await this.nest!.load();
          if (note) for (const cam of data.cameras) cam.eventsNote = note;
          return data;
        }, force);
      } catch {
        return authorize;
      }
    };
    const door = this.door;
    const [n, r, w, g] = await Promise.all([
      nest(),
      this.ring ? this.read("ring", () => this.ring!.load(), force) : this.setup("ring"),
      this.water ? this.read("tuya", () => this.water!.load(), force) : this.setup("tuya"),
      door ? this.read("garage", () => door.load(), force)
        : this.garageError ? { status: { id: "garage", state: "error", message: this.garageError } as ServiceStatus, data: undefined }
        : this.setup("garage"),
    ]);
    await this.arm();
    return {
      demo: this.demo,
      user,
      now: this.deps.now(),
      timezone: this.tz,
      services: { nest: n.status, ring: r.status, tuya: w.status, garage: g.status },
      thermostats: n.data?.thermostats ?? [],
      cameras: [...(r.data ?? []), ...(n.data?.cameras ?? [])],
      water: w.data ? this.tapView(w.data, w.status) : null,
      garage: (g.data as Garage | undefined) ?? null,
    };
  }

  private tapView(t: TapStatus, status: ServiceStatus): WaterTap {
    const now = this.deps.now();
    let run = this.store.get<Run>("water:run");
    let on = t.on;
    const seen = this.demo ? now : (this.store.get<Cached<TapStatus>>("cache:tuya")?.at ?? 0);
    if (run && !on && !run.failures && status.state !== "error") {
      // Tuya can report the old state for a few seconds after a command.
      if (seen - run.startedAt < 20_000) on = true;
      else {
        // The valve looks closed. Hide the timer, but keep the shut-off armed in case the reading is wrong.
        this.store.set("water:run", { ...run, idle: true });
        run = undefined;
      }
    } else if (run?.idle && on) {
      this.store.set("water:run", { ...run, idle: false });
    }
    const stopped = this.store.get<number>("water:stoppedAt");
    if (!run && on && stopped && seen - stopped < 15_000) on = false;
    const schedules = this.schedules();
    const next = upcoming(schedules, now, this.tz);
    return {
      ...t,
      on: on || Boolean(run?.failures),
      startedAt: run?.startedAt ?? null,
      endsAt: run?.endsAt ?? null,
      maxMinutes: this.maxMinutes,
      schedules,
      nextRun: next ? { at: next.at, minutes: next.schedule.minutes } : null,
      warning: run?.failures ? "The tap didn't respond when the timer ended. Retrying now. Turn it off in the Tuya app if this continues." : run?.warning,
    };
  }

  // ---------- actions ----------

  private nameOf = (id: string) => {
    if (this.sim) return ({ hall: "Hallway", front: "Front door", driveway: "Driveway", backyard: "Backyard" } as Record<string, string>)[id] ?? "device";
    const n = this.store.get<Cached<NestData>>("cache:nest")?.data;
    const r = this.store.get<Cached<Camera[]>>("cache:ring")?.data ?? [];
    return [...(n?.thermostats ?? []), ...(n?.cameras ?? []), ...r].find((d) => d.id === id)?.name ?? "device";
  };

  /** Issue a single-use approval tied to exactly this action. */
  confirm(input: unknown): { token: string } {
    const action = parseAction(input, this.maxMinutes);
    const now = this.deps.now();
    for (const [k, v] of this.store.list<{ expires: number }>("confirm:")) if (v.expires < now) this.store.del(k);
    const token = randomToken();
    this.store.set(`confirm:${token}`, { action: JSON.stringify(action), expires: now + CONFIRM_TTL });
    return { token };
  }

  private consume(token: unknown, action: Action): boolean {
    if (typeof token !== "string") return false;
    const key = `confirm:${token}`;
    const c = this.store.get<{ action: string; expires: number }>(key);
    this.store.del(key);
    return Boolean(c && c.expires >= this.deps.now() && c.action === JSON.stringify(action));
  }

  async act(actor: string, input: unknown, token?: unknown): Promise<string | void> {
    const action = parseAction(input, this.maxMinutes);
    const entry = { at: this.deps.now(), actor, service: serviceOf(action), action: action.type, summary: describe(action, this.nameOf) };
    if (needsConfirmation(action) && !this.consume(token, action)) {
      this.store.audit({ ...entry, outcome: "denied", detail: "Confirmation missing or expired" });
      throw new AppError("Please confirm that again.", 428, "confirm");
    }
    if (action.type === "demo.reset") {
      if (!this.sim) throw bad("Unknown action.");
      this.store.wipe();
      await this.health?.resetDemo();
      this.sim = new Demo(this.store, this.deps.now);
      this.nest = this.sim;
      this.ring = this.sim.ring;
      this.water = this.sim.water;
      await this.arm();
      return;
    }
    // Record the attempt before touching the device, so nothing happens unlogged.
    const logId = this.store.audit({ ...entry, outcome: "pending" });
    try {
      const created = await this.perform(action);
      this.store.finishAudit(logId, "ok");
      return created;
    } catch (e) {
      logError("action failed", e, { action: action.type });
      this.store.finishAudit(logId, "failed", safeMessage(e));
      throw e;
    } finally {
      if (entry.service in TTL) this.invalidate(entry.service as ServiceId);
    }
  }

  private need<T>(p: T | undefined, what: string): T {
    if (!p) throw new AppError(`${what} is not connected.`, 409, "not_connected");
    return p;
  }

  private async perform(a: Action): Promise<string | void> {
    const health = () => this.need(this.health, "Health storage");
    const nest = () => this.need(this.nest, "Nest");
    const ring = () => this.need(this.ring, "Ring");
    const door = () => this.need(this.door, "The garage");
    switch (a.type) {
      case "thermo.mode": return this.queue.run("nest", () => nest().setMode(a.id, a.mode));
      case "thermo.set": return this.queue.run("nest", () => nest().setTemp(a.id, a.heat, a.cool));
      case "thermo.eco": return this.queue.run("nest", () => nest().setEco(a.id, a.on));
      case "camera.light": return ring().setLight(a.id, a.on);
      case "camera.siren": return ring().setSiren(a.id, a.on);
      case "water.start": return this.queue.run("water", () => this.startWater(a.minutes));
      case "water.stop": return this.queue.run("water", () => this.stopWater());
      case "schedule.save": return this.saveSchedule(a.schedule);
      case "schedule.delete":
        this.need(this.water, "The water tap");
        this.store.set("water:schedules", this.schedules().filter((s) => s.id !== a.id));
        return this.reschedule();
      case "garage.open": return this.queue.run("garage", () => door().move("open"));
      case "garage.close": return this.queue.run("garage", () => door().move("close"));
      case "garage.stop": return door().move("stop");
      case "garage.light": return door().setLight(a.on);
      case "nest.disconnect":
        await this.need(this.liveNest, "Nest").disconnect();
        this.store.del("cache:nest");
        return;
      case "health.workout": return health().addWorkout(a.date, a.workout, a.minutes);
      case "health.workout.delete": return health().deleteWorkout(a.id);
      case "health.device.add": return health().addDevice(a.name);
      case "health.device.revoke": return health().revokeDevice(a.id);
      case "health.clear": return health().clear();
      case "demo.garage":
        if (!this.sim) throw bad("Unknown action.");
        return this.sim.enableGarage(a.on);
    }
  }

  // ---------- water timers and schedules ----------

  private schedules() {
    return this.store.get<WaterSchedule[]>("water:schedules") ?? [];
  }

  private async saveSchedule(s: Omit<WaterSchedule, "id"> & { id?: string }) {
    this.need(this.water, "The water tap");
    const list = this.schedules();
    if (s.id) {
      const i = list.findIndex((x) => x.id === s.id);
      if (i < 0) throw new AppError("That schedule no longer exists.", 404, "not_found");
      list[i] = { ...s, id: s.id };
    } else {
      if (list.length >= MAX_SCHEDULES) throw bad(`You can keep up to ${MAX_SCHEDULES} schedules.`);
      list.push({ ...s, id: crypto.randomUUID() });
    }
    list.sort((a, b) => a.time.localeCompare(b.time));
    this.store.set("water:schedules", list);
    await this.reschedule();
  }

  private async reschedule() {
    this.store.set("water:checked", this.deps.now());
    await this.arm();
  }

  private async startWater(minutes: number) {
    const water = this.need(this.water, "The water tap");
    const now = this.deps.now();
    const prev = this.store.get<Run>("water:run");
    const run: Run = { startedAt: now, endsAt: now + Math.min(minutes, this.maxMinutes) * 60_000, failures: 0 };
    // Arm the shut-off before opening, so a crash mid-command still closes the valve.
    this.store.set("water:run", run);
    this.store.del("water:stoppedAt");
    await this.arm();
    try {
      const warning = await water.open(Math.min(minutes, this.maxMinutes));
      if (warning) this.store.set("water:run", { ...run, warning });
    } catch (e) {
      if (e instanceof AppError && e.code === "timeout") {
        // The valve may have opened anyway. Close it shortly.
        this.store.set("water:run", { ...run, endsAt: now + 10_000, failures: 1, retryAt: now + 10_000 });
      } else if (prev) this.store.set("water:run", prev);
      else this.store.del("water:run");
      await this.arm();
      throw e;
    }
  }

  private async stopWater() {
    const water = this.need(this.water, "The water tap");
    await water.close();
    this.store.del("water:run");
    this.store.set("water:stoppedAt", this.deps.now());
    await this.arm();
  }

  /** Point the single alarm at whichever comes first: the shut-off or the next schedule. */
  async arm() {
    if (!this.water) return;
    const run = this.store.get<Run>("water:run");
    let checked = this.store.get<number>("water:checked");
    if (checked === undefined) this.store.set("water:checked", (checked = this.deps.now()));
    const next = upcoming(this.schedules(), checked, this.tz);
    const times = [run ? (run.retryAt ?? run.endsAt) : null, next?.at ?? null].filter((t): t is number => t !== null);
    await this.setAlarm(times.length ? Math.max(Math.min(...times), this.deps.now() + 500) : null);
  }

  tick(): Promise<void> {
    return this.queue.run("water", async () => {
      if (!this.water) return;
      const now = this.deps.now();
      const note = (action: string, summary: string, outcome: "ok" | "failed", detail?: string) =>
        this.store.audit({ at: this.deps.now(), actor: "schedule", service: "tuya", action, summary, outcome, detail });

      const run = this.store.get<Run>("water:run");
      if (run && (run.retryAt ?? run.endsAt) <= now) {
        try {
          await this.water.close();
          this.store.del("water:run");
          this.store.set("water:stoppedAt", this.deps.now());
          if (!run.idle) note("water.stop", "Timer ended, water stopped", "ok");
        } catch (e) {
          logError("water shut-off failed", e);
          const failures = run.failures + 1;
          if (failures === 1 || failures === STOP_RETRIES) note("water.stop", "Timer ended, but the tap didn't respond", "failed", safeMessage(e));
          if (failures >= STOP_RETRIES) this.store.del("water:run");
          else this.store.set("water:run", { ...run, failures, retryAt: now + Math.min(5 * 60_000, 15_000 * failures) });
        }
        this.invalidate("tuya");
      }

      const checked = this.store.get<number>("water:checked") ?? now;
      let due = upcoming(this.schedules(), checked, this.tz);
      if (due && due.at <= now) {
        // Advance first, so a retried alarm can never start the same run twice.
        this.store.set("water:checked", now);
        for (let later = due; later && later.at <= now; later = upcoming(this.schedules(), later.at, this.tz)!) due = later;
        const { minutes } = due.schedule;
        const summary = `Started scheduled water for ${minutes} min`;
        const active = this.store.get<Run>("water:run");
        if (now - due.at > LATE_LIMIT) note("water.start", summary, "failed", "Skipped because it was more than 10 minutes late");
        else if (active && !active.idle) note("water.start", summary, "failed", "Skipped because water was already running");
        else {
          try {
            await this.startWater(minutes);
            note("water.start", summary, "ok");
          } catch (e) {
            logError("scheduled water failed", e);
            note("water.start", summary, "failed", safeMessage(e));
          }
          this.invalidate("tuya");
        }
      }
      await this.arm();
    });
  }

  // ---------- cameras ----------

  private cams(provider: string): CameraProvider {
    if (provider === "nest") return this.need(this.nest, "Nest");
    if (provider === "ring") return this.need(this.ring, "Ring");
    throw new AppError("Unknown camera.", 404, "not_found");
  }

  snapshot(provider: string, id: string, fresh: boolean): Promise<StoredMedia> {
    if (provider === "nest" && !this.demo) throw new AppError("Not found.", 404, "not_found");
    return this.cams(provider).snapshot(id, fresh);
  }
  clip(key: string) {
    return this.need(this.liveNest, "Nest").snapshot(key);
  }

  async startLive(actor: string, provider: string, id: string, sdp: unknown): Promise<LiveAnswer> {
    const cams = this.cams(provider);
    if (!this.demo && (typeof sdp !== "string" || !sdp.startsWith("v=0") || sdp.length > 30_000)) throw bad("Invalid video request.");
    const now = this.deps.now();
    for (const [k, v] of this.store.list<Live>("live:")) if (v.expiresAt < now) this.store.del(k);
    const offer = typeof sdp === "string" && !sdp.endsWith("\n") ? `${sdp}\r\n` : String(sdp ?? "");
    const logId = this.store.audit({ at: now, actor, service: provider, action: "camera.live", summary: `Watched ${this.nameOf(id)} live`, outcome: "pending" });
    try {
      const s = await cams.startLive(id, offer);
      const session = crypto.randomUUID();
      this.store.set(`live:${session}`, { provider, id, upstream: s.upstream, expiresAt: s.expiresAt });
      this.store.finishAudit(logId, "ok");
      return { session, sdp: s.sdp, expiresAt: s.expiresAt };
    } catch (e) {
      logError("live view failed", e, { service: provider });
      this.store.finishAudit(logId, "failed", safeMessage(e));
      throw e;
    }
  }

  async stopLive(session: string) {
    const s = this.store.get<Live>(`live:${session}`);
    if (!s) return;
    this.store.del(`live:${session}`);
    await this.cams(s.provider).stopLive(s.id, s.upstream).catch((e) => logError("stopping live view failed", e));
  }

  // ---------- Nest sign-in and upkeep ----------

  nestAuthorize() {
    return this.need(this.liveNest, "Nest").authorizeUrl();
  }
  async nestCallback(actor: string, code: string | null, state: string | null) {
    const nest = this.need(this.liveNest, "Nest");
    const logId = this.store.audit({ at: this.deps.now(), actor, service: "nest", action: "nest.connect", summary: "Connected Google Nest", outcome: "pending" });
    try {
      await nest.completeAuth(code, state);
      this.store.del("cache:nest");
      this.store.finishAudit(logId, "ok");
    } catch (e) {
      this.store.finishAudit(logId, "failed", safeMessage(e));
      throw e;
    }
  }

  async hourly() {
    this.store.pruneAudit();
    if (this.liveNest && (await this.liveNest.connected())) {
      await this.liveNest.accessToken(true).catch((e) => logError("hourly nest refresh failed", e));
      await this.liveNest.pullEvents().catch((e) => logError("hourly nest events failed", e));
    }
    await this.arm();
  }
}
