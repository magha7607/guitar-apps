const CACHE = "fret-path-v2";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png"];
const MAX_ENTRIES = 60;

// Only plain same-origin successes are stored, never errors or sign-in redirects.
const cacheable = (response) => response.ok && response.type === "basic" && !response.redirected;

async function store(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  const extra = keys.filter((key) => !SHELL.includes(new URL(key.url).pathname));
  await Promise.all(extra.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((key) => cache.delete(key)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all(
      SHELL.map((path) =>
        fetch(path)
          .then((response) => (cacheable(response) ? store(path, response) : undefined))
          .catch(() => undefined),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith("fret-path-") && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (cacheable(response)) event.waitUntil(store(request, response.clone()).catch(() => undefined));
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === "navigate") {
          const shell = await caches.match("/");
          if (shell) return shell;
        }
        return Response.error();
      }),
  );
});
