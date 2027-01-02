import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { stampServiceWorker } from "../build/sw-plugin.mjs";
import { registerUpdates } from "../src/pwa/updates";

const file = (path: string) => new URL(`../${path}`, import.meta.url);
const read = (path: string) => readFileSync(file(path), "utf8");

class Target extends EventTarget {}

function fakeWorker() {
  const w = Object.assign(new Target(), { state: "installing", postMessage: vi.fn() });
  return Object.assign(w, { to(state: string) { w.state = state; w.dispatchEvent(new Event("statechange")); } });
}

async function setup({ controlled = true, waiting = null as ReturnType<typeof fakeWorker> | null, fail = false } = {}) {
  const reg = Object.assign(new Target(), { waiting, installing: null as ReturnType<typeof fakeWorker> | null, update: vi.fn(async () => undefined) });
  const container = Object.assign(new Target(), {
    controller: controlled ? {} : null,
    register: vi.fn(async () => { if (fail) throw new Error("no"); return reg; }),
  });
  const timers: (() => void)[] = [];
  const win = Object.assign(new Target(), { setTimeout: (fn: () => void) => timers.push(fn), setInterval: vi.fn() });
  const doc = Object.assign(new Target(), { visibilityState: "visible" });
  const reload = vi.fn();
  const onReady = vi.fn();
  await registerUpdates({ container, reload, doc, win, onReady } as unknown as Parameters<typeof registerUpdates>[0]);
  const found = () => {
    reg.installing = fakeWorker();
    reg.dispatchEvent(new Event("updatefound"));
    reg.installing.to("installed");
    return reg.installing;
  };
  return { reg, container, reload, onReady, found, doc, timers };
}

