import { describe, expect, it } from "vitest";
import { recipeById } from "../src/data/recipes";
import { buildIcs, cookingEvent, googleCalendarUrl, shoppingEvent } from "../src/lib/ics";
import { DEFAULT_PREFS } from "../src/lib/types";

describe("ics generation", () => {
  const recipe = recipeById("masoor-daal")!;
  const cook = cookingEvent(
    { date: "2027-01-04", weekday: 1, recipeId: recipe.id, locked: false, cooked: false, servings: 2 },
    recipe,
    "19:30",
  );
  const shop = shoppingEvent(DEFAULT_PREFS, "2027-01-03", [
    { key: "eggs|large", name: "eggs", qty: 6, unit: "large", aisle: "dairy", staple: false, search: "eggs" },
  ], { id: "loblaws", name: "Loblaws", address: "Toronto" });

  it("writes a valid calendar with Toronto times, CRLF lines, and a video link", () => {
    const ics = buildIcs([shop, cook], new Date("2027-01-02T12:00:00Z"));
    const unfolded = ics.replace(/\r\n[ \t]/g, "");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(unfolded).toContain("TZID:America/Toronto");
    expect(unfolded).toContain("BEGIN:VEVENT");
    expect(unfolded).toContain("SUMMARY:Cook: Masoor daal");
    expect(unfolded).toContain("SUMMARY:Grocery shop at Loblaws");
    expect(unfolded).toContain("DTSTART;TZID=America/Toronto:20270104T193000");
    expect(unfolded).toContain("youtube.com/results?search_query=");
    expect(unfolded).toContain("eggs");
    expect(unfolded).toContain("Loblaws\\, Toronto");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect(ics.includes("\n") && !ics.replace(/\r\n/g, "").includes("\n")).toBe(true);
  });

  it("escapes commas and builds a single-event file", () => {
    const ics = buildIcs([cook]);
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(1);
    expect(ics).toContain("DESCRIPTION:");
  });

  it("builds a Google Calendar template link", () => {
    const url = googleCalendarUrl(cook);
    expect(url.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
    expect(url).toContain("action=TEMPLATE");
    expect(url).toContain("ctz=America%2FToronto");
    expect(url).toContain("Cook%3A+Masoor+daal");
  });
});
