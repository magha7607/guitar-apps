export type IcsPlatform = "ios-safari" | "ios-app" | "ios-other" | "standard";

export interface PlatformInfo {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
}

export function detectPlatform(): PlatformInfo {
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone = nav.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
  return { userAgent: nav.userAgent, maxTouchPoints: nav.maxTouchPoints ?? 0, standalone };
}

export function icsPlatform({ userAgent, maxTouchPoints, standalone }: PlatformInfo): IcsPlatform {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!ios) return "standard";
  if (standalone) return "ios-app";
  if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram/.test(userAgent) || !/Safari/.test(userAgent)) return "ios-other";
  return "ios-safari";
}

/** iOS is picky about parameters on this type, so it stays bare. */
export function icsBlob(content: string): Blob {
  return new Blob([content], { type: "text/calendar" });
}

export function isAbort(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: string }).name === "AbortError";
}

export function downloadIcs(filename: string, content: string): void {
  const url = URL.createObjectURL(icsBlob(content));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari reads the blob after the user confirms, so keep it around.
  window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

export function shareableIcsFile(filename: string, content: string): File | null {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function" || typeof File === "undefined") return null;
  for (const type of ["text/calendar", "text/plain"]) {
    const file = new File([content], filename, { type });
    try {
      if (navigator.canShare({ files: [file] })) return file;
    } catch {
      /* try the next type */
    }
  }
  return null;
}

export async function shareIcs(filename: string, content: string): Promise<"shared" | "cancelled" | "failed"> {
  const file = shareableIcsFile(filename, content);
  if (!file) return "failed";
  try {
    // A title alongside the file makes iOS share an extra text item.
    await navigator.share({ files: [file] });
    return "shared";
  } catch (err) {
    return isAbort(err) ? "cancelled" : "failed";
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the selection fallback */
  }
  const previous = document.activeElement as HTMLElement | null;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  area.style.fontSize = "16px";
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
  previous?.focus?.({ preventScroll: true });
  return ok;
}

export type ShareResult = "shared" | "cancelled" | "copied" | "failed";

/** Native share sheet when available, otherwise copy `fallback` (or the text). */
export async function shareOrCopy(data: { title: string; text?: string; url?: string }, fallback?: string): Promise<ShareResult> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share(data);
      return "shared";
    } catch (err) {
      if (isAbort(err)) return "cancelled";
    }
  }
  return (await copyText(fallback ?? data.url ?? data.text ?? "")) ? "copied" : "failed";
}
