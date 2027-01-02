import type { Progress } from "./progress";

export type SyncStatus = "idle" | "saving" | "error";

/**
 * Sends snapshots one at a time. Only the newest pending snapshot is kept, and a
 * server reply is applied only when nothing newer is waiting.
 */
export function createSync(
  send: (progress: Progress) => Promise<Progress>,
  onSaved: (progress: Progress) => void,
  onStatus: (status: SyncStatus) => void,
) {
  let pending: Progress | null = null;
  let running: Promise<boolean> | null = null;

  async function run(): Promise<boolean> {
    onStatus("saving");
    while (pending) {
      const snapshot: Progress = pending;
      pending = null;
      try {
        const saved = await send(snapshot);
        if (!pending) onSaved(saved);
      } catch {
        pending ??= snapshot;
        onStatus("error");
        return false;
      }
    }
    onStatus("idle");
    return true;
  }

  function flush(): Promise<boolean> {
    if (running) return running;
    if (!pending) return Promise.resolve(true);
    running = run().then((ok) => {
      running = null;
      return ok && pending ? flush() : ok;
    });
    return running;
  }

  return {
    save(progress: Progress) {
      pending = progress;
      return flush();
    },
    retry: flush,
    hasPending: () => pending !== null || running !== null,
  };
}
