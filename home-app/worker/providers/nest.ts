import type { Camera, CameraEvent, EventKind, ThermoMode, Thermostat } from "../../shared/types";
import { TEMP_GAP } from "../../shared/types";
import type { Deps } from "../config";
import type { Store, StoredMedia } from "../store";
import { AppError, arr, b64url, bad, type Json, logError, num, obj, randomToken, readJson, readLimited, send, SingleFlight, str, unb64, utf8 } from "../util";
import type { LiveSession, NestProvider } from "./types";

const API = "https://smartdevicemanagement.googleapis.com/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const T = "sdm.devices.traits.";
const C = "sdm.devices.commands.";
const MODES: ThermoMode[] = ["HEAT", "COOL", "HEATCOOL", "OFF"];
const KEEP_EVENTS = 10;
const KEEP_CLIPS = 4;

interface NestTokens {
  refresh: string;
  access: string;
  expires: number;
}
interface StoredEvent extends CameraEvent {
  clip?: boolean;
}

const EVENTS: Record<string, EventKind> = {
  "sdm.devices.events.CameraMotion.Motion": "motion",
  "sdm.devices.events.CameraPerson.Person": "person",
  "sdm.devices.events.CameraSound.Sound": "sound",
  "sdm.devices.events.DoorbellChime.Chime": "doorbell",
};
const RANK: EventKind[] = ["other", "sound", "motion", "person", "doorbell"];

export const nestMediaPath = (key: string) => `/api/nest/clip/${encodeURIComponent(key)}`;

/** Only send the Google access token to Google's own media hosts. */
export function isGoogleMediaUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && /(^|\.)(googleapis\.com|nest\.com|dropcam\.com)$/.test(u.hostname) && u.hostname !== "storage.googleapis.com";
  } catch {
    return false;
  }
}

function deviceName(d: Json, fallback: string) {
  return str(obj(obj(d.traits)[T + "Info"]).customName) ?? str(obj(arr(d.parentRelations)[0]).displayName) ?? fallback;
}

export function parseThermostat(d: Json): Thermostat {
  const t = (n: string) => obj(obj(d.traits)[T + n]);
  const mode = t("ThermostatMode");
  const eco = t("ThermostatEco");
  const set = t("ThermostatTemperatureSetpoint");
  const inEco = eco.mode === "MANUAL_ECO";
  const hvac = t("ThermostatHvac").status;
  return {
    id: String(d.name).split("/").pop()!,
    name: deviceName(d, "Thermostat"),
    online: t("Connectivity").status !== "OFFLINE",
    ambient: num(t("Temperature").ambientTemperatureCelsius),
    humidity: num(t("Humidity").ambientHumidityPercent),
    mode: MODES.includes(mode.mode) ? mode.mode : "OFF",
    modes: MODES.filter((m) => arr(mode.availableModes).includes(m)),
    heat: num(inEco ? eco.heatCelsius : set.heatCelsius),
    cool: num(inEco ? eco.coolCelsius : set.coolCelsius),
    eco: inEco,
    ecoAvailable: arr(eco.availableModes).includes("MANUAL_ECO"),
    hvac: hvac === "HEATING" || hvac === "COOLING" ? hvac : "OFF",
  };
}

/** Pick the SDM command for a setpoint change in the thermostat's current mode. */
export function setpointCommand(t: Thermostat, heat?: number, cool?: number): { command: string; params: Record<string, number> } {
  if (t.eco) throw bad("Turn off Eco before changing the temperature.");
  if (t.mode === "HEAT" && heat !== undefined) return { command: "ThermostatTemperatureSetpoint.SetHeat", params: { heatCelsius: heat } };
  if (t.mode === "COOL" && cool !== undefined) return { command: "ThermostatTemperatureSetpoint.SetCool", params: { coolCelsius: cool } };
  if (t.mode === "HEATCOOL") {
    const h = heat ?? t.heat;
    const c = cool ?? t.cool;
    if (h === null || c === null) throw bad("Set both the low and high temperatures.");
    if (c - h < TEMP_GAP - 0.01) throw bad(`Keep at least ${TEMP_GAP}° between the low and high temperatures.`);
    return { command: "ThermostatTemperatureSetpoint.SetRange", params: { heatCelsius: h, coolCelsius: c } };
  }
  throw bad("Choose Heat or Cool before changing the temperature.");
}

export class Nest implements NestProvider {
  private flight = new SingleFlight();
  constructor(
    private deps: Deps,
    private store: Store,
  ) {}

  private get c() {
    return this.deps.config;
  }
  private get base() {
    return `${API}/enterprises/${encodeURIComponent(this.c.NEST_PROJECT_ID!)}/devices`;
  }
  private get redirect() {
    return `${this.c.APP_ORIGIN}/api/nest/callback`;
  }
  get eventsEnabled() {
    return Boolean(this.c.NEST_PUBSUB_SUBSCRIPTION && this.c.NEST_PUBSUB_KEY);
  }

