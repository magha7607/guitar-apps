const CHECK_EVERY_MS = 60 * 60 * 1000;

type Listener = (ready: boolean) => void;

let waiting: ServiceWorker | null = null;
let applying = false;
const listeners = new Set<Listener>();

function announce(worker: ServiceWorker | null) {
  waiting = worker;
  listeners.forEach((fn) => fn(worker != null));
}

export function onUpdateReady(fn: Listener) {
  listeners.add(fn);
  fn(waiting != null);
  return () => {
    listeners.delete(fn);
  };
}

export function applyUpdate() {
  if (!waiting || waiting.state !== "installed") {
    location.reload();
    return;
  }
  applying = true;
  waiting.postMessage({ type: "SKIP_WAITING" });
  // Fallback in case the controller change never arrives.
  window.setTimeout(() => location.reload(), 3000);
}

export function pageVersion(doc: Document = document): string | null {
  return doc.querySelector('meta[name="app-version"]')?.getAttribute("content") ?? null;
}

function workerVersion(worker: ServiceWorker): Promise<string | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      resolve(typeof event.data?.version === "string" ? event.data.version : null);
    };
    worker.postMessage({ type: "GET_VERSION" }, [channel.port2]);
  });
}

async function offer(worker: ServiceWorker) {
  if (!navigator.serviceWorker.controller) return;
  const version = await workerVersion(worker);
  // The page already runs this build, so activate it without asking.
  if (version && version === pageVersion()) worker.postMessage({ type: "SKIP_WAITING" });
  else announce(worker);
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (applying && !reloading) {
      reloading = true;
      location.reload();
    } else if (waiting) {
      // Another tab applied the update. This tab still needs a reload.
      announce(waiting);
    }
  });

  const register = async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      if (reg.waiting) void offer(reg.waiting);
      const watch = (next: ServiceWorker | null) => {
        next?.addEventListener("statechange", () => {
          if (next.state === "installed" && reg.waiting) void offer(reg.waiting);
        });
      };
      watch(reg.installing);
      reg.addEventListener("updatefound", () => watch(reg.installing));
      const check = () => {
        if (navigator.onLine) void reg.update().catch(() => undefined);
      };
      window.setInterval(check, CHECK_EVERY_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
    } catch {
      // Offline support is optional. The app works without it.
    }
  };
  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });
}
