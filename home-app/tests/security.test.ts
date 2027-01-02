import { beforeAll, describe, expect, it } from "vitest";
import { parseAction } from "../worker/actions";
import { checkCsrf, handleApi, mediaResponse } from "../worker/api";
import { authenticate, KeyCache } from "../worker/auth";
import { b64url, utf8 } from "../worker/util";
import { fakeFetch, makeHome, memoryStore } from "./helpers";

const cfg = { OWNER_EMAIL: "me@example.com", ACCESS_TEAM_DOMAIN: "team.cloudflareaccess.com", ACCESS_AUD: "aud1" };
const now = Date.parse("2027-06-01T00:00:00Z");
let keys: CryptoKeyPair;
let certs: ReturnType<typeof fakeFetch>;

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  certs = fakeFetch({ certs: { keys: [{ ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "k1" }] } });
});

async function jwt(claims: object, alg = "RS256") {
  const part = (o: object) => b64url(utf8(JSON.stringify(o)));
  const body = `${part({ alg, kid: "k1" })}.${part({ iss: "https://team.cloudflareaccess.com", aud: ["aud1"], exp: now / 1000 + 600, email: "Me@example.com", ...claims })}`;
  return `${body}.${b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, utf8(body)))}`;
}
const check = (token?: string, c: object = cfg, url = "https://home.example.com/") =>
  authenticate(new Request(url, { headers: token ? { "cf-access-jwt-assertion": token } : {} }), c, certs.fn, new KeyCache(), now);

describe("access", () => {
  it("admits only the owner", async () => {
    expect(await check(await jwt({}))).toMatchObject({ ok: true, email: "me@example.com" });
    expect(await check(await jwt({ email: "other@example.com" }))).toMatchObject({ reason: "wrong_user" });
    expect(await check(await jwt({ email: undefined }))).toMatchObject({ reason: "wrong_user" });
  });
  it("rejects bad tokens", async () => {
    expect(await check()).toMatchObject({ reason: "missing_token" });
    expect(await check(await jwt({ aud: ["x"] }))).toMatchObject({ reason: "bad_audience" });
    expect(await check(await jwt({ exp: 1 }))).toMatchObject({ reason: "expired" });
    expect(await check(await jwt({ iss: "https://evil.cloudflareaccess.com" }))).toMatchObject({ reason: "bad_issuer" });
    expect(await check(await jwt({}, "none"))).toMatchObject({ reason: "bad_alg" });
    const [h, , s] = (await jwt({})).split(".");
    const forged = (await jwt({ exp: now / 1000 + 9999 })).split(".")[1];
    expect(await check(`${h}.${forged}.${s}`)).toMatchObject({ reason: "bad_signature" });
  });
  it("fails closed", async () => {
    expect(await check(undefined, {})).toMatchObject({ reason: "not_configured" });
    expect(await check(undefined, { LOCAL_DEV_BYPASS: "true" })).toMatchObject({ ok: false });
    expect(await check(undefined, { LOCAL_DEV_BYPASS: "true" }, "http://127.0.0.1:8787/")).toMatchObject({ ok: true, local: true });
  });
});

describe("requests", () => {
  const req = (headers: Record<string, string>) => new Request("https://h/api/action", { method: "POST", headers });
  const good = { "x-home-app": "1", "content-type": "application/json", origin: "https://h" };
  it("blocks cross-site writes", () => {
    expect(() => checkCsrf(req(good), ["https://h"])).not.toThrow();
    expect(() => checkCsrf(req({ ...good, origin: "https://evil" }), ["https://h"])).toThrow();
    expect(() => checkCsrf(req({ "content-type": "application/json" }), ["https://h"])).toThrow();
  });
  it("validates actions", () => {
    expect(() => parseAction({ type: "water.start", minutes: 500 }, 60)).toThrow();
    expect(() => parseAction({ type: "thermo.set", id: "../x", heat: 20 }, 60)).toThrow();
    expect(parseAction({ type: "garage.open", extra: 1 }, 60)).toEqual({ type: "garage.open" });
  });
  it("encrypts stored credentials", async () => {
    const s = memoryStore();
    await s.setSecret("x", { t: "very-secret" });
    expect(JSON.stringify(s.sql.all("SELECT * FROM kv"))).not.toContain("very-secret");
    expect(await s.getSecret("x")).toEqual({ t: "very-secret" });
  });
  it("serves byte ranges", async () => {
    const r = mediaResponse(new Request("https://h", { headers: { range: "bytes=2-4" } }), { type: "video/mp4", at: 0, body: new ArrayBuffer(10) });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 2-4/10");
  });
  it("marks API responses private and unindexed", async () => {
    const { home, store } = makeHome({ DEMO_MODE: "true" });
    const r = await handleApi(new Request("https://h/api/state"), "me", home, store, []);
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
});
