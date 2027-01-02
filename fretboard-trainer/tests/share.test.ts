import { describe, expect, it, vi } from "vitest";
import { APP_URL, appShare, copyText, milestoneShare, sessionShare, shareOrCopy } from "../src/share";

const payload = appShare();
const fail = (name: string) => vi.fn(async () => { throw Object.assign(new Error(name), { name }); });
const clip = () => ({ writeText: vi.fn(async (_t: string) => undefined) });

describe("shareOrCopy", () => {
  it("uses the Web Share API when available", async () => {
    const share = vi.fn(async () => undefined);
    const clipboard = clip();
    expect(await shareOrCopy(payload, { share, canShare: () => true, clipboard })).toBe("shared");
    expect(share).toHaveBeenCalledWith(payload);
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it("treats dismissal as a cancellation and copies nothing", async () => {
    const clipboard = clip();
    expect(await shareOrCopy(payload, { share: fail("AbortError"), clipboard })).toBe("cancelled");
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });

  it("copies the message and link without Web Share", async () => {
    const clipboard = clip();
    expect(await shareOrCopy(payload, { clipboard })).toBe("copied");
    expect(clipboard.writeText).toHaveBeenCalledWith(`${payload.text} ${APP_URL}`);
  });

  it("falls back to copying when sharing is refused or unsupported", async () => {
    expect(await shareOrCopy(payload, { share: fail("NotAllowedError"), clipboard: clip() })).toBe("copied");
    const share = vi.fn(async () => undefined);
    expect(await shareOrCopy(payload, { share, canShare: () => false, clipboard: clip() })).toBe("copied");
    expect(share).not.toHaveBeenCalled();
  });

  it("tries the legacy copy and reports failure", async () => {
    const legacy = vi.fn(() => true);
    expect(await copyText("x", { clipboard: { writeText: fail("NotAllowedError") } }, legacy)).toBe(true);
    expect(legacy).toHaveBeenCalledWith("x");
    expect(await shareOrCopy(payload, {}, () => false)).toBe("failed");
  });
});

describe("share messages", () => {
  const none = { streakDays: 0, mastery: 0, bestStreak: 0, minutes: 0, songsLearned: 0 };
  it("picks a milestone or shares the app", () => {
    expect(milestoneShare(none)).toEqual(appShare());
    expect(milestoneShare({ ...none, streakDays: 5, songsLearned: 2 }).text).toContain("5-day");
    expect(milestoneShare({ ...none, songsLearned: 1 }).text).toContain("1 song on");
    expect(milestoneShare({ ...none, bestStreak: 9 }).text).toContain("9 fretboard notes");
    expect(milestoneShare({ ...none, mastery: 20 }).text).toContain("20%");
    expect(milestoneShare({ ...none, minutes: 45 }).text).toContain("45 minutes");
  });
  it("describes a session", () => {
    expect(sessionShare(8, 10, "Intervals").text).toBe("I scored 8/10 in Intervals on Fretboard Trainer.");
    expect(sessionShare(0, 0, "Intervals")).toEqual(appShare());
  });
});