  async connected() {
    return Boolean(await this.store.getSecret<NestTokens>("nest"));
  }

  // ---- OAuth through Google's Partner Connections Manager ----
  authorizeUrl(): string {
    const state = randomToken();
    this.store.set("nest:oauth", { state, expires: this.deps.now() + 10 * 60_000 });
    const q = new URLSearchParams({
      redirect_uri: this.redirect,
      access_type: "offline",
      prompt: "consent",
      client_id: this.c.NEST_CLIENT_ID!,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/sdm.service",
      state,
    });
    return `https://nestservices.google.com/partnerconnections/${encodeURIComponent(this.c.NEST_PROJECT_ID!)}/auth?${q}`;
  }

  async completeAuth(code: string | null, state: string | null) {
    const pending = this.store.get<{ state: string; expires: number }>("nest:oauth");
    if (!pending || !state || state !== pending.state || pending.expires < this.deps.now()) {
      throw bad("That sign-in link expired. Start the Nest connection again.");
    }
    this.store.del("nest:oauth");
    if (!code) throw bad("Google did not grant access.");
    const tok = await this.token({ grant_type: "authorization_code", code, redirect_uri: this.redirect });
    if (!str(tok.refresh_token)) throw new AppError("Google did not return a refresh token. Remove this app's access in your Google account and connect again.");
    await this.save(tok, tok.refresh_token);
  }

  async disconnect() {
    const tok = await this.store.getSecret<NestTokens>("nest");
    this.store.delSecret("nest");
    this.store.delSecret("pubsub");
    this.store.delPrefix("nest:");
    this.store.clearMedia();
    if (tok) {
      await send(this.deps.fetch, "Google", "https://oauth2.googleapis.com/revoke", {
        method: "POST",
        body: new URLSearchParams({ token: tok.refresh }),
      }).catch((e) => logError("nest revoke failed", e));
    }
  }

