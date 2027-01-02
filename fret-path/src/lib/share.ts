export const SITE_URL = "https://fret-path-14fd.apps.grok.bot";
export const SITE_TITLE = "Fret Path";
export const SITE_DESCRIPTION = "Short daily guitar lessons for fretboard notes, intervals, ear training and technique.";

export type SharePayload = { title: string; text: string; url: string };

/** Share links are always the bare app address, with no query string or user data. */
export function sharePayload(input: { streak?: number; lesson?: string; accuracy?: number | null; level?: number }): SharePayload {
  const days = input.streak && input.streak > 0 ? `${input.streak}-day practice streak` : "";
  let text: string;
  if (input.lesson) {
    const score = typeof input.accuracy === "number" ? ` with ${input.accuracy}% accuracy` : "";
    text = `I just finished "${input.lesson}" on Fret Path${score}.${days ? ` That's a ${days}.` : ""}`;
  } else if (days) {
    text = `I'm on a ${days} on Fret Path.`;
  } else if (input.level && input.level > 1) {
    text = `I reached level ${input.level} on Fret Path.`;
  } else {
    text = "I'm learning the guitar fretboard with Fret Path.";
  }
  return { title: SITE_TITLE, text, url: `${SITE_URL}/` };
}

type ShareNav = {
  share?: (data: SharePayload) => Promise<void>;
  canShare?: (data: SharePayload) => boolean;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

export type ShareResult = "shared" | "cancelled" | "copied" | "manual";

export async function share(payload: SharePayload, nav: ShareNav): Promise<ShareResult> {
  if (nav.share && (!nav.canShare || nav.canShare(payload))) {
    try {
      await nav.share(payload);
      return "shared";
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") return "cancelled";
    }
  }
  try {
    if (nav.clipboard) {
      await nav.clipboard.writeText(`${payload.text} ${payload.url}`);
      return "copied";
    }
  } catch {
    // Fall through to the manual copy field.
  }
  return "manual";
}
