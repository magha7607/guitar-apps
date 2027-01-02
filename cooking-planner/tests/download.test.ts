// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CALENDAR_PING } from "../src/lib/calendarLink";
import { calendarServerReady, canHandOffToSafari, downloadIcs, icsDelivery, safariHandoffUrl, shareIcs, webcalUrl } from "../src/lib/download";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36";
const ios = (userAgent = IPHONE, standalone = false) => ({ userAgent, maxTouchPoints: 5, standalone });

describe("calendar file delivery", () => {
  it("picks the right path per platform", () => {
    expect(icsDelivery(ios())).toBe("safari");
    expect(icsDelivery(ios(IPHONE, true))).toBe("handoff");
    expect(icsDelivery(ios(IPHONE.replace("Version/18.0", "CriOS/130")))).toBe("handoff");
    expect(icsDelivery(ios(MAC))).toBe("safari");
    expect(icsDelivery({ userAgent: MAC, maxTouchPoints: 0, standalone: false })).toBe("download");
    expect(icsDelivery({ userAgent: ANDROID, maxTouchPoints: 5, standalone: true })).toBe("download");
  });

  it("builds hand-off links", () => {
    const url = "https://example.com/cal/a.ics?d=x";
    expect(canHandOffToSafari(ios(), url)).toBe(true);
    expect(canHandOffToSafari(ios(MAC), url)).toBe(true);
    expect(canHandOffToSafari(ios(IPHONE.replace("18_0", "16_4")), url)).toBe(false);
    expect(canHandOffToSafari(ios(), "http://localhost/")).toBe(false);
    expect(safariHandoffUrl(url)).toBe("x-safari-https://example.com/cal/a.ics?d=x");
    expect(webcalUrl(url)).toBe("webcal://example.com/cal/a.ics?d=x&sub=1");
  });

  let clicked: HTMLAnchorElement[];
  let blobs: Blob[];
  beforeEach(() => {
    clicked = [];
    blobs = [];
    URL.createObjectURL = (b) => { blobs.push(b as Blob); return "blob:test"; };
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this); });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("detects whether the host serves calendar links", async () => {
    vi.stubGlobal("fetch", async () => new Response(CALENDAR_PING));
    expect(await calendarServerReady()).toBe(true);
    vi.stubGlobal("fetch", async () => new Response("<!doctype html>"));
    expect(await calendarServerReady()).toBe(false);
    vi.stubGlobal("fetch", async () => { throw new Error("offline"); });
    expect(await calendarServerReady()).toBe(false);
  });

  it("downloads and keeps the blob alive", () => {
    vi.useFakeTimers();
    downloadIcs("a.ics", "BEGIN:VCALENDAR");
    expect(clicked[0]!.download).toBe("a.ics");
    expect(blobs[0]!.type).toContain("text/calendar");
    vi.advanceTimersByTime(5000);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("shares a calendar file and never falls through to a download", async () => {
    const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new DOMException("no", "AbortError")).mockRejectedValueOnce(new Error("boom"));
    vi.stubGlobal("navigator", { share, canShare: () => true });
    expect(await shareIcs("a.ics", "x")).toBe("shared");
    expect((share.mock.calls[0]![0] as ShareData).files![0]!.type).toBe("text/calendar");
    expect(await shareIcs("a.ics", "x")).toBe("cancelled");
    expect(await shareIcs("a.ics", "x")).toBe("unavailable");
    vi.stubGlobal("navigator", { share, canShare: (d: ShareData) => d.files![0]!.type === "text/plain" });
    expect(await shareIcs("a.ics", "x")).toBe("unavailable");
    expect(clicked).toHaveLength(0);
  });
});
