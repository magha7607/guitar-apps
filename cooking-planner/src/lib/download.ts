export type IcsDelivery = "download" | "open" | "share";
export type IcsResult = "downloaded" | "opened" | "shared" | "cancelled";

export interface PlatformInfo {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
}

export function currentPlatform(): PlatformInfo {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    standalone: nav.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches),
  };
}

export function isIOS(p: PlatformInfo): boolean {
  return /iPad|iPhone|iPod/i.test(p.userAgent) || (/Macintosh/i.test(p.userAgent) && p.maxTouchPoints > 1);
}

/**
 * iOS Safari hands a same-tab .ics to Calendar. Inside an installed iOS app a download can
 * replace the app with no way back, and other iOS browsers only save the file, so those use
 * the share sheet. Everywhere else a normal download is the dependable path.
 */
export function icsDelivery(p: PlatformInfo): IcsDelivery {
  if (!isIOS(p)) return "download";
  if (p.standalone) return "share";
  const safari = /Safari/i.test(p.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|FBAN|FBAV|Instagram/i.test(p.userAgent);
  return safari ? "open" : "share";
}

export function isAbort(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: string }).name === "AbortError";
}

function clickLink(content: string, filename: string, open: boolean): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  if (open) link.target = "_self";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari reads the blob after the click returns, so keep it alive for a while.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function shareableFile(filename: string, content: string): File | null {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function" || typeof File !== "function") return null;
  for (const type of ["text/calendar", "text/plain"]) {
    try {
      const file = new File([content], filename, { type });
      if (navigator.canShare({ files: [file] })) return file;
    } catch {
      /* try the next type */
    }
  }
  return null;
}

export async function shareOrDownloadIcs(filename: string, content: string, force?: IcsDelivery): Promise<IcsResult> {
  const mode = force ?? icsDelivery(currentPlatform());
  if (mode === "share") {
    const file = shareableFile(filename, content);
    if (file) {
      try {
        await navigator.share({ files: [file] });
        return "shared";
      } catch (err) {
        if (isAbort(err)) return "cancelled";
      }
    }
    clickLink(content, filename, true);
    return "opened";
  }
  clickLink(content, filename, mode === "open");
  return mode === "open" ? "opened" : "downloaded";
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previous = document.activeElement as HTMLElement | null;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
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
    previous?.focus?.();
    return ok;
  }
}
