import { describe, expect, it, vi } from "vitest";
import template from "../sw/sw.js?raw";
import { precacheList, renderServiceWorker } from "../src/pwa/manifest";

type Handler = (event: Record<string, unknown>) => void;
type Req = { url: string; method: string; mode: string; headers: Headers };

const ORIGIN = "https://trainer.test";
const pathOf = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, ORIGIN).pathname;
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html" } });
const js = (body: string) => new Response(body, { headers: { "content-type": "application/javascript" } });

function makeCaches() {
  const store = new Map<string, Map<string, Response>>();
  const open = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const entries = store.get(name)!;
    return {
      match: async (r: string | Req) => entries.get(pathOf(r))?.clone(),
      put: async (r: string | Req, res: Response) => void entries.set(pathOf(r), res),
    };
  };
  return {
    store,
    api: {
      open: async (name: string) => open(name),
      keys: async () => [...store.keys()],
      delete: async (name: string) => store.delete(name),
      match: async (r: string) => {
        for (const entries of store.values()) if (entries.has(pathOf(r))) return entries.get(pathOf(r))!.clone();
        return undefined;
      },
    },
  };
}

function worker(version: string, caches = makeCaches(), site: Record<string, () => Response> = { "/": () => html(`app ${version}`), "/assets/a.js": () => js("a") }) {
  const handlers: Record<string, Handler> = {};
  const client = { url: `${ORIGIN}/#/train`, navigate: vi.fn(async () => undefined) };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; },
    skipWaiting: vi.fn(async () => undefined),
    clients: { claim: vi.fn(async () => undefined), matchAll: async () => [client] },
  };
  const net = { online: true, site };
  const fetchFn = vi.fn(async (r: string | { url: string }) => {
    if (!net.online) throw new TypeError("offline");
    return (net.site[pathOf(r)] ?? net.site["/"])();
  });
  class FakeRequest { url: string; constructor(url: string) { this.url = url; } }
  const source = renderServiceWorker(template, version, ["index.html", "assets/a.js"]);
  new Function("self", "caches", "fetch", "Request", source)(self, caches.api, fetchFn, FakeRequest);

  const fire = async (type: string, extra: Record<string, unknown> = {}) => {
    let done: Promise<unknown> = Promise.resolve();
    handlers[type]({ waitUntil: (p: Promise<unknown>) => { done = p; }, ...extra });
    await done;
  };
  const get = (path: string, mode = "cors", method = "GET"): Promise<Response> | null => {
    let out: Promise<Response> | null = null;
    const request: Req = { url: new URL(path, ORIGIN).href, method, mode, headers: new Headers() };
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => { out = p; } });
    return out;
  };
  return { self, client, net, caches, fire, get };
}

describe("service worker build", () => {
  it("lists built files and skips host config", () => {
    expect(precacheList(["index.html", "_headers", "assets/b.js", "/assets/a.css", "assets/a.js.map", ".DS_Store", "sw.js"])).toEqual(["/assets/a.css", "/assets/b.js"]);
  });

  it("fills in the template and rejects a broken one", () => {
    const out = renderServiceWorker(template, "abc", ["x.js"]);
    expect(out).toContain('"abc"');
    expect(out).toContain('["/x.js"]');
    expect(() => renderServiceWorker("nothing", "abc", [])).toThrow();
  });
});

describe("service worker", () => {
  it("serves the app and its files offline", async () => {
    const w = worker("1");
    await w.fire("install");
    await w.fire("activate");
    w.net.online = false;
    expect(await (await w.get("/", "navigate"))!.text()).toBe("app 1");
    expect(await (await w.get("/index.html", "navigate"))!.text()).toBe("app 1");
    expect(await (await w.get("/assets/a.js"))!.text()).toBe("a");
  });

  it("prefers fresh HTML online and falls back when the server fails", async () => {
    const w = worker("1");
    await w.fire("install");
    w.net.site["/"] = () => html("app 2");
    expect(await (await w.get("/", "navigate"))!.text()).toBe("app 2");
    w.net.site["/"] = () => new Response("down", { status: 503 });
    expect(await (await w.get("/", "navigate"))!.text()).toBe("app 1");
  });

  it("refuses to install when a file is missing", async () => {
    const w = worker("1", makeCaches(), { "/": () => html("app") });
    await expect(w.fire("install")).rejects.toThrow("/assets/a.js");
    expect(w.caches.store.size).toBe(0);
  });

  it("never caches HTML in place of a missing asset", async () => {
    const w = worker("1");
    await w.fire("install");
    await w.get("/assets/gone.js");
    expect([...w.caches.store.values()][0].has("/assets/gone.js")).toBe(false);
  });

  it("takes over from the legacy worker and reloads open pages", async () => {
    const caches = makeCaches();
    await caches.api.open("fretboard-studio-v12");
    await caches.api.open("unrelated");
    const w = worker("1", caches);
    await w.fire("install");
    expect(w.self.skipWaiting).toHaveBeenCalled();
    await w.fire("activate");
    expect([...caches.store.keys()]).toEqual(["unrelated", "fretboard-studio-build-1"]);
    expect(w.client.navigate).toHaveBeenCalledWith(w.client.url);
  });

  it("waits for the player on later updates and keeps one older build", async () => {
    const caches = makeCaches();
    for (const v of ["1", "2", "3"]) {
      const w = worker(v, caches, { "/": () => html(v), "/assets/a.js": () => js("a"), [`/assets/${v}.js`]: () => js(v) });
      await w.fire("install");
      expect(w.self.skipWaiting).not.toHaveBeenCalled();
      await w.fire("message", { data: { type: "SKIP_WAITING" } });
      expect(w.self.skipWaiting).toHaveBeenCalled();
      await w.fire("activate");
      expect(w.client.navigate).not.toHaveBeenCalled();
      await w.get(`/assets/${v}.js`);
      if (v === "3") expect(await (await w.get("/assets/2.js"))!.text()).toBe("2");
    }
    expect([...caches.store.keys()]).toEqual(["fretboard-studio-build-2", "fretboard-studio-build-3"]);
  });

  it("reports its version", async () => {
    const w = worker("xyz");
    const postMessage = vi.fn();
    await w.fire("message", { data: { type: "GET_VERSION" }, ports: [{ postMessage }] });
    expect(postMessage).toHaveBeenCalledWith({ version: "xyz" });
  });

  it("leaves other origins and non-GET requests alone", () => {
    const w = worker("1");
    expect(w.get("https://example.com/x.js")).toBeNull();
    expect(w.get("/", "cors", "POST")).toBeNull();
    expect(w.get("/sw.js")).toBeNull();
  });
});
