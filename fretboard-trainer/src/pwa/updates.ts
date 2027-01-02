
type Env = {
  container: ServiceWorkerContainer;
  reload: () => void;
  doc: Document;
  win: Window;
  onReady: (apply: () => void) => void;
};

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and reports when a new version is waiting.
 * The page reloads only after the player accepts the update.
 */
export async function registerUpdates({ container, reload, doc, win, onReady }: Env): Promise<void> {
  let hadController = Boolean(container.controller);
  let accepted = false;
  let reloading = false;
  const reloadOnce = () => {
    if (reloading) return;
    reloading = true;
    reload();
  };

  container.addEventListener("controllerchange", () => {
    if (accepted) reloadOnce();
    // Another tab applied the update; offer this tab a reload too.
    else if (hadController) onReady(reloadOnce);
    hadController = true;
  });

  let registration: ServiceWorkerRegistration;
  try {
    registration = await container.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    return;
  }
  // Some embedded browsers resolve without a registration.
  if (!registration) return;

  const offer = (worker: ServiceWorker | null) => {
    if (!worker || !container.controller) return;
    onReady(() => {
      accepted = true;
      if (worker.state === "activated" || worker.state === "redundant") reloadOnce();
      else {
        worker.postMessage({ type: "SKIP_WAITING" });
        win.setTimeout(reloadOnce, 4000);
      }
    });
  };

  const watch = (worker: ServiceWorker | null) => {
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") offer(worker);
    });
  };

  offer(registration.waiting);
  watch(registration.installing);
  registration.addEventListener("updatefound", () => watch(registration.installing));

  // Installed apps can stay open for days, so look again on return and hourly.
  const check = () => {
    if (doc.visibilityState === "visible") registration.update().catch(() => undefined);
  };
  doc.addEventListener("visibilitychange", check);
  win.addEventListener("online", check);
  win.setInterval(check, CHECK_EVERY_MS);
}

let pending: (() => void) | null = null;
const subscribers = new Set<() => void>();

export const updates = {
  subscribe(fn: () => void) {
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  },
  get: () => pending,
  set(apply: (() => void) | null) {
    pending = apply;
    subscribers.forEach((fn) => fn());
  },
};

export function startServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const run = () =>
    void registerUpdates({
      container: navigator.serviceWorker,
      reload: () => location.reload(),
      doc: document,
      win: window,
      onReady: (apply) => updates.set(apply),
    });
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
}