describe("update flow", () => {
  it("stays silent on first install", async () => {
    const t = await setup({ controlled: false });
    t.found();
    t.container.dispatchEvent(new Event("controllerchange"));
    expect(t.onReady).not.toHaveBeenCalled();
    expect(t.reload).not.toHaveBeenCalled();
  });

  it("offers an update and reloads once after it is accepted", async () => {
    const t = await setup();
    const w = t.found();
    expect(w.postMessage).not.toHaveBeenCalled();
    t.onReady.mock.calls[0][0]();
    expect(w.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(t.reload).not.toHaveBeenCalled();
    t.container.dispatchEvent(new Event("controllerchange"));
    t.timers.forEach((fn) => fn());
    expect(t.reload).toHaveBeenCalledOnce();
  });

  it("offers a worker that was already waiting, and one applied in another tab", async () => {
    expect((await setup({ waiting: fakeWorker() })).onReady).toHaveBeenCalledOnce();
    const t = await setup();
    t.container.dispatchEvent(new Event("controllerchange"));
    expect(t.reload).not.toHaveBeenCalled();
    t.onReady.mock.calls[0][0]();
    expect(t.reload).toHaveBeenCalledOnce();
  });

  it("checks again when the app returns and tolerates failed registration", async () => {
    const t = await setup();
    t.doc.dispatchEvent(new Event("visibilitychange"));
    expect(t.reg.update).toHaveBeenCalledOnce();
    await expect(setup({ fail: true })).resolves.toBeTruthy();
  });
});

describe("service worker build step", () => {
  it("stamps a content hash and precache list", () => {
    const dir = mkdtempSync(`${tmpdir()}/ft-`);
    try {
      mkdirSync(`${dir}/assets`);
      const build = (js: string) => {
        writeFileSync(`${dir}/sw.js`, read("public/sw.js"));
        writeFileSync(`${dir}/index.html`, "<html>");
        writeFileSync(`${dir}/_headers`, "");
        writeFileSync(`${dir}/og-image.png`, "");
        writeFileSync(`${dir}/assets/a.js`, js);
        return stampServiceWorker(dir);
      };
      const a = build("1");
      expect(a.list).toEqual(["/assets/a.js", "/"]);
      expect(readFileSync(`${dir}/sw.js`, "utf8")).toContain(a.version);
      expect(build("1").version).toBe(a.version);
      expect(build("2").version).not.toBe(a.version);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

function loadWorker(existing: string[] = [], routes: Record<string, string> = { "/": "text/html", "/assets/a.js": "text/javascript" }) {
  const store = new Map<string, Map<string, Response>>(existing.map((k) => [k, new Map()]));
  const key = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, "https://app.test").pathname;
  const open = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const c = store.get(name)!;
    return { put: async (r: string, res: Response) => void c.set(key(r), res), match: async (r: string) => c.get(key(r))?.clone() };
  };
  const caches = {
    open: async (n: string) => open(n),
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
    match: async (r: string) => [...store.values()].find((c) => c.has(key(r)))?.get(key(r))?.clone(),
  };
  const handlers: Record<string, (e: unknown) => void> = {};
  const self = { location: { origin: "https://app.test" }, addEventListener: (n: string, fn: (e: unknown) => void) => (handlers[n] = fn), skipWaiting: vi.fn(async () => undefined), clients: { claim: vi.fn(async () => undefined) } };
  const net = { online: true, routes };
  const fetch = async (r: { url: string }) => {
    if (!net.online) throw new TypeError("offline");
    return new Response("body", { headers: { "content-type": net.routes[key(r)] ?? "text/html" } });
  };
  class Req { url: string; constructor(u: string) { this.url = new URL(u, "https://app.test").href; } }
  const code = read("public/sw.js").replace('"__SW_VERSION__"', '"abc"').replace(/\[[^\]]*\]; \/\* __SW_PRECACHE__ \*\//, '["/","/assets/a.js"];');
  runInNewContext(code, { self, caches, fetch, Request: Req, Response, URL });
  const fire = async (name: string, extra: object = {}) => {
    let p: Promise<unknown> | undefined;
    handlers[name]({ waitUntil: (x: Promise<unknown>) => (p = x), respondWith: (x: Promise<unknown>) => (p = x), ...extra });
    return p as Promise<Response | undefined>;
  };
  const get = (path: string, mode = "cors") => fire("fetch", { request: { method: "GET", mode, url: `https://app.test${path}`, headers: new Headers() } });
  return { store, self, net, fire, get };
}

describe("service worker", () => {
  it("precaches, waits for the prompt, and serves offline", async () => {
    const w = loadWorker(["fretboard-studio-old"]);
    await w.fire("install");
    expect(w.self.skipWaiting).not.toHaveBeenCalled();
    await w.fire("message", { data: { type: "SKIP_WAITING" } });
    expect(w.self.skipWaiting).toHaveBeenCalled();
    w.net.online = false;
    expect((await w.get("/", "navigate"))!.status).toBe(200);
    expect((await w.get("/assets/a.js"))!.status).toBe(200);
  });

  it("abandons an install when a file is missing", async () => {
    const w = loadWorker([], { "/": "text/html" });
    await expect(w.fire("install")).rejects.toThrow("/assets/a.js");
    expect(w.store.size).toBe(0);
  });

  it("never caches HTML served in place of a script", async () => {
    const w = loadWorker();
    await w.fire("install");
    expect((await w.get("/assets/gone.js"))!.status).toBe(404);
    expect(w.store.get("fretboard-studio-abc")!.has("/assets/gone.js")).toBe(false);
  });

  it("takes over from the legacy worker and prunes old caches", async () => {
    const legacy = loadWorker(["fretboard-studio-v12"]);
    await legacy.fire("install");
    expect(legacy.self.skipWaiting).toHaveBeenCalled();
    await legacy.fire("activate");
    expect([...legacy.store.keys()]).toEqual(["fretboard-studio-abc"]);
    const w = loadWorker(["other-app", "fretboard-studio-1", "fretboard-studio-2"]);
    await w.fire("install");
    await w.fire("activate");
    expect([...w.store.keys()]).toEqual(["other-app", "fretboard-studio-2", "fretboard-studio-abc"]);
  });
});

describe("sharing metadata and icons", () => {
  const html = read("index.html");
  const meta = (name: string) => html.match(new RegExp(`(?:property|name)="${name}" content="([^"]+)"`))?.[1];
  const pngSize = (path: string) => {
    const b = readFileSync(file(`public${path}`));
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return `${v.getUint32(16)}x${v.getUint32(20)}`;
  };

  it("has complete Open Graph and Twitter tags", () => {
    for (const t of ["og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description"]) expect(meta(t), t).toBeTruthy();
    expect(meta("og:url")).toBe("https://trainer.murtazaagha.com");
    expect(meta("twitter:card")).toBe("summary_large_image");
    const image = new URL(meta("og:image")!);
    expect(image.origin).toBe("https://trainer.murtazaagha.com");
    expect(meta("twitter:image")).toBe(image.href);
    expect(pngSize(image.pathname)).toBe("1200x630");
  });

  it("ships every icon at its declared size", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest")) as { display: string; icons: { src: string; sizes: string; purpose: string }[] };
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of manifest.icons) expect(pngSize(i.src)).toBe(i.sizes);
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"[^>]*sizes="([^"]+)"/g)];
    expect(links.length).toBe(3);
    for (const [, href, sizes] of links) {
      expect(existsSync(file(`public${href}`))).toBe(true);
      if (sizes !== "any") expect(pngSize(href)).toBe(sizes);
    }
  });
});