  private async token(params: Record<string, string>) {
    const res = await send(this.deps.fetch, "Google", TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ client_id: this.c.NEST_CLIENT_ID!, client_secret: this.c.NEST_CLIENT_SECRET!, ...params }),
    });
    const body = obj(await readJson(res));
    if (body.error === "invalid_grant") {
      this.store.delSecret("nest");
      throw new AppError("Google access expired. Reconnect Nest in Settings.", 409, "reauth");
    }
    if (!res.ok || !str(body.access_token)) throw new AppError(`Google sign-in failed (HTTP ${res.status}). Check the Nest client ID and secret.`);
    return body;
  }

  private async save(tok: Json, refresh: string) {
    const next: NestTokens = {
      refresh: str(tok.refresh_token) ?? refresh,
      access: tok.access_token,
      expires: this.deps.now() + (num(tok.expires_in) ?? 3600) * 1000,
    };
    await this.store.setSecret("nest", next);
    return next.access;
  }

  /** Access tokens last an hour. The hourly cron forces a refresh; requests refresh when under 5 minutes remain. */
  accessToken(force = false): Promise<string> {
    return this.flight.run("token", async () => {
      const tok = await this.store.getSecret<NestTokens>("nest");
      if (!tok) throw new AppError("Nest is not connected.", 409, "reauth");
      if (!force && tok.expires - this.deps.now() > 5 * 60_000) return tok.access;
      return this.save(await this.token({ grant_type: "refresh_token", refresh_token: tok.refresh }), tok.refresh);
    });
  }

  private async api(url: string, body?: unknown): Promise<Json> {
    const call = async (force: boolean) =>
      send(this.deps.fetch, "Google Nest", url, {
        method: body ? "POST" : "GET",
        headers: { authorization: `Bearer ${await this.accessToken(force)}`, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      }, 20000);
    let res = await call(false);
    if (res.status === 401) res = await call(true);
    const json = obj(await readJson(res));
    if (res.ok) return json;
    if (res.status === 429) throw new AppError("Google is limiting requests. Wait a minute and try again.", 429, "rate_limited");
    const msg = str(obj(json.error).message);
    if (res.status === 400 && msg) throw new AppError(`Nest said: ${msg.slice(0, 160)}`, 409, "rejected");
    throw new AppError(`Google Nest returned an error (HTTP ${res.status}).`);
  }

  private device(id: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw bad("Unknown device.");
    return `${this.base}/${id}`;
  }
  private async command(id: string, command: string, params: Record<string, unknown>) {
    return obj((await this.api(`${this.device(id)}:executeCommand`, { command: C + command, params })).results);
  }

  async load() {
    const devices = arr((await this.api(this.base)).devices);
    const thermostats: Thermostat[] = [];
    const cameras: Camera[] = [];
    for (const d of devices) {
      const traits = obj(d?.traits);
      if (traits[T + "ThermostatMode"]) thermostats.push(parseThermostat(d));
      else if (traits[T + "CameraLiveStream"] || /CAMERA|DOORBELL/.test(String(d?.type))) cameras.push(this.camera(d));
    }
    return { thermostats, cameras };
  }

  private camera(d: Json): Camera {
    const id = String(d.name).split("/").pop()!;
    const traits = obj(d.traits);
    const doorbell = String(d.type).endsWith("DOORBELL");
    const live = arr(obj(traits[T + "CameraLiveStream"]).supportedProtocols).includes("WEB_RTC");
    const stored = this.store.get<StoredEvent[]>(`nest:events:${id}`) ?? [];
    const events: CameraEvent[] = stored.map(({ clip, ...e }) =>
      clip && this.store.mediaInfo(`nest:${e.id}`) ? { ...e, media: { url: nestMediaPath(e.id), type: "video" } } : e,
    );
    const latest = events.find((e) => e.media);
    return {
      id,
      provider: "nest",
      name: deviceName(d, doorbell ? "Doorbell" : "Camera"),
      doorbell,
      online: obj(traits[T + "Connectivity"]).status !== "OFFLINE",
      battery: null,
      light: null,
      siren: null,
      live,
      liveNote: live ? undefined : "Move this camera to the Google Home app to watch live video here.",
      snapshot: latest ? { ...latest.media!, at: latest.at } : null,
      canRefreshSnapshot: false,
      events,
      eventsNote: this.eventsEnabled ? undefined : "Add the optional Pub/Sub settings from the README to see Nest events.",
    };
  }

  async setMode(id: string, mode: ThermoMode) {
    const t = parseThermostat(await this.api(this.device(id)));
    if (!t.modes.includes(mode)) throw bad("This thermostat does not support that mode.");
    if (t.eco) await this.command(id, "ThermostatEco.SetMode", { mode: "OFF" });
    await this.command(id, "ThermostatMode.SetMode", { mode });
  }
  async setTemp(id: string, heat?: number, cool?: number) {
    const t = parseThermostat(await this.api(this.device(id)));
    const { command, params } = setpointCommand(t, heat, cool);
    await this.command(id, command, params);
  }
  async setEco(id: string, on: boolean) {
    await this.command(id, "ThermostatEco.SetMode", { mode: on ? "MANUAL_ECO" : "OFF" });
  }

  async snapshot(id: string): Promise<StoredMedia> {
    const m = this.store.getMedia(`nest:${id}`);
    if (!m) throw new AppError("That preview is no longer available.", 404, "not_found");
    return m;
  }

  async startLive(id: string, sdp: string): Promise<LiveSession> {
    const r = await this.command(id, "CameraLiveStream.GenerateWebRtcStream", { offerSdp: sdp });
    if (!str(r.answerSdp) || !str(r.mediaSessionId)) throw new AppError("Nest did not start the live stream.");
    const expiresAt = Date.parse(r.expiresAt) || this.deps.now() + 5 * 60_000;
    return { upstream: r.mediaSessionId, sdp: r.answerSdp, expiresAt };
  }
  async stopLive(id: string, upstream: string) {
    await this.command(id, "CameraLiveStream.StopWebRtcStream", { mediaSessionId: upstream });
  }

  // ---- events, pulled from a Pub/Sub subscription so nothing needs a public webhook ----
  private async pubsubToken(): Promise<string> {
    const cached = await this.store.getSecret<{ access: string; expires: number }>("pubsub");
    if (cached && cached.expires - this.deps.now() > 5 * 60_000) return cached.access;
    let assertion: string;
    try {
      const raw = this.c.NEST_PUBSUB_KEY!;
      const sa = JSON.parse(raw.startsWith("{") ? raw : new TextDecoder().decode(unb64(raw)));
      const der = unb64(String(sa.private_key).replace(/-----[^-]+-----|\s/g, ""));
      const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
      const iat = Math.floor(this.deps.now() / 1000);
      const part = (o: unknown) => b64url(utf8(JSON.stringify(o)));
      const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
        iss: sa.client_email, scope: "https://www.googleapis.com/auth/pubsub", aud: TOKEN_URL, iat, exp: iat + 3600,
      })}`;
      assertion = `${unsigned}.${b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, utf8(unsigned)))}`;
    } catch {
      throw new AppError("NEST_PUBSUB_KEY is not a valid service account key.", 500, "config");
    }
    const res = await send(this.deps.fetch, "Google", TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    });
    const body = obj(await readJson(res));
    if (!res.ok || !str(body.access_token)) throw new AppError(`Pub/Sub sign-in failed (HTTP ${res.status}).`);
    await this.store.setSecret("pubsub", { access: body.access_token, expires: this.deps.now() + (num(body.expires_in) ?? 3600) * 1000 });
    return body.access_token;
  }

  pullEvents(): Promise<void> {
    if (!this.eventsEnabled) return Promise.resolve();
    return this.flight.run("events", async () => {
      const sub = this.c.NEST_PUBSUB_SUBSCRIPTION!;
      if (!/^projects\/[\w.:-]+\/subscriptions\/[\w.~%+-]+$/.test(sub)) {
        throw new AppError("NEST_PUBSUB_SUBSCRIPTION should look like projects/NAME/subscriptions/NAME.", 500, "config");
      }
      const headers = { authorization: `Bearer ${await this.pubsubToken()}`, "content-type": "application/json" };
      const post = (verb: string, body: unknown, timeout: number) =>
        send(this.deps.fetch, "Pub/Sub", `https://pubsub.googleapis.com/v1/${sub}:${verb}`, { method: "POST", headers, body: JSON.stringify(body) }, timeout);
      // Thermostat changes share the topic, so drain a few batches.
      for (let i = 0; i < 4; i++) {
        const res = await post("pull", { maxMessages: 100, returnImmediately: true }, 10000);
        if (!res.ok) throw new AppError(`Pub/Sub returned an error (HTTP ${res.status}).`);
        const msgs = arr(obj(await readJson(res)).receivedMessages);
        if (!msgs.length) return;
        const clips: { device: string; id: string; url: string; at: number }[] = [];
        for (const m of msgs) {
          try {
            const clip = this.ingest(JSON.parse(new TextDecoder().decode(unb64(obj(m.message).data))));
            if (clip) clips.push(clip);
          } catch (e) {
            logError("skipped unreadable nest event", e);
          }
        }
        // Download only the newest previews, to stay inside subrequest limits.
        for (const clip of clips.sort((a, b) => b.at - a.at).slice(0, KEEP_CLIPS)) await this.saveClip(clip);
        const ack = await post("acknowledge", { ackIds: msgs.map((m) => m.ackId) }, 10000);
        if (!ack.ok || msgs.length < 20) return;
      }
    });
  }

  /** Merge one SDM event into the per-camera history. Returns a clip to download, if any. */
  ingest(evt: Json) {
    const update = obj(evt?.resourceUpdate);
    const name = str(update.name);
    if (!name?.startsWith(`enterprises/${this.c.NEST_PROJECT_ID}/devices/`)) return null;
    const device = name.split("/").pop()!;
    const at = Date.parse(evt.timestamp) || this.deps.now();
    const key = `nest:events:${device}`;
    const list = this.store.get<StoredEvent[]>(key) ?? [];
    let clip: { device: string; id: string; url: string; at: number } | null = null;
    let changed = false;
    for (const [type, raw] of Object.entries(obj(update.events))) {
      const e = obj(raw);
      const id = (str(e.eventSessionId) ?? str(e.eventId) ?? str(evt.eventId))?.slice(-40).replace(/[^\w-]/g, "_");
      if (!id) continue;
      const kind = EVENTS[type];
      const preview = type === "sdm.devices.events.CameraClipPreview.ClipPreview" ? str(e.previewUrl) : null;
      if (!kind && !preview) continue;
      let item = list.find((x) => x.id === id);
      if (!item) list.push((item = { id, kind: kind ?? "other", at }));
      if (kind && RANK.indexOf(kind) > RANK.indexOf(item.kind)) item.kind = kind;
      item.at = Math.min(item.at, at);
      if (preview && !item.clip && isGoogleMediaUrl(preview)) clip = { device, id, url: preview, at };
      changed = true;
    }
    if (changed) {
      list.sort((a, b) => b.at - a.at);
      for (const old of list.splice(KEEP_EVENTS)) this.store.delMedia(`nest:${old.id}`);
      this.store.set(key, list);
    }
    return clip;
  }

  private async saveClip(clip: { device: string; id: string; url: string; at: number }) {
    try {
      const res = await send(this.deps.fetch, "Nest", clip.url, { headers: { authorization: `Bearer ${await this.accessToken()}` } });
      if (!res.ok) return;
      const body = await readLimited(res, 2_000_000);
      const key = `nest:events:${clip.device}`;
      const list = this.store.get<StoredEvent[]>(key) ?? [];
      const item = list.find((x) => x.id === clip.id);
      if (!item || !body.byteLength) return;
      this.store.setMedia(`nest:${clip.id}`, { type: "video/mp4", at: clip.at, body });
      item.clip = true;
      for (const old of list.filter((x) => x.clip).slice(KEEP_CLIPS)) {
        this.store.delMedia(`nest:${old.id}`);
        old.clip = false;
      }
      this.store.set(key, list);
    } catch (e) {
      logError("nest clip download failed", e);
    }
  }
}
