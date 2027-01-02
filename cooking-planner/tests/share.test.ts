// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { recipeById } from "../src/data/recipes";
import { icsPlatform, shareIcs, shareOrCopy } from "../src/lib/download";
import { parseRoute, routeHash } from "../src/lib/route";
import { SITE_URL, adoptMenu, decodeMenu, encodeMenu, menuShare, recipeShare, routeFromShareQuery, shareOrigin } from "../src/lib/share";
import type { DayPlan } from "../src/lib/types";

const plan: DayPlan[] = [
  { date: "2027-01-03", weekday: 0, recipeId: "rajma", locked: true, cooked: true, servings: 2, batchCook: true },
  { date: "2027-01-04", weekday: 1, recipeId: "rajma", locked: false, cooked: false, servings: 2, leftoverFrom: "2027-01-03" },
  { date: "2027-01-06", weekday: 3, recipeId: "keema-matar", locked: false, cooked: false, servings: 2 },
];

function stub(name: string, value: unknown) {
  Object.defineProperty(navigator, name, { value, configurable: true });
}
afterEach(() => { for (const k of ["share", "canShare", "clipboard"]) stub(k, undefined); });

describe("share links", () => {
  it("round-trips a recipe and its servings", () => {
    const { url } = recipeShare(recipeById("rajma")!, 4, SITE_URL);
    expect(url.startsWith(`${SITE_URL}/?recipe=rajma`)).toBe(true);
    expect(parseRoute(routeFromShareQuery(new URL(url).search)!)).toMatchObject({ dest: "recipes", id: "rajma", servings: 4, shared: true });
  });

  it("round-trips a menu without personal flags", () => {
    const route = parseRoute(routeFromShareQuery(new URL(menuShare(plan, SITE_URL).url).search)!);
    expect(route.dest).toBe("menu");
    const menu = decodeMenu(route.id!);
    expect(menu.map((d) => [d.date, d.recipeId, d.leftoverFrom])).toEqual(plan.map((d) => [d.date, d.recipeId, d.leftoverFrom]));
    expect(menu[0]).toMatchObject({ locked: false, cooked: false, batchCook: true });
  });

  it("ignores broken or hostile input", () => {
    expect(decodeMenu("garbage")).toEqual([]);
    expect(decodeMenu("20271340~0.rajma")).toEqual([]);
    expect(decodeMenu("20270104~0.nope~1.<script>~2.rajma.l")).toMatchObject([{ recipeId: "rajma", date: "2027-01-06" }]);
    expect(decodeMenu("20270104~2.rajma.l")[0]!.leftoverFrom).toBeUndefined();
    expect(encodeMenu([])).toBe("");
    expect(routeFromShareQuery("?theme=light")).toBeNull();
    expect(parseRoute(routeFromShareQuery("?recipe=rajma&servings=999")!).servings).toBeNull();
    expect(parseRoute("#/recipes/%E0%A4%A").dest).toBe("recipes");
  });

  it("moves an old shared menu forward by whole weeks", () => {
    const moved = adoptMenu(decodeMenu(encodeMenu(plan)), "2027-01-05", 3);
    expect(moved[0]).toMatchObject({ date: "2027-01-10", weekday: 0, servings: 3 });
    expect(moved[1]!.leftoverFrom).toBe("2027-01-10");
  });

  it("never shares a localhost link", () => {
    expect(shareOrigin("http://localhost:5173")).toBe(SITE_URL);
    expect(shareOrigin("https://cook.pages.dev")).toBe("https://cook.pages.dev");
  });

  it("parses routes", () => {
    expect(parseRoute(routeHash("cook", "rajma", { servings: 3, date: "2027-01-04" }))).toMatchObject({ dest: "cook", id: "rajma", servings: 3, date: "2027-01-04" });
    expect(parseRoute("#/recipe/rajma")).toMatchObject({ dest: "recipes", id: "rajma" });
    expect(parseRoute("#main").dest).toBe("tonight");
  });
});

describe("sharing", () => {
  const data = { title: "t", text: "x", url: "https://example.com/" };

  it("uses the native share sheet", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stub("share", share);
    expect(await shareOrCopy(data)).toBe("shared");
    expect(share).toHaveBeenCalledWith(data);
  });

  it("does nothing when the sheet is dismissed", async () => {
    const writeText = vi.fn();
    stub("share", vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "AbortError" })));
    stub("clipboard", { writeText });
    expect(await shareOrCopy(data)).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link when sharing is missing or fails", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stub("clipboard", { writeText });
    expect(await shareOrCopy(data, data.url)).toBe("copied");
    stub("share", vi.fn().mockRejectedValue(new Error("denied")));
    expect(await shareOrCopy(data, data.url)).toBe("copied");
    expect(writeText).toHaveBeenLastCalledWith(data.url);
  });
});

describe("calendar files on iOS", () => {
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const kind = (userAgent: string, standalone = false, maxTouchPoints = 5) => icsPlatform({ userAgent, standalone, maxTouchPoints });

  it("tells the environments apart", () => {
    expect(kind(safari)).toBe("ios-safari");
    expect(kind(safari, true)).toBe("ios-app");
    expect(kind(safari.replace("Version/18.0", "CriOS/130.0"))).toBe("ios-other");
    expect(kind("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15")).toBe("ios-safari");
    expect(kind("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", false, 0)).toBe("standard");
    expect(kind("Mozilla/5.0 (Linux; Android 15) Chrome/130 Mobile Safari/537.36")).toBe("standard");
  });

  it("shares the file alone", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stub("share", share);
    stub("canShare", () => true);
    expect(await shareIcs("a.ics", "BEGIN:VCALENDAR")).toBe("shared");
    expect(Object.keys(share.mock.calls[0]![0])).toEqual(["files"]);
    stub("canShare", () => false);
    expect(await shareIcs("a.ics", "x")).toBe("failed");
  });
});
