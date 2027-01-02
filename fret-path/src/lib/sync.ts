import { mergeProgress } from "./merge";
import { addXp, dailyXpFor, type Progress } from "./progress";

/** The body sent to the server. XP from an earlier day is never relabeled as today's. */
export function toPayload(progress: Progress, today: string): Progress {
  return { ...progress, dailyXp: dailyXpFor(progress, today), dailyDate: today };
}

/** Applies a change locally with the same rules the server uses. */
export function applyChange(progress: Progress, change: Partial<Progress>, gained: number, today: string): Progress {
  const next = addXp({ ...progress, ...change }, gained, today);
  return mergeProgress(progress, next, today);
}

export type SyncStatus = "idle" | "saving" | "error";

/**
 * Sends saves one at a time and folds queued changes into the latest snapshot,
 * so a slow response can never overwrite a newer answer.
 */
export function createSync(
  send: (payload: Progress) => Promise<Progress>,
  onChange: (progress: Progress, status: SyncStatus) => void,
  today: () => string,
) {
  let latest: Progress | null = null;
  let dirty = false;
  let running: Promise<boolean> | null = null;

  async function drain(): Promise<boolean> {
    while (dirty && latest) {
      dirty = false;
      const sent: Progress = latest;
      onChange(sent, "saving");
      try {
        const saved = await send(toPayload(sent, today()));
        if (dirty && latest) {
          // Keep newer local edits, and fold in anything another device added.
          latest = mergeProgress(saved, toPayload(latest, today()), today());
        } else {
          latest = saved;
        }
      } catch {
        dirty = true;
        running = null;
        onChange(latest, "error");
        return false;
      }
    }
    running = null;
    if (latest) onChange(latest, "idle");
    return true;
  }

  function flush(): Promise<boolean> {
    if (!running) running = Promise.resolve().then(drain);
    return running;
  }

  return {
    load(progress: Progress) {
      latest = progress;
      dirty = false;
      onChange(progress, "idle");
    },
    get: () => latest,
    update(change: (progress: Progress) => Progress): Promise<boolean> {
      if (!latest) return Promise.resolve(false);
      latest = change(latest);
      dirty = true;
      onChange(latest, "saving");
      return flush();
    },
    retry: flush,
    pending: () => dirty || running !== null,
  };
}
