import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Home } from "../worker/home";
import { EsphomeGarage, parseDoor } from "../worker/providers/garage";
import { isGoogleMediaUrl, Nest } from "../worker/providers/nest";
import { parseRefreshToken, Ring } from "../worker/providers/ring";
import { countdownValue, findCountdown, signTuya, Tuya } from "../worker/providers/tuya";
import { b64, utf8 } from "../worker/util";
import { fakeFetch, makeHome } from "./helpers";

describe("nest", () => {
  const config = { NEST_PROJECT_ID: "p", NEST_CLIENT_ID: "c", NEST_CLIENT_SECRET: "s" };
  const T = "sdm.devices.traits.";
  const thermo = {
    name: "enterprises/p/devices/t1", parentRelations: [{ displayName: "Hall" }],
    traits: { [T + "ThermostatMode"]: { mode: "HEAT", availableModes: ["HEAT", "OFF"] }, [T + "ThermostatTemperatureSetpoint"]: { heatCelsius: 20 }, [T + "Temperature"]: { ambientTemperatureCelsius: 19 } },
  };
  async function connected() {
    const f = fakeFetch({
      "oauth2.googleapis.com/token": { access_token: "tok-a", refresh_token: "tok-r", expires_in: 3600 },
      executeCommand: { results: { answerSdp: "v=0", mediaSessionId: "UPSTREAM" } },
      "/devices/t1": thermo,
      "/devices": { devices: [thermo] },
    });
    const h = makeHome(config, f.fn);
    const state = new URL(h.home.nestAuthorize()).searchParams.get("state");
    await h.home.nestCallback("me", "code", state);
    return { ...h, f };
  }

  it("connects through OAuth and keeps tokens server-side", async () => {
    const { home, f } = await connected();
    const s = await home.state("me");
    expect(s.thermostats[0]).toMatchObject({ id: "t1", name: "Hall", heat: 20 });
    const live = await home.startLive("me", "nest", "c1", "v=0\r\n");
    expect(JSON.stringify([s, live])).not.toMatch(/tok-a|tok-r|UPSTREAM/);
    await home.act("me", { type: "thermo.set", id: "t1", heat: 21 });
    expect(JSON.parse(f.calls.at(-1)!.body)).toEqual({ command: "sdm.devices.commands.ThermostatTemperatureSetpoint.SetHeat", params: { heatCelsius: 21 } });
  });
  it("rejects a forged OAuth state", async () => {
    const { home } = makeHome(config);
    home.nestAuthorize();
    await expect(home.nestCallback("me", "code", "nope")).rejects.toThrow();
  });
  it("refreshes hourly and asks to reconnect when revoked", async () => {
    const { home, f } = await connected();
    await home.hourly();
    expect(f.calls.at(-1)!.body).toContain("grant_type=refresh_token");
    f.routes["oauth2.googleapis.com/token"] = Response.json({ error: "invalid_grant" }, { status: 400 });
    await home.hourly();
    expect((await home.state("me")).services.nest.state).toBe("authorize");
  });
  it("merges camera events and clips", () => {
    const { deps, store } = makeHome(config);
    const nest = new Nest(deps, store);
    const evt = (type: string, e: object) => ({ timestamp: "2027-06-01T11:00:00Z", resourceUpdate: { name: "enterprises/p/devices/c1", events: { [`sdm.devices.events.${type}`]: { eventSessionId: "e1", ...e } } } });
    nest.ingest(evt("CameraMotion.Motion", {}));
    nest.ingest(evt("CameraPerson.Person", {}));
    expect(nest.ingest(evt("CameraClipPreview.ClipPreview", { previewUrl: "https://x.googleapis.com/c" }))?.id).toBe("e1");
    expect(store.get("nest:events:c1")).toEqual([expect.objectContaining({ kind: "person" })]);
    expect(isGoogleMediaUrl("https://googleapis.com.evil.io/")).toBe(false);
  });
});

