/**
 * A small fetch-based client for Ring's unofficial API.
 *
 * ring-client-api needs a long-running Node process (UDP WebRTC, raw TCP push sockets,
 * ffmpeg, endless retry loops), so it cannot run inside a Worker. This file makes the same
 * HTTP calls that library makes (checked against ring-client-api 15.0.1). Every endpoint
 * lives in ENDPOINTS so a change on Ring's side is a one-place fix.
 */
import type { Camera, CameraEvent, EventKind } from "../../shared/types";
import type { Deps } from "../config";
import type { Store, StoredMedia } from "../store";
import { AppError, arr, bad, type Json, logError, num, obj, readJson, readLimited, send, sha256, SingleFlight, str, unb64 } from "../util";
import type { LiveSession, RingProvider } from "./types";

const CLIENT = "https://api.ring.com/clients_api";
export const ENDPOINTS = {
  token: "https://oauth.ring.com/oauth/token",
  session: `${CLIENT}/session`,
  devices: `${CLIENT}/ring_devices`,
  events: (loc: string, id: string) => `${CLIENT}/locations/${loc}/devices/${id}/events?limit=8`,
  history: (id: string) => `${CLIENT}/doorbots/${id}/history?limit=8`,
  light: (id: string, on: boolean) => `${CLIENT}/doorbots/${id}/floodlight_light_${on ? "on" : "off"}`,
  siren: (id: string, on: boolean) => `${CLIENT}/doorbots/${id}/siren_${on ? "on" : "off"}`,
  snapshot: (id: string, after: number) => `https://app-snaps.ring.com/snapshots/next/${id}?after-ms=${after}&max-wait-ms=10000&extras=force`,
  storedSnapshot: (id: string) => `${CLIENT}/snapshots/image/${id}`,
  liveStart: "https://api.ring.com/integrations/v1/liveview/start",
  liveEnd: "https://api.ring.com/integrations/v1/liveview/end",
};
const UA = "android:com.ringapp";
const SESSION_TTL = 12 * 3600_000;
const MAX_CAMERAS = 8;

interface RingAuth {
  /** Hash of the RING_REFRESH_TOKEN this chain started from. A new secret starts a new chain. */
  seed: string;
  refresh: string;
  hardwareId: string;
  access?: string;
  expires?: number;
  sessionAt?: number;
  revoked?: boolean;
}

/** ring-auth-cli prints either a bare token or base64 JSON holding { rt, hid }. */
export function parseRefreshToken(raw: string): { rt: string; hid?: string } {
  try {
    const parsed = obj(JSON.parse(new TextDecoder().decode(unb64(raw.trim()))));
    if (str(parsed.rt)) return { rt: parsed.rt, hid: str(parsed.hid) ?? undefined };
  } catch {
    /* bare token */
  }
  return { rt: raw.trim() };
}

const KINDS: Record<string, EventKind> = { motion: "motion", ding: "doorbell", on_demand: "live", on_demand_link: "live" };

export function parseEvents(body: Json): CameraEvent[] {
  const list = Array.isArray(body) ? body : arr(obj(body).events);
  return list
    .map((e, i): CameraEvent | null => {
      const at = Date.parse(e?.created_at);
      if (!at || /DELETED|OFFLINE_FOOTAGE/.test(String(e.kind))) return null;
      const cv = obj(e.cv_properties);
      let kind = KINDS[e.kind] ?? "other";
      if (kind === "motion" && (cv.person_detected === true || cv.detection_type === "human")) kind = "person";
      return { id: String(e.ding_id_str ?? e.id_str ?? e.id ?? `${at}-${i}`), kind, at };
    })
    .filter((e): e is CameraEvent => e !== null)
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);
}

export function parseCamera(d: Json, doorbell: boolean): Camera | null {
  if (!d || (typeof d.id !== "number" && typeof d.id !== "string")) return null;
  const id = String(d.id);
  const settings = obj(d.settings);
  const health = d.health ? obj(d.health) : null;
  const levels = [num(d.battery_life), num(d.battery_life_2)].filter((n): n is number => n !== null);
  const noBattery = health && !health.battery_percentage && !health.battery_present && !health.second_battery_percentage;
  const online = obj(d.alerts).connection !== "offline";
  const live = settings.live_view_disabled !== true;
  const canSnap = settings.motion_detection_enabled !== false;
  return {
    id,
    provider: "ring",
    name: str(d.description) ?? (doorbell ? "Doorbell" : "Camera"),
    doorbell,
    online,
    battery: levels.length && !noBattery ? Math.round(Math.min(...levels)) : null,
    light: typeof d.led_status === "string" ? d.led_status === "on" : null,
    siren: d.siren_status && typeof d.siren_status === "object" ? (num(d.siren_status.seconds_remaining) ?? 0) > 0 : null,
    live,
    liveNote: live ? undefined : "Live view is turned off for this camera in the Ring app.",
    snapshot: canSnap ? { url: `/api/cameras/ring/${encodeURIComponent(id)}/snapshot`, type: "image" } : null,
    canRefreshSnapshot: canSnap,
    events: [],
  };
}

