import { describe, expect, it } from "vitest";
import { recipeById } from "../src/data/recipes";
import { CALENDAR_PING, calendarFilePath, calendarPagePath, decodeRequest, encodeRequest, mealRequest, planRequest, requestEvents } from "../src/lib/calendarLink";
import { aggregateGroceries } from "../src/lib/grocery";
import { cookingEvent, eventsForPlan } from "../src/lib/ics";
import { buildPlan } from "../src/lib/plan";
import { DEFAULT_PREFS, type DayPlan } from "../src/lib/types";
import worker, { handleCalendar } from "../src/worker";

const day: DayPlan = { date: "2027-01-04", weekday: 1, recipeId: "rajma", locked: false, cooked: false, servings: 2, extraServings: 2, sideId: "carrots" };
const get = (path: string, method = "GET") => handleCalendar(new Request(`https://example.com${path}`, { method }));
const pack = (v: unknown) => btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("calendar links", () => {
  it("rebuilds exactly the events the app shows", () => {
    const prefs = { ...DEFAULT_PREFS, workHomeTime: "19:30" };
    const plan = buildPlan(prefs, "2027-01-03", "2027-01-03").map((d, i) => ({ ...d, cooked: i === 2, ...(i === 1 ? { sideId: "peas" } : {}) }));
    const items = aggregateGroceries(plan);
    const pantry = Object.fromEntries(items.filter((i) => i.staple).map((i) => [i.key, true]));
    const starts = Object.fromEntries(plan.map((d) => [d.date, "19:20"]));
    const store = { id: "x", name: "Marché", address: "1 Main St" };
    const local = eventsForPlan(plan, prefs, "2027-01-03", items, store, starts, pantry);
    const link = calendarFilePath("week.ics", planRequest(plan, prefs, "2027-01-03", store, pantry, starts));
    expect(link.length).toBeLessThan(2000);
    expect(requestEvents(decodeRequest(new URL(link, "https://x").searchParams.get("d"))!)).toEqual(local);
    expect(requestEvents(decodeRequest(encodeRequest(mealRequest(day, "19:15")))!)).toEqual([cookingEvent(day, recipeById("rajma")!, "19:15")]);
  });

  it("rejects malformed links", () => {
    expect(decodeRequest(null)).toBeNull();
    expect(decodeRequest("!!!")).toBeNull();
    expect(decodeRequest("a".repeat(7000))).toBeNull();
    expect(decodeRequest(pack(null))).toBeNull();
    expect(decodeRequest(pack({ v: 1, d: [] }))).toBeNull();
    expect(decodeRequest(pack({ v: 1, d: [["2027-01-04", "nope", 2, 0, 0, "", "19:00"]] }))).toBeNull();
    expect(decodeRequest(pack({ v: 1, d: [["2027-01-04", "rajma", 999, 0, 0, "", "19:00"]] }))).toBeNull();
    expect(decodeRequest(pack({ v: 1, d: Array(50).fill(["2027-01-04", "rajma", 2, 0, 0, "", "19:00"]) }))).toBeNull();
  });
});

describe("calendar worker", () => {
  it("serves an inline calendar file", async () => {
    const path = calendarFilePath("cook-2027-01-04.ics", mealRequest(day, "19:15"));
    const res = get(path);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('inline; filename="cook-2027-01-04.ics"');
    const body = await res.text();
    expect(body).toContain("DTSTART;TZID=America/Toronto:20270104T191500");
    expect(body).not.toContain("X-WR-CALNAME");
    expect(await get(`${path}&sub=1`).text()).toContain("X-WR-CALNAME:Cook by Eight");
    expect(await get(path, "HEAD").text()).toBe("");
  });

  it("serves a hand-off page with escaped text", async () => {
    const req = planRequest([day], DEFAULT_PREFS, "2027-01-03", { id: "x", name: "<script>x</script>" }, {}, null);
    const html = await get(calendarPagePath("shop.ics", req)).text();
    expect(html).toContain('href="/cal/shop.ics?d=');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("download");
  });

  it("handles pings, bad requests, and other paths", async () => {
    expect(await get("/cal/ping").text()).toBe(CALENDAR_PING);
    expect(get("/cal/a.ics?d=bad").status).toBe(400);
    expect(get("/cal/ping", "POST").status).toBe(405);
    const env = { ASSETS: { fetch: async () => new Response("asset") } };
    expect(await (await worker.fetch(new Request("https://example.com/"), env)).text()).toBe("asset");
  });
});
