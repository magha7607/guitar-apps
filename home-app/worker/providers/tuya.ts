import type { Deps } from "../config";
import type { Store } from "../store";
import { AppError, arr, hmac256, type Json, logError, num, obj, readJson, send, sha256, SingleFlight, str } from "../util";
import type { TapStatus, WaterProvider } from "./types";

export const TUYA_REGIONS: Record<string, string> = {
  us: "https://openapi.tuyaus.com",
  "us-e": "https://openapi-ueaz.tuyaus.com",
  eu: "https://openapi.tuyaeu.com",
  "eu-w": "https://openapi-weaz.tuyaeu.com",
  in: "https://openapi.tuyain.com",
  cn: "https://openapi.tuyacn.com",
  sg: "https://openapi-sg.iotbing.com",
};

/** Tuya's HMAC-SHA256 request signature. Query parameters in `path` must already be sorted. */
export async function signTuya(o: { id: string; secret: string; method: string; path: string; body?: string; token?: string; t: string; nonce: string }) {
  const toSign = [o.method, await sha256(o.body ?? ""), "", o.path].join("\n");
  return (await hmac256(o.secret, o.id + (o.token ?? "") + o.t + o.nonce + toSign)).toUpperCase();
}

interface Spec {
  code: string;
  type: string;
  values: Record<string, Json>;
}
interface Specs {
  at: number;
  category: string;
  functions: Spec[];
  status: Spec[];
}
interface Countdown {
  code: string;
  /** Seconds per device unit. */
  unit: number;
  min: number;
  max: number;
  step: number;
}

const IRRIGATION = new Set(["sfkzq", "ggq"]);

function parseSpecs(list: unknown): Spec[] {
  return arr(list).map((f) => {
    let values = {};
    try {
      values = obj(typeof f.values === "string" ? JSON.parse(f.values) : f.values);
    } catch {
      /* leave empty */
    }
    return { code: String(f.code), type: String(f.type), values };
  });
}

const secondsPer = (unit: unknown) => {
  const u = String(unit ?? "").toLowerCase();
  if (["s", "sec", "second", "seconds", "秒"].includes(u)) return 1;
  if (["m", "min", "mins", "minute", "minutes", "分钟"].includes(u)) return 60;
  return null;
};

export function findSwitch(specs: Specs, override?: string): string {
  const bools = specs.functions.filter((f) => f.type === "Boolean").map((f) => f.code);
  const code = override ? bools.find((c) => c === override) : ["switch", "switch_1", "start", "valve_switch"].find((c) => bools.includes(c));
  if (!code) {
    const seen = specs.functions.map((f) => f.code).join(", ") || "none";
    throw new AppError(`Couldn't find the on/off control for this Tuya device. Set TUYA_SWITCH_CODE. Available: ${seen}.`, 500, "config");
  }
  return code;
}

/**
 * The device's own shut-off timer. Only trusted automatically on irrigation devices: on a
 * generic smart plug the same code means "toggle later". Unknown units are ignored too.
 */
export function findCountdown(specs: Specs, sw: string, override?: string): Countdown | null {
  if (override === "none") return null;
  if (!override && !IRRIGATION.has(specs.category)) return null;
  const suffix = sw.match(/_\d+$/)?.[0] ?? "";
  const names = override ? [override] : [`countdown${suffix}`, `countdown_time${suffix}`, ...(suffix === "_1" ? ["countdown"] : [])];
  const f = names.map((n) => specs.functions.find((x) => x.code === n && x.type === "Integer")).find(Boolean);
  if (!f) return null;
  const unit = secondsPer(f.values.unit);
  const max = num(f.values.max);
  if (!unit || !max || num(f.values.scale)) return null;
  return { code: f.code, unit, min: num(f.values.min) ?? 0, max, step: num(f.values.step) || 1 };
}

export function countdownValue(c: Countdown, minutes: number): number | null {
  const v = Math.round((minutes * 60) / c.unit / c.step) * c.step;
  return v > 0 && v >= c.min && v <= c.max ? v : null;
}

export class Tuya implements WaterProvider {
  private flight = new SingleFlight();
  constructor(
    private deps: Deps,
    private store: Store,
  ) {}

  private get c() {
    return this.deps.config;
  }
  private get path() {
    return `/v1.0/devices/${encodeURIComponent(this.c.TUYA_DEVICE_ID!)}`;
  }

  private async raw(method: string, path: string, payload?: unknown, token?: string) {
    const host = TUYA_REGIONS[this.c.TUYA_REGION ?? "us"];
    if (!host) throw new AppError(`TUYA_REGION must be one of: ${Object.keys(TUYA_REGIONS).join(", ")}.`, 500, "config");
    const body = payload === undefined ? "" : JSON.stringify(payload);
    const t = String(this.deps.now());
    const nonce = crypto.randomUUID().replace(/-/g, "");
    const sign = await signTuya({ id: this.c.TUYA_ACCESS_ID!, secret: this.c.TUYA_ACCESS_SECRET!, method, path, body, token, t, nonce });
    const headers: Record<string, string> = { client_id: this.c.TUYA_ACCESS_ID!, sign, sign_method: "HMAC-SHA256", t, nonce, lang: "en" };
    if (token) headers.access_token = token;
    if (body) headers["content-type"] = "application/json";
    const res = await send(this.deps.fetch, "Tuya", host + path, { method, headers, body: body || undefined });
    const json = await readJson(res);
    if (!json) throw new AppError(`Tuya returned an error (HTTP ${res.status}).`);
    return obj(json);
  }

