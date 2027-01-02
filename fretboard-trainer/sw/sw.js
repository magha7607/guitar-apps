/* Service worker template. The build fills in VERSION and PRECACHE. */
const VERSION = "__SW_VERSION__";
const PRECACHE = ["__SW_PRECACHE__"];

const PREFIX = "fretboard-studio-";
const CACHE = `${PREFIX}build-${VERSION}`;
const SHELL = "/";
const NAV_TIMEOUT_MS = 3500;
const isLegacy = (key) => /^fretboard-studio-v\d+$/.test(key);

/** A redirected response cannot answer a navigation, so store a clean copy. */
async function clean(res) {
  if (!res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

function isHtml(res) {
  return (res.headers.get("content-type") || "").includes("text/html");
}

/** Hosts with an SPA fallback answer missing files with index.html and status 200. */
function usable(path, res) {
  if (!res || !res.ok) return false;
  return path === SHELL ? isHtml(res) : !isHtml(res);
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [SHELL, ...PRECACHE].map(async (path) => {
      const res = await fetch(new Request(path, { cache: "reload" }));
      if (!usable(path, res)) throw new Error(`Could not precache ${path}`);
      await cache.put(path, await clean(res));
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        await precache();
      } catch (error) {
        await caches.delete(CACHE);
        throw error;
      }
      const keys = await caches.keys();
      // Pages from the old worker cannot show an update prompt, so take over at once.
      if (keys.some(isLegacy)) await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      const migrated = keys.some(isLegacy);
      // Keep the newest older build so a tab still running it can load its files.
      const previous = keys.filter((key) => !isLegacy(key)).pop();
      await Promise.all(keys.filter((key) => key !== previous).map((key) => caches.delete(key)));
      await self.clients.claim();
      if (migrated) {
        const windows = await self.clients.matchAll({ type: "window" });
        // Not awaited: navigation waits for activation to finish.
        windows.forEach((client) => {
          if (client.navigate) client.navigate(client.url).catch(() => undefined);
        });
      }
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "GET_VERSION" && event.ports && event.ports[0]) event.ports[0].postMessage({ version: VERSION });
});

async function fromCache(path) {
  const cache = await caches.open(CACHE);
  // Module scripts send an Origin header, so a Vary header must not hide a precached file.
  return cache.match(path, { ignoreVary: true });
}

async function navigate(req) {
  const cached = await fromCache(SHELL);
  const network = fetch(req).then(async (res) => {
    if (!usable(SHELL, res)) throw new Error("Bad navigation response");
    return res;
  });
  if (!cached) return network.catch(() => fetch(req));
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(cached), NAV_TIMEOUT_MS);
  });
  try {
    return await Promise.race([network.catch(() => cached), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function asset(req, path) {
  const hit = await fromCache(path);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (usable(path, res) && res.status === 200 && !res.redirected) {
      const cache = await caches.open(CACHE);
      await cache.put(path, res.clone());
    } else if (!usable(path, res)) {
      const older = await caches.match(path, { ignoreVary: true });
      if (older) return older;
    }
    return res;
  } catch (error) {
    const older = await caches.match(path, { ignoreVary: true });
    if (older) return older;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === "/sw.js") return;
  if (req.mode === "navigate") {
    if (url.pathname === "/" || url.pathname === "/index.html" || !/\.[a-z0-9]+$/i.test(url.pathname)) {
      event.respondWith(navigate(req));
    }
    return;
  }
  event.respondWith(asset(req, url.pathname));
});
