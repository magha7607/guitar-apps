import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function setup(pageVersion: string, workerVersion: string) {
  const worker = {
    state: "installed",
    messages: [] as string[],
    postMessage(data: { type: string }, ports?: MessagePort[]) {
      this.messages.push(data.type);
      if (data.type === "GET_VERSION") ports?.[0].postMessage({ version: workerVersion });
    },
  };
  const handlers: Record<string, () => void> = {};
  const reload = vi.fn();
  const reg = { waiting: worker, installing: null, addEventListener: () => undefined, update: () => Promise.resolve() };
  vi.stubGlobal("window", { setTimeout, clearTimeout, setInterval: () => 0, addEventListener: () => undefined });
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("document", { readyState: "complete", querySelector: () => ({ getAttribute: () => pageVersion }), addEventListener: () => undefined });
  vi.stubGlobal("navigator", {
    onLine: true,
    serviceWorker: { controller: {}, register: () => Promise.resolve(reg), addEventListener: (type: string, fn: () => void) => { handlers[type] = fn; } },
  });
  const update = await import("../src/pwa/update");
  const seen: boolean[] = [];
  update.onUpdateReady((ready) => seen.push(ready));
  update.registerServiceWorker();
  await vi.waitFor(() => expect(worker.messages).toContain("GET_VERSION"));
  await new Promise((r) => setTimeout(r, 50));
  return { worker, handlers, reload, seen, update };
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("update flow", () => {
  it("activates silently when the page already runs the new build", async () => {
    const t = await setup("v2", "v2");
    expect(t.worker.messages).toContain("SKIP_WAITING");
    expect(t.seen).not.toContain(true);
    t.handlers.controllerchange();
    expect(t.reload).not.toHaveBeenCalled();
  });

  it("asks first when the page is older, then reloads once", async () => {
    const t = await setup("v1", "v2");
    expect(t.seen).toContain(true);
    expect(t.worker.messages).not.toContain("SKIP_WAITING");
    vi.stubGlobal("window", { setTimeout: () => 0 });
    t.update.applyUpdate();
    expect(t.worker.messages).toContain("SKIP_WAITING");
    t.handlers.controllerchange();
    t.handlers.controllerchange();
    expect(t.reload).toHaveBeenCalledTimes(1);
  });

  it("reloads directly when another tab already applied the update", async () => {
    const t = await setup("v1", "v2");
    t.worker.state = "activated";
    t.update.applyUpdate();
    expect(t.reload).toHaveBeenCalledTimes(1);
  });
});
