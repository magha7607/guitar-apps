// The build replaces these two values with a content hash and the list of built files.
const VERSION = "__SW_VERSION__";
const PRECACHE = ["/", "/manifest.webmanifest", "/favicon.svg", "/apple-touch-icon.png", "/icon-192.png"]; /* __SW_PRECACHE__ */

const PREFIX = "fretboard-studio-";
const CACHE = PREFIX + VERSION;
const SHELL = "/";

const isAsset = (path) => path.startsWith("/assets/");
const isHtml = (res) => (res.headers.get("content-type") || "").includes("text/html");

// Hosts with an SPA fallback answer a missing file with index.html and status 200.
function usable(path, res) {
  if (!res || !res.ok || res.status !== 200) return false;
  return path === SHELL ? isHtml(res) : !isHtml(res);
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    PRECACHE.map(async (path) => {
      const res = await fetch(new Request(path, { cache: "reload" }));
      if (!usable(path, res)) throw new Error(`Could not precache ${path}`);
      // A redirected response cannot answer a navigation, so store a clean copy.
      const clean = res.redirected ? new Response(await res.blob(), { status: 200, headers: { "content-type": res.headers.get("content-type") || "" } }) : res;
      await cache.put(path, clean);
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    precache()
      .catch(async (error) => {
        await caches.delete(CACHE);
        throw error;
      })
      .then(async () => {
        // Workers from before the update prompt cannot ask for activation, so take over at once.
        const keys = await caches.keys();
        if (keys.some((key) => /^fretboard-studio-v\d+$/.test(key))) await self.skipWaiting();
      }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      // Keep the previous build's files so a tab that has not reloaded can still load its chunks.
      const keep = old.filter((key) => !/^fretboard-studio-v\d+$/.test(key)).pop();
      await Promise.all(old.filter((key) => key !== keep).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

async function fromCache(path) {
  const cache = await caches.open(CACHE);
  return cache.match(path, { ignoreVary: true });
}

async function navigate(request) {
  const cached = await fromCache(SHELL);
  if (cached) return cached;
  return fetch(request);
}

async function asset(request, path) {
  const hit = (await fromCache(path)) || (await caches.match(path, { ignoreVary: true }));
  if (hit) return hit;
  const res = await fetch(request);
  if (!usable(path, res)) return new Response("", { status: 404, statusText: "Not Found" });
  const cache = await caches.open(CACHE);
  await cache.put(path, res.clone());
  return res;
}

async function other(request, path) {
  const hit = await fromCache(path);
  if (hit) return hit;
  const res = await fetch(request);
  if (usable(path, res) && /\.(png|svg|woff2?|ttf|css|webmanifest)$/.test(path)) {
    const cache = await caches.open(CACHE);
    await cache.put(path, res.clone());
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === "/sw.js") return;
  if (request.mode === "navigate") {
    if (url.pathname === "/" || url.pathname === "/index.html") event.respondWith(navigate(request));
    return;
  }
  event.respondWith(isAsset(url.pathname) ? asset(request, url.pathname) : other(request, url.pathname));
});
