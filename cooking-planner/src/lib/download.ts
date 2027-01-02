import { CALENDAR_PING, CALENDAR_PREFIX } from "./calendarLink";

/**
 * download: a normal file download (desktop, Android).
 * safari: iOS Safari, which opens an inline .ics link in its Add to Calendar sheet.
 * handoff: the installed iOS app or another iOS browser, which need Safari or another route.
 */
export type IcsDelivery = "download" | "safari" | "handoff";
export type ShareResult = "shared" | "cancelled" | "unavailable";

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

export function icsDelivery(p: PlatformInfo): IcsDelivery {
  if (!isIOS(p)) return "download";
  if (p.standalone) return "handoff";
  const safari = /Safari/i.test(p.userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA|FBAN|FBAV|Instagram|DuckDuckGo|Ddg|YaBrowser|Line\//i.test(p.userAgent);
  return safari ? "safari" : "handoff";
}

/** iOS 16 and earlier do not open x-safari-https links. Unknown versions (iPad) are given a try. */
export function canHandOffToSafari(p: PlatformInfo, url: string): boolean {
  if (!url.startsWith("https://")) return false;
  const os = /OS (\d+)_\d+/.exec(p.userAgent);
  return !os || Number(os[1]) >= 17;
}

/** Opens in the Safari app and leaves the current app where it is. */
export function safariHandoffUrl(url: string): string {
  return url.replace(/^https:/, "x-safari-https:");
}

export function webcalUrl(url: string): string {
  return `${url.replace(/^https?:/, "webcal:")}&sub=1`;
}

/** True when this host runs the calendar worker. Static-only hosts and offline use fall back. */
export async function calendarServerReady(): Promise<boolean> {
  try {
    const res = await fetch(`${CALENDAR_PREFIX}ping`, { cache: "no-store" });
    return res.ok && (await res.text()) === CALENDAR_PING;
  } catch {
    return false;
  }
}

export function isAbort(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { name?: string }).name === "AbortError";
}

export function downloadIcs(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari reads the blob after the click returns, so keep it alive for a while.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function shareableFile(filename: string, content: string): File | null {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function" || typeof File !== "function") return null;
  try {
    const file = new File([content], filename, { type: "text/calendar" });
    return navigator.canShare({ files: [file] }) ? file : null;
  } catch {
    return null;
  }
}

export function canShareIcs(): boolean {
  return shareableFile("test.ics", "BEGIN:VCALENDAR") !== null;
}

/** Never falls through to a download, which can trap an installed iOS app. */
export async function shareIcs(filename: string, content: string): Promise<ShareResult> {
  const file = shareableFile(filename, content);
  if (!file) return "unavailable";
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (err) {
    return isAbort(err) ? "cancelled" : "unavailable";
  }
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
    (document.querySelector("dialog[open]") ?? document.body).appendChild(area);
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