describe("ring", () => {
  const routes = () => {
    let n = 0;
    return fakeFetch({
      "oauth/token": () => ({ access_token: `A${++n}`, refresh_token: `R${n}`, expires_in: 3600 }),
      session: {},
      ring_devices: { doorbots: [], stickup_cams: [{ id: 7, description: "Drive", location_id: "L", led_status: "off", siren_status: { seconds_remaining: 0 } }] },
      "/events": { events: [{ kind: "motion", created_at: "2027-06-01T10:00:00Z", cv_properties: { person_detected: true } }] },
      floodlight: {},
      "liveview/start": { sdp: "answer" },
    });
  };
  it("reads wrapped tokens", () => {
    expect(parseRefreshToken(b64(utf8('{"rt":"abc","hid":"h"}')))).toEqual({ rt: "abc", hid: "h" });
    expect(parseRefreshToken("plain")).toEqual({ rt: "plain" });
  });
  it("rotates the refresh token once for concurrent calls", async () => {
    const f = routes();
    const { deps, store, clock } = makeHome({ RING_REFRESH_TOKEN: "R0" }, f.fn);
    const ring = new Ring(deps, store);
    const [cams] = await Promise.all([ring.load(), ring.load()]);
    expect(cams[0]).toMatchObject({ light: false, siren: false, events: [{ kind: "person" }] });
    expect(f.calls.filter((c) => c.url.includes("oauth"))).toHaveLength(1);
    clock.now += 3600_000;
    await new Ring(deps, store).setLight("7", true);
    expect(f.calls.filter((c) => c.url.includes("oauth"))[1].body).toContain('"R1"');
    expect((await ring.startLive("7", "v=0")).sdp).toBe("answer");
  });
  it("keeps the last good data through an outage", async () => {
    const f = routes();
    const { home, clock } = makeHome({ RING_REFRESH_TOKEN: "R0" }, f.fn);
    await home.state("me");
    f.routes.ring_devices = { surprise: true };
    clock.now += 120_000;
    const s = await home.state("me");
    expect(s.services.ring).toMatchObject({ state: "error", stale: true });
    expect(s.cameras).toHaveLength(1);
  });
  it("stops retrying a revoked token until a new one is set", async () => {
    const f = routes();
    f.routes["oauth/token"] = Response.json({ error: "invalid_grant" }, { status: 400 });
    const { deps, store } = makeHome({ RING_REFRESH_TOKEN: "R0" }, f.fn);
    await expect(new Ring(deps, store).load()).rejects.toMatchObject({ code: "reauth" });
    await expect(new Ring(deps, store).load()).rejects.toMatchObject({ code: "reauth" });
    expect(f.calls).toHaveLength(1);
    const home = new Home({ ...deps, config: { ...deps.config, RING_REFRESH_TOKEN: "NEW" }, fetch: routes().fn }, store, async () => {});
    expect((await home.state("me")).services.ring.state).toBe("connected");
  });
});

describe("tuya", () => {
  it("signs requests the way Tuya specifies", async () => {
    const hash = createHash("sha256").update("").digest("hex");
    const want = createHmac("sha256", "sec").update(`idtok123nGET\n${hash}\n\n/v1.0/x`).digest("hex").toUpperCase();
    expect(await signTuya({ id: "id", secret: "sec", method: "GET", path: "/v1.0/x", body: "", token: "tok", t: "123", nonce: "n" })).toBe(want);
  });
  const specs = (category: string, unit: string) => ({ at: 0, category, status: [], functions: [{ code: "countdown", type: "Integer", values: { unit, min: 0, max: 86400, step: 1 } }] });
  it("only trusts known irrigation timers", () => {
    expect(countdownValue(findCountdown(specs("sfkzq", "s"), "switch")!, 10)).toBe(600);
    expect(findCountdown(specs("cz", "s"), "switch")).toBeNull();
    expect(findCountdown(specs("sfkzq", "?"), "switch")).toBeNull();
  });
  it("explains an expired Tuya subscription", async () => {
    const f = fakeFetch({ tuya: { success: false, code: 28841002 } });
    const { deps, store } = makeHome({ TUYA_ACCESS_ID: "i", TUYA_ACCESS_SECRET: "s", TUYA_DEVICE_ID: "d" }, f.fn);
    await expect(new Tuya(deps, store).load()).rejects.toMatchObject({ code: "expired" });
  });
});

describe("garage", () => {
  it("parses door states", () => {
    expect(parseDoor({ state: "OPEN", value: 0.5, current_operation: "IDLE" }).state).toBe("partial");
    expect(parseDoor({ state: "OPEN", value: 0.5, current_operation: "CLOSING" }).state).toBe("closing");
  });
  it("refuses to close on an obstruction and uses the warning close", async () => {
    const f = fakeFetch({ Obstruction: { state: "ON" }, "/button/": {}, "/cover/": {} });
    const g = new EsphomeGarage(makeHome({}, undefined, f.fn).deps);
    await expect(g.move("close")).rejects.toMatchObject({ code: "obstructed" });
    f.routes.Obstruction = { state: "OFF" };
    await g.move("close");
    expect(f.calls.at(-1)!.url).toContain("Close%20with%20warning/press");
  });
  it("requires https for the tunnel route", () => {
    const { deps } = makeHome({ GARAGE_URL: "http://x", GARAGE_ACCESS_CLIENT_ID: "a", GARAGE_ACCESS_CLIENT_SECRET: "b" });
    expect(() => new EsphomeGarage(deps)).toThrow();
  });
});
