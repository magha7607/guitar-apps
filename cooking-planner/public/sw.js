// The build fills in BUILD and ASSETS (see vite.config.ts).
const BUILD = "dev";
const ASSETS = [];
const CACHE = `cook-by-eight-${BUILD}`;
const SHELL = "/";
const PRECACHE = [SHELL, "/manifest.webmanifest", "/favicon.svg", "/apple-touch-icon.png", "/icon-192.png", ...ASSETS];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cook-by-eight-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function keep(key, res) {
  if (res.ok && res.type === "basic" && !res.redirected) {
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => undefined);
  }
  return res;
}

/** Fresh page when online, the saved one when offline or very slow. */
async function page(req) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(SHELL);
  const network = fetch(req).then((res) => {
    if (!res.ok && saved) return saved;
    return new URL(req.url).pathname === SHELL ? keep(SHELL, res) : res;
  });
  if (!saved) return network;
  network.catch(() => undefined);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), 3500));
  return Promise.race([network.catch(() => saved), timeout]);
}

async function asset(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  return keep(req, await fetch(req));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    if (url.pathname === "/" || url.pathname === "/index.html") event.respondWith(page(req));
    return;
  }
  if (url.pathname.startsWith("/assets/") || PRECACHE.includes(url.pathname)) event.respondWith(asset(req));
});
