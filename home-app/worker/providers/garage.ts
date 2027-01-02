/**
 * Garage control through a local ratgdo running ESPHome, using ESPHome's REST API.
 * The Worker reaches it privately through a Workers VPC binding, or through a
 * Cloudflare Tunnel hostname protected by an Access service token.
 */
import type { DoorState, Garage } from "../../shared/types";
import type { Config, Deps } from "../config";
import { AppError, type Fetch, num, obj, readJson, send, str } from "../util";
import type { GarageProvider } from "./types";

export function garageMissing(c: Config, hasVpc: boolean): string[] {
  if (hasVpc) return [];
  if (!c.GARAGE_URL) return ["GARAGE_VPC binding"];
  return (["GARAGE_ACCESS_CLIENT_ID", "GARAGE_ACCESS_CLIENT_SECRET"] as const).filter((k) => !c[k]);
}

export function parseDoor(body: unknown): { state: DoorState; position: number | null } {
  const b = obj(body);
  const position = num(b.value ?? b.position);
  const op = String(b.current_operation ?? "").toUpperCase();
  const state = String(b.state ?? "").toUpperCase();
  if (op === "OPENING") return { state: "opening", position };
  if (op === "CLOSING") return { state: "closing", position };
  if (state === "CLOSED") return { state: "closed", position: position ?? 0 };
  if (state === "OPEN") return { state: position !== null && position < 0.98 ? "partial" : "open", position };
  return { state: "unknown", position };
}

export class EsphomeGarage implements GarageProvider {
  private base: string;
  private fetcher: Fetch;
  private headers: Record<string, string> = {};
  private door: string;

  constructor(deps: Deps) {
    const c = deps.config;
    this.door = encodeURIComponent(c.GARAGE_DOOR_ENTITY ?? "Door");
    if (deps.garageFetch) {
      this.base = "http://ratgdo";
      this.fetcher = deps.garageFetch;
    } else {
      let url: URL | null = null;
      try {
        url = new URL(c.GARAGE_URL ?? "");
      } catch {
        /* handled below */
      }
      if (!url || url.protocol !== "https:" || !c.GARAGE_ACCESS_CLIENT_ID || !c.GARAGE_ACCESS_CLIENT_SECRET) {
        throw new AppError("GARAGE_URL must be an https address protected by an Access service token.", 500, "config");
      }
      this.base = url.origin;
      this.fetcher = deps.fetch;
      this.headers["CF-Access-Client-Id"] = c.GARAGE_ACCESS_CLIENT_ID;
      this.headers["CF-Access-Client-Secret"] = c.GARAGE_ACCESS_CLIENT_SECRET;
    }
    if (c.GARAGE_BASIC_AUTH) this.headers.authorization = `Basic ${btoa(c.GARAGE_BASIC_AUTH)}`;
  }

  private call(path: string, method = "GET") {
    return send(this.fetcher, "The garage controller", this.base + path, {
      method,
      headers: this.headers,
      // An Access login redirect means the service token was refused.
      redirect: "manual",
      body: method === "POST" ? "" : undefined,
    }, 8000);
  }

  private async read(path: string) {
    const res = await this.call(path);
    if (res.status === 404) return null;
    if (res.status >= 300 && res.status < 400) throw new AppError("Cloudflare Access refused the garage service token.");
    if (res.status === 401 || res.status === 403) throw new AppError("The garage controller refused access. Check its credentials.");
    if (!res.ok) throw new AppError(`The garage controller is unreachable (HTTP ${res.status}).`);
    return obj(await readJson(res));
  }

  private async post(path: string) {
    const res = await this.call(path, "POST");
    if (!res.ok) throw new AppError(`The garage controller didn't accept that (HTTP ${res.status}).`);
  }

  async load(): Promise<Garage> {
    const door = await this.read(`/cover/${this.door}`);
    if (!door) throw new AppError("The garage controller has no door with that name. Check GARAGE_DOOR_ENTITY.", 500, "config");
    const flag = async (path: string) => {
      const s = str((await this.read(path).catch(() => null))?.state)?.toUpperCase();
      return s === "ON" ? true : s === "OFF" ? false : null;
    };
    // ESPHome boards handle one request at a time best.
    const obstructed = await flag("/binary_sensor/Obstruction");
    const light = await flag("/light/Light");
    return { ...parseDoor(door), obstructed, light };
  }

  async move(action: "open" | "close" | "stop") {
    if (action === "close") {
      const obstruction = await this.read("/binary_sensor/Obstruction");
      if (str(obstruction?.state)?.toUpperCase() === "ON") throw new AppError("Something is blocking the door. Clear it before closing.", 409, "obstructed");
      // Security+ 2.0 openers beep and flash before a remote close.
      const warn = await this.call(`/button/${encodeURIComponent("Close with warning")}/press`, "POST");
      if (warn.ok) return;
      if (warn.status !== 404) throw new AppError(`The garage controller didn't accept that (HTTP ${warn.status}).`);
    }
    await this.post(`/cover/${this.door}/${action}`);
  }

  setLight(on: boolean) {
    return this.post(`/light/Light/turn_${on ? "on" : "off"}`);
  }
}
