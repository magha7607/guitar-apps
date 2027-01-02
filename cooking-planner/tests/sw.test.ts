import { describe, expect, it } from "vitest";
import source from "../public/sw.js?raw";

const ORIGIN = "https://app.test";
const page = (asset: string) => `<script type="module" src="${asset}"></script>`;

function reply(body: string, type: string, status = 200) {
  const res = new Response(body, { status, headers: { "content-type": type } });
  const mark = (r: Response): Response => {
    Object.defineProperty(r, "type", { value: "basic" });
    const clone = r.clone.bind(r);
    r.clone = () => mark(clone());
    return r;
  };
  return mark(res);
}

function boot(files: Record<string, [string, string]>, existing: string[] = []) {
  const path = (k: string | { url: string }) => new URL(typeof k === "string" ? k : k.url, ORIGIN).pathname;
  const stores = new Map<string, Map<string, Response>>(existing.map((k) => [k, new Map()]));
  const listeners: Record<string, (e: unknown) => void> = {};
  const navigated: string[] = [];
  const net = { online: true, files };
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    open: async (k: string) => {
      if (!stores.has(k)) stores.set(k, new Map());
      const s = stores.get(k)!;
      return { put: async (r: string, res: Response) => void s.set(path(r), res), match: async (r: string) => s.get(path(r))?.clone() };
    },
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (n: string, fn: (e: unknown) => void) => { listeners[n] = fn; },
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined, matchAll: async () => [{ url: `${ORIGIN}/`, navigate: async (u: string) => void navigated.push(u) }] },
  };
  const fetch = async (r: string | { url: string }) => {
    if (!net.online) throw new TypeError("offline");
    const f = net.files[path(r)];
    return f ? reply(...f) : reply(page("/assets/a.js"), "text/html");
  };
  class Req { url: string; constructor(u: string) { this.url = u; } }
  new Function("self", "caches", "fetch", "Request", source.replace("self.__BUILD_ASSETS__ || []", '["/assets/a.js"]'))(self, caches, fetch, Req);

  const fire = async (name: string) => {
    let p: Promise<unknown> = Promise.resolve();
    listeners[name]!({ waitUntil: (x: Promise<unknown>) => { p = x; } });
    await p;
  };
  const load = (p: string, mode = "navigate"): Promise<Response> | null => {
    let out: Promise<Response> | null = null;
    listeners.fetch!({ request: { url: ORIGIN + p, method: "GET", mode }, respondWith: (x: Promise<Response>) => { out = x; }, waitUntil: () => undefined });
    return out;
  };
  return { net, stores, navigated, fire, load };
}

const site = (): Record<string, [string, string]> => ({
  "/": [page("/assets/a.js"), "text/html"],
  "/assets/a.js": ["js", "text/javascript"],
  ...Object.fromEntries(["/manifest.webmanifest", "/favicon.svg", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png"].map((f) => [f, ["x", "image/png"] as [string, string]])),
});

describe("service worker", () => {
  it("never caches a newer page whose assets it lacks", async () => {
    const sw = boot(site());
    await sw.fire("install");
    sw.net.files["/"] = [page("/assets/b.js"), "text/html"];
    expect(await (await sw.load("/"))!.text()).toContain("b.js");
    sw.net.online = false;
    expect(await (await sw.load("/"))!.text()).toContain("a.js");
    expect(await (await sw.load("/assets/a.js", "cors"))!.text()).toBe("js");
  });

  it("refuses to install a mismatched or incomplete build", async () => {
    await expect(boot({ ...site(), "/": [page("/assets/b.js"), "text/html"] }).fire("install")).rejects.toThrow();
    const missing = site();
    delete missing["/assets/a.js"];
    const sw = boot(missing);
    await expect(sw.fire("install")).rejects.toThrow();
    expect(sw.stores.get("cook-by-eight-v2")!.has("/")).toBe(false);
  });

  it("leaves calendar links to the network", () => {
    expect(boot(site()).load("/cal/a.ics?d=x")).toBeNull();
  });

  it("reloads open pages only when replacing the first version", async () => {
    const old = boot(site(), ["cook-by-eight-v1"]);
    await old.fire("install");
    await old.fire("activate");
    expect([...old.stores.keys()]).toEqual(["cook-by-eight-v2"]);
    expect(old.navigated).toHaveLength(1);
    const next = boot(site(), ["cook-by-eight-abc"]);
    await next.fire("install");
    await next.fire("activate");
    expect(next.navigated).toHaveLength(0);
  });
});
