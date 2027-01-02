// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { icsDelivery, shareOrDownloadIcs } from "../src/lib/download";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36";

describe("calendar file delivery", () => {
  it("picks the right path per platform", () => {
    expect(icsDelivery({ userAgent: IPHONE, maxTouchPoints: 5, standalone: false })).toBe("open");
    expect(icsDelivery({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true })).toBe("share");
    expect(icsDelivery({ userAgent: IPHONE.replace("Version/18.0", "CriOS/130"), maxTouchPoints: 5, standalone: false })).toBe("share");
    expect(icsDelivery({ userAgent: MAC, maxTouchPoints: 5, standalone: false })).toBe("open");
    expect(icsDelivery({ userAgent: MAC, maxTouchPoints: 0, standalone: false })).toBe("download");
    expect(icsDelivery({ userAgent: ANDROID, maxTouchPoints: 5, standalone: true })).toBe("download");
  });

  let clicked: HTMLAnchorElement[];
  let blobs: Blob[];
  beforeEach(() => {
    clicked = [];
    blobs = [];
    vi.useFakeTimers();
    URL.createObjectURL = (b) => { blobs.push(b as Blob); return "blob:test"; };
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this); });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("downloads in the same tab and keeps the blob alive", async () => {
    expect(await shareOrDownloadIcs("a.ics", "BEGIN:VCALENDAR", "open")).toBe("opened");
    expect(clicked[0]!.download).toBe("a.ics");
    expect(clicked[0]!.target).toBe("_self");
    expect(blobs[0]!.type).toContain("text/calendar");
    vi.advanceTimersByTime(5000);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("shares the file, falling back to text/plain when needed", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share, canShare: (d: ShareData) => d.files![0]!.type === "text/plain" });
    expect(await shareOrDownloadIcs("a.ics", "x", "share")).toBe("shared");
    expect((share.mock.calls[0]![0] as ShareData).files![0]!.name).toBe("a.ics");
    expect(clicked).toHaveLength(0);
  });

  it("stays quiet on cancel and downloads when sharing fails", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("no", "AbortError")).mockRejectedValueOnce(new Error("boom"));
    vi.stubGlobal("navigator", { share, canShare: () => true });
    expect(await shareOrDownloadIcs("a.ics", "x", "share")).toBe("cancelled");
    expect(clicked).toHaveLength(0);
    expect(await shareOrDownloadIcs("a.ics", "x", "share")).toBe("opened");
    expect(clicked).toHaveLength(1);
  });
});