const revoked = () => new AppError("Ring signed this app out. Create a new RING_REFRESH_TOKEN and update the secret.", 409, "reauth");

export class Ring implements RingProvider {
  private flight = new SingleFlight();
  constructor(
    private deps: Deps,
    private store: Store,
  ) {}

  private async auth(): Promise<RingAuth> {
    const raw = this.deps.config.RING_REFRESH_TOKEN!;
    const seed = await sha256(raw);
    const saved = await this.store.getSecret<RingAuth>("ring");
    if (saved?.seed === seed) return saved;
    const { rt, hid } = parseRefreshToken(raw);
    return { seed, refresh: rt, hardwareId: hid ?? crypto.randomUUID() };
  }

  /** Ring replaces the refresh token on every use, so refreshes are serialised and saved at once. */
  private session(force = false): Promise<RingAuth> {
    return this.flight.run("auth", async () => {
      let a = await this.auth();
      if (a.revoked) throw revoked();
      const now = this.deps.now();
      if (force || !a.access || (a.expires ?? 0) - now < 2 * 60_000) {
        const res = await send(this.deps.fetch, "Ring", ENDPOINTS.token, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json", "2fa-support": "true", "2fa-code": "", hardware_id: a.hardwareId, "user-agent": UA },
          body: JSON.stringify({ client_id: "ring_official_android", scope: "client", grant_type: "refresh_token", refresh_token: a.refresh }),
        }, 20000);
        const body = obj(await readJson(res));
        if ((res.status === 400 || res.status === 401) && body.error === "invalid_grant") {
          await this.store.setSecret("ring", { ...a, access: undefined, revoked: true });
          throw revoked();
        }
        if (!res.ok || !str(body.access_token)) {
          throw new AppError(`Ring sign-in failed (HTTP ${res.status}). Your saved token was kept.`, res.status === 429 ? 429 : 502);
        }
        a = { ...a, refresh: str(body.refresh_token) ?? a.refresh, access: body.access_token, expires: now + (num(body.expires_in) ?? 3600) * 1000 };
        await this.store.setSecret("ring", a);
      }
      if (!a.sessionAt || now - a.sessionAt > SESSION_TTL) {
        const res = await send(this.deps.fetch, "Ring", ENDPOINTS.session, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${a.access}`, "user-agent": UA },
          body: JSON.stringify({ device: { hardware_id: a.hardwareId, metadata: { api_version: 11, device_model: "home-app" }, os: "android" } }),
        });
        if (!res.ok) throw new AppError(`Ring would not open a session (HTTP ${res.status}).`, res.status === 429 ? 429 : 502);
        a = { ...a, sessionAt: now };
        await this.store.setSecret("ring", a);
      }
      return a;
    });
  }

  private async request(url: string, init: { method?: string; json?: unknown; accept?: string; timeout?: number } = {}): Promise<Response> {
    const call = (a: RingAuth) =>
      send(this.deps.fetch, "Ring", url, {
        method: init.method ?? "GET",
        headers: {
          authorization: `Bearer ${a.access}`,
          hardware_id: a.hardwareId,
          "user-agent": UA,
          accept: init.accept ?? "application/json",
          "content-type": "application/json",
        },
        body: init.json === undefined ? undefined : JSON.stringify(init.json),
      }, init.timeout);
    let a = await this.session();
    let res = await call(a);
    if (res.status === 401) {
      const latest = await this.auth();
      a = await this.session(latest.access === a.access);
      res = await call(a);
    } else if (res.status === 404 && url.startsWith(CLIENT) && (await res.clone().text()).includes(a.hardwareId)) {
      await this.store.setSecret("ring", { ...(await this.auth()), sessionAt: 0 });
      res = await call(await this.session());
    }
    return res;
  }

  private async json(url: string, init?: { method?: string; json?: unknown }): Promise<Json> {
    const res = await this.request(url, init);
    if (res.status === 429) throw new AppError("Ring is limiting requests. Wait a few minutes.", 429, "rate_limited");
    if (!res.ok) throw new AppError(`Ring returned an error (HTTP ${res.status}).`, 502, `http_${res.status}`);
    return readJson(res);
  }

  private async events(loc: string | null, id: string): Promise<CameraEvent[]> {
    if (loc) {
      try {
        const body = await this.json(ENDPOINTS.events(encodeURIComponent(loc), id));
        if (Array.isArray(obj(body).events)) return parseEvents(body);
      } catch (e) {
        if (e instanceof AppError && (e.status === 429 || e.code === "reauth")) throw e;
      }
    }
    const body = await this.json(ENDPOINTS.history(id));
    if (!Array.isArray(body)) throw new AppError("Ring changed its event format.");
    return parseEvents(body);
  }

  async load(): Promise<Camera[]> {
    const body = obj(await this.json(ENDPOINTS.devices));
    const groups: [string, boolean][] = [["doorbots", true], ["authorized_doorbots", true], ["stickup_cams", false], ["other", false]];
    if (!groups.some(([g]) => Array.isArray(body[g]))) {
      throw new AppError("Ring sent a response this app doesn't recognise. Ring may have changed its API.", 502, "schema");
    }
    const found = groups
      .flatMap(([g, bell]) => arr(body[g]).filter((d) => g !== "other" || d?.kind === "onvif_camera").map((d) => ({ d, cam: parseCamera(d, bell) })))
      .filter((x): x is { d: Json; cam: Camera } => x.cam !== null)
      .slice(0, MAX_CAMERAS);
    this.store.set("ring:known", found.map(({ cam }) => ({ id: cam.id, light: cam.light !== null, siren: cam.siren !== null })));
    return Promise.all(
      found.map(async ({ d, cam }) => {
        try {
          cam.events = await this.events(str(d.location_id), encodeURIComponent(cam.id));
        } catch (e) {
          logError("ring events failed", e);
          cam.eventsNote = "Recent events are unavailable right now.";
        }
        return cam;
      }),
    );
  }

  private async known(id: string) {
    type Known = { id: string; light: boolean; siren: boolean };
    let k = this.store.get<Known[]>("ring:known")?.find((x) => x.id === id);
    if (!k) {
      await this.load();
      k = this.store.get<Known[]>("ring:known")?.find((x) => x.id === id);
    }
    if (!k) throw new AppError("Unknown camera.", 404, "not_found");
    return k;
  }

  async setLight(id: string, on: boolean) {
    if (!(await this.known(id)).light) throw bad("This camera has no light.");
    await this.json(ENDPOINTS.light(encodeURIComponent(id), on), { method: "PUT" });
  }
  async setSiren(id: string, on: boolean) {
    if (!(await this.known(id)).siren) throw bad("This camera has no siren.");
    await this.json(ENDPOINTS.siren(encodeURIComponent(id), on), { method: "PUT" });
  }

  async snapshot(id: string, fresh: boolean): Promise<StoredMedia> {
    await this.known(id);
    const key = `ring:${id}`;
    const cached = this.store.getMedia(key);
    const fetched = this.store.get<number>(`ring:snap:${id}`) ?? 0;
    // Battery cameras drain quickly if every page load wakes them.
    if (cached && this.deps.now() - fetched < (fresh ? 15_000 : 10 * 60_000)) return cached;
    return this.flight.run(key, async () => {
      try {
        const none = new AppError("No snapshot is available from this camera right now.", 404, "not_found");
        const get = async (url: string) => {
          const r = await this.request(url, { accept: "image/jpeg", timeout: 15000 }).catch(() => null);
          return r?.ok && /^image\/(jpeg|png|webp)/.test(r.headers.get("content-type") ?? "") ? r : null;
        };
        const cam = encodeURIComponent(id);
        const res = fresh
          ? await get(ENDPOINTS.snapshot(cam, cached?.at ?? 0))
          : ((await get(ENDPOINTS.snapshot(cam, 0))) ?? (await get(ENDPOINTS.storedSnapshot(cam))));
        if (!res) throw none;
        const type = res.headers.get("content-type")!;
        const body = await readLimited(res, 2_000_000);
        if (!body.byteLength) throw none;
        const media = { type: type.split(";")[0], at: num(res.headers.get("x-time-millis")) ?? this.deps.now(), body };
        this.store.setMedia(key, media);
        this.store.set(`ring:snap:${id}`, this.deps.now());
        return media;
      } catch (e) {
        if (cached && !fresh) return cached;
        throw e;
      }
    });
  }

  async startLive(id: string, sdp: string): Promise<LiveSession> {
    await this.known(id);
    const upstream = crypto.randomUUID();
    const device_id = /^\d+$/.test(id) ? Number(id) : id;
    const body = obj(await this.json(ENDPOINTS.liveStart, { method: "POST", json: { session_id: upstream, device_id, sdp, protocol: "webrtc" } }));
    if (!str(body.sdp)) throw new AppError("Ring did not start the live stream.");
    return { upstream, sdp: body.sdp, expiresAt: this.deps.now() + 5 * 60_000 };
  }
  async stopLive(_id: string, upstream: string) {
    await this.json(ENDPOINTS.liveEnd, { method: "POST", json: { session_id: upstream } });
  }
}
