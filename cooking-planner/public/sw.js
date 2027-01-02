const CACHE = "cook-by-eight-v2";
// Filled in by the build with the hashed JS, CSS, and font files.
const BUILD_ASSETS = self.__BUILD_ASSETS__ || [];
const LEGACY_CACHE = "cook-by-eight-v1";
const SHELL_TIMEOUT_MS = 4000;
const STATIC = [
  "/manifest.webmanifest",
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
];

// Browsers refuse a redirected response for a navigation, so store a clean copy.
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

function cacheable(res) {
  return res && res.ok && res.type === "basic";
}

function isHtml(res) {
  return (res.headers.get("content-type") || "").includes("text/html");
}

/** True only when the page belongs to this build, whose assets are all cached. */
function isOwnShell(html) {
  const used = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  return used.length > 0 && used.every((path) => BUILD_ASSETS.includes(path));
}

async function fetchOk(path) {
  const res = await fetch(new Request(path, { cache: "reload" }));
  if (!res.ok) throw new Error(`Could not cache ${path}`);
  return res;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const shell = await clean(await fetchOk("/"));
    if (!isOwnShell(await shell.clone().text())) throw new Error("Page and assets are from different builds");
    await Promise.all([...STATIC, ...BUILD_ASSETS].map(async (path) => {
      const res = await fetchOk(path);
      if (isHtml(res)) throw new Error(`Missing ${path}`);
      await cache.put(path, await clean(res));
    }));
    // The page goes in last, so it is never cached without its assets.
    await cache.put("/", shell);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const legacy = keys.includes(LEGACY_CACHE);
    await Promise.all(keys.filter((k) => k.startsWith("cook-by-eight-") && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    if (legacy) {
      // The first version always showed its cached page, so reload it once into this one.
      // Not awaited: the reload cannot finish until activation does.
      for (const client of await self.clients.matchAll({ type: "window" })) {
        client.navigate(client.url).catch(() => undefined);
      }
    }
  })());
});

async function networkFirst(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match("/");
  const network = fetch(event.request).then(async (res) => {
    if (cacheable(res) && isHtml(res)) {
      const copy = await clean(res.clone());
      // A newer build's page is shown but not stored; its own worker will cache it with its assets.
      if (isOwnShell(await copy.clone().text())) await cache.put("/", copy).catch(() => undefined);
    }
    return res;
  });
  if (!cached) return network.catch(() => Response.error());
  event.waitUntil(network.catch(() => undefined));
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), SHELL_TIMEOUT_MS));
  return Promise.race([network.then((res) => (res.status >= 500 ? cached : res), () => cached), timeout]);
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  // Hashed file names are unique, so a Vary header must not hide a cached copy.
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (cacheable(res) && !isHtml(res)) await cache.put(req, res.clone()).catch(() => undefined);
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Calendar files must come straight from the server.
  if (url.pathname.startsWith("/cal/")) return;
  if (url.pathname.startsWith("/assets/") || STATIC.includes(url.pathname)) event.respondWith(cacheFirst(req));
  else if (req.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html") event.respondWith(networkFirst(event));
});
