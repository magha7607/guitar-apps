export const GAME_URL = "https://torontodreams.murtazaagha.com/";
export const SHARE_DATA = { title: "Toronto Dreams", text: "Come play Toronto Dreams, a 3D city adventure!", url: GAME_URL };

type Nav = { share?: (d: ShareData) => Promise<void>; clipboard?: { writeText: (t: string) => Promise<void> } };

/** Shares only the public game link. */
export async function shareGame(nav: Nav = navigator): Promise<"shared" | "copied" | "cancelled" | "manual"> {
  if (nav.share) {
    try {
      await nav.share({ ...SHARE_DATA });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
    }
  }
  try {
    if (nav.clipboard) {
      await nav.clipboard.writeText(GAME_URL);
      return "copied";
    }
  } catch { /* fall through */ }
  return "manual";
}
