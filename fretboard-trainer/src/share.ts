export const APP_URL = "https://trainer.murtazaagha.com/";

export type SharePayload = { title: string; text: string; url: string };
export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

type ShareEnv = {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export function appShare(): SharePayload {
  return {
    title: "Fretboard Trainer",
    text: "Fretboard Trainer: learn the neck, tune up, and practice scales and rock licks. Free, no account.",
    url: APP_URL,
  };
}

export type Milestones = { streakDays: number; mastery: number; bestStreak: number; minutes: number; songsLearned: number };

/** Picks the most impressive milestone, or falls back to sharing the app. */
export function milestoneShare(m: Milestones): SharePayload {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  let line = "";
  if (m.streakDays >= 2) line = `I'm on a ${m.streakDays}-day guitar practice streak`;
  else if (m.songsLearned >= 1) line = `I've learned ${plural(m.songsLearned, "song")} on guitar`;
  else if (m.bestStreak >= 5) line = `I named ${m.bestStreak} fretboard notes in a row`;
  else if (m.mastery >= 5) line = `I've mastered ${m.mastery}% of the guitar fretboard`;
  else if (m.minutes >= 10) line = `I've put in ${m.minutes} minutes of guitar practice`;
  if (!line) return appShare();
  return { title: "My Fretboard Trainer progress", text: `${line} with Fretboard Trainer.`, url: APP_URL };
}

export function sessionShare(right: number, asked: number, mode: string): SharePayload {
  if (asked <= 0) return appShare();
  return { title: "My Fretboard Trainer session", text: `I scored ${right}/${asked} in ${mode} on Fretboard Trainer.`, url: APP_URL };
}

function legacyCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

export async function copyText(text: string, env: ShareEnv = navigator, fallback = legacyCopy): Promise<boolean> {
  try {
    if (env.clipboard) {
      await env.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Try the older path below.
  }
  return fallback(text);
}

/** Opens the system share sheet, or copies the message and link when sharing is unavailable. */
export async function shareOrCopy(payload: SharePayload, env: ShareEnv = navigator, fallback = legacyCopy): Promise<ShareResult> {
  if (typeof env.share === "function" && (!env.canShare || env.canShare(payload))) {
    try {
      await env.share(payload);
      return "shared";
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      if (name === "AbortError" || name === "InvalidStateError") return "cancelled";
    }
  }
  return (await copyText(`${payload.text} ${payload.url}`, env, fallback)) ? "copied" : "failed";
}