  private fail(json: Json): never {
    const code = num(json.code);
    if (code === 28841002 || code === 28841101 || code === 28841105) {
      throw new AppError("Tuya's IoT Core access has expired or isn't authorised. Renew it in the Tuya developer platform.", 502, "expired");
    }
    if (code === 1106) throw new AppError("Tuya denied access. Check TUYA_DEVICE_ID, TUYA_REGION, and that your app account is linked.");
    if (code === 1004) throw new AppError("Tuya rejected the signature. Check TUYA_ACCESS_ID and TUYA_ACCESS_SECRET.");
    if (code === 2001) throw new AppError("The water tap is offline.", 409, "offline");
    throw new AppError(`Tuya said: ${(str(json.msg) ?? "unknown error").slice(0, 120)}${code ? ` (${code})` : ""}`);
  }

  private token(force = false): Promise<string> {
    return this.flight.run("token", async () => {
      const seed = await sha256(`${this.c.TUYA_ACCESS_ID}:${this.c.TUYA_ACCESS_SECRET}:${this.c.TUYA_REGION}`);
      const saved = await this.store.getSecret<{ seed: string; access: string; expires: number }>("tuya");
      if (!force && saved?.seed === seed && saved.expires - this.deps.now() > 5 * 60_000) return saved.access;
      const json = await this.raw("GET", "/v1.0/token?grant_type=1");
      const r = obj(json.result);
      if (!json.success || !str(r.access_token)) this.fail(json);
      await this.store.setSecret("tuya", { seed, access: r.access_token, expires: this.deps.now() + (num(r.expire_time) ?? 7200) * 1000 });
      return r.access_token as string;
    });
  }

  private async api(method: string, path: string, payload?: unknown): Promise<Json> {
    let json = await this.raw(method, path, payload, await this.token());
    if (!json.success && num(json.code) === 1010) json = await this.raw(method, path, payload, await this.token(true));
    if (!json.success) this.fail(json);
    return json.result;
  }

  private async specs(): Promise<Specs> {
    const key = `tuya:specs:${this.c.TUYA_DEVICE_ID}`;
    const saved = this.store.get<Specs>(key);
    if (saved && this.deps.now() - saved.at < 24 * 3600_000) return saved;
    try {
      const r = obj(await this.api("GET", `${this.path}/specifications`));
      const specs = { at: this.deps.now(), category: String(r.category ?? ""), functions: parseSpecs(r.functions), status: parseSpecs(r.status) };
      this.store.set(key, specs);
      return specs;
    } catch (e) {
      if (saved) return saved;
      throw e;
    }
  }

  private async controls() {
    const specs = await this.specs();
    const sw = findSwitch(specs, this.c.TUYA_SWITCH_CODE);
    return { specs, sw, countdown: findCountdown(specs, sw, this.c.TUYA_COUNTDOWN_CODE) };
  }

  async load(): Promise<TapStatus> {
    const { specs, sw, countdown } = await this.controls();
    // Only named fields leave this function: the full record includes the device's local key.
    const d = obj(await this.api("GET", this.path));
    const status = new Map<string, Json>(arr(d.status).map((s) => [s?.code, s?.value]));
    const suffix = sw.match(/_\d+$/)?.[0] ?? "";
    const onceCode = [`use_time_one${suffix}`, "use_time_one"].find((c) => status.has(c));
    const once = onceCode ? num(status.get(onceCode)) : null;
    const onceUnit = secondsPer(specs.status.find((s) => s.code === onceCode)?.values.unit);
    return {
      name: str(d.name) ?? "Water tap",
      online: d.online !== false,
      on: status.get(sw) === true,
      battery: num(status.get("battery_percentage")),
      batteryState: str(status.get("battery_state")),
      workState: str(status.get(`work_state${suffix}`) ?? status.get("work_state")),
      lastRunSeconds: once && onceUnit ? once * onceUnit : null,
      deviceTimer: countdown !== null,
    };
  }

  private command(code: string, value: boolean | number) {
    return this.api("POST", `${this.path}/commands`, { commands: [{ code, value }] });
  }

  async open(minutes: number) {
    const { sw, countdown } = await this.controls();
    // Open first: a countdown sent to a closed valve can mean "open later" on some models.
    await this.command(sw, true);
    const value = countdown && countdownValue(countdown, minutes);
    if (!countdown || !value) return;
    try {
      await this.command(countdown.code, value);
    } catch (e) {
      logError("tuya countdown failed", e);
      return "The tap's own timer didn't accept the duration. This app will still turn it off.";
    }
  }

  async close() {
    const { sw } = await this.controls();
    await this.command(sw, false);
  }
}
