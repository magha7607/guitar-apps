const CACHE = "cook-by-eight-v2";
// Filled in by the build with the hashed JS, CSS, and font files.
const BUILD_ASSETS = self.__BUILD_ASSETS__ || [];
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  ...BUILD_ASSETS,
];

// Browsers refuse a redirected response for a navigation, so store a clean copy.
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

function cacheable(res) {
  return res && res.ok && res.type === "basic";
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(PRECACHE.map(async (path) => {
        const res = await fetch(new Request(path, { cache: "reload" }));
        if (!res.ok) throw new Error(`Could not cache ${path}`);
        await cache.put(path, await clean(res));
      })),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("cook-by-eight-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const path = new URL(req.url).pathname;
  const key = path === "/" || path === "/index.html" ? "/" : req;
  try {
    const res = await fetch(req);
    if (cacheable(res)) await cache.put(key, await clean(res.clone()));
    return res;
  } catch {
    return (await cache.match(key)) || (req.mode === "navigate" && (await cache.match("/"))) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  // Hashed file names are unique, so a Vary header must not hide a cached copy.
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  const html = (res.headers.get("content-type") || "").includes("text/html");
  if (cacheable(res) && !html) await cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(url.pathname.startsWith("/assets/") ? cacheFirst(req) : networkFirst(req));
});
