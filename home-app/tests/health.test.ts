import { describe, expect, it } from "vitest";
import { handleApi, handleIngest } from "../worker/api";
import { parseHealth, parseNumber, parseTime } from "../worker/health/parse";
// @ts-expect-error plain JS build script
import { METRICS, plist, syncShortcut, workoutShortcut } from "../scripts/make-shortcut.mjs";
import { makeHome } from "./helpers";

const TZ = "America/Toronto";
const NOW = Date.parse("2027-06-01T12:00:00Z");
const parse = (b: unknown) => parseHealth(b, NOW, TZ);

async function setup() {
  const h = makeHome({});
  const token = (await h.confirmed({ type: "health.device.add", name: "iPhone" })) as string;
  const post = (body: unknown, t: string | null = token, method = "POST") =>
    handleIngest(new Request("https://home.example.com/ingest/health", {
      method, headers: t ? { "x-health-token": t } : {}, body: method === "POST" ? JSON.stringify(body) : undefined,
    }), h.home, h.store, h.clock.now);
  return { ...h, token, post, read: () => h.home.health!.state() };
}

describe("health parsing", () => {
  it("reads numbers the way Shortcuts writes them", () => {
    expect(parseNumber("8,412")).toBe(8412);
    expect(parseNumber("5,4")).toBe(5.4);
    expect(parseNumber("72.5 kg")).toBe(72.5);
    expect(parseNumber("n/a")).toBeNull();
    expect(parseTime("2027-05-31T23:30:00-04:00", TZ)?.date).toBe("2027-05-31");
    expect(parseTime("2027-02-30", TZ)).toBeNull();
    expect(parseTime("May 31, 2027 at 11:30\u202fPM", TZ)).toEqual(parseTime("2027-05-31T23:30:00", TZ));
    expect(parseTime("Monday, 31 May 2027 at 12:05 a.m.", TZ)).toEqual(parseTime("2027-05-31T00:05:00", TZ));
    expect(parseTime("Sept 3, 2026", TZ)?.date).toBe("2026-09-03");
    expect(parseTime("yesterday", TZ)).toBeNull();
  });

  it("accepts simple daily totals and ignores blanks", () => {
    const p = parse({ steps: "9,120", distance_mi: "2", sleep_hours: "7.5", weight_kg: "", resting_hr: "0", avg_hr: 900 });
    expect(p.days.get("2027-06-01")).toEqual({ steps: 9120, distance_km: 3.22, sleep_min: 450 });
    expect(p.skipped).toEqual(["avg_hr: value out of range"]);
  });

  it("files an occasional reading under its own date", () => {
    expect(parse({ weight_kg: 80, weight_date: "2027-05-20" }).days.get("2027-05-20")).toEqual({ weight_kg: 80 });
  });

  it("aggregates samples and drops the partial first day", () => {
    const p = parse({
      sent_at: "2027-06-01", window_days: "3",
      steps_samples: "2027-05-29T00:00:00-04:00|100|count\n2027-05-30T00:00:00-04:00|5,000|count\n2027-06-01T00:00:00-04:00|700|count",
      hr_samples: "2027-06-01T07:00:00-04:00|60|count/min\n2027-06-01T07:10:00-04:00|80|count/min",
      weight_samples: "2027-06-01T07:10:00-04:00|176|lb\n2027-06-01T06:00:00-04:00|200|lb",
    });
    expect(p.days.has("2027-05-29")).toBe(false);
    expect(p.days.get("2027-05-30")).toEqual({ steps: 5000 });
    expect(p.days.get("2027-06-01")).toEqual({ steps: 700, avg_hr: 70, weight_kg: 79.8 });
  });

  it("refuses samples of the wrong type", () => {
    const p = parse({ energy_samples: "2027-06-01T00:00:00-04:00|500||Steps" });
    expect(p.days.size).toBe(0);
  });

  it("merges overlapping sleep into the wake-up day", () => {
    const p = parse({
      sleep_samples: [
        "2027-05-31T22:30:00-04:00|2027-06-01T07:00:00-04:00|In Bed",
        "2027-05-31T23:00:00-04:00|2027-06-01T03:00:00-04:00|Core",
        "2027-06-01T02:00:00-04:00|2027-06-01T06:00:00-04:00|Asleep",
        "2027-06-01T06:00:00-04:00|2027-06-01T06:30:00-04:00|Awake",
        "2027-05-29T23:00:00-04:00|2027-05-30T06:00:00-04:00|In Bed",
      ].join("\n"),
    });
    expect(p.days.get("2027-06-01")).toEqual({ sleep_min: 420 });
    expect(p.days.get("2027-05-30")).toEqual({ sleep_min: 420 });
  });
});

describe("health ingestion", () => {
  it("is write-only and needs a valid device token", async () => {
    const { post, read } = await setup();
    expect((await post({ steps: 1 }, null)).status).toBe(401);
    expect((await post({ steps: 1 }, `hh_${"a".repeat(43)}`)).status).toBe(401);
    expect((await post(null, undefined, "GET")).status).toBe(405);
    const res = await post({ steps: 4321 });
    expect(await res.json()).toEqual({ ok: true, days: 1, workouts: 0, skipped: [] });
    expect((await read()).days[0].steps).toBe(4321);
  });

  it("keeps one row per date and merges partial uploads", async () => {
    const { post, read } = await setup();
    await post({ date: "2027-05-31", steps: 1000, workouts: [{ type: "Run", minutes: 30 }] });
    await post({ date: "2027-05-31", steps: 2500, workouts: [{ type: "Run", minutes: 30 }] });
    await post({ days: [{ date: "2027-05-31", active_kcal: 300 }] });
    const s = await read();
    expect(s.days).toHaveLength(1);
    expect(s.days[0]).toMatchObject({ steps: 2500, active_kcal: 300, sleep_min: null });
    expect(s.workouts).toHaveLength(1);
  });

  it("stores only a hash, never returns the token again, and honours revocation", async () => {
    const { post, read, token, deps, confirmed, store } = await setup();
    await post({ steps: 1234 });
    const s = await read();
    expect(JSON.stringify(s)).not.toContain(token);
    expect(JSON.stringify(await deps.healthDb.all("SELECT * FROM health_devices"))).not.toContain(token);
    expect(JSON.stringify(store.auditLog())).not.toMatch(/1234|hh_/);
    await confirmed({ type: "health.device.revoke", id: s.devices[0].id });
    expect((await post({ steps: 1 })).status).toBe(401);
  });

  it("does not accept the upload token on the read API", async () => {
    const { home, store, token } = await setup();
    const res = await handleApi(new Request("https://home.example.com/api/action", { method: "POST", headers: { "x-health-token": token }, body: "{}" }), "me", home, store, []);
    expect(res.status).toBe(403);
  });

  it("rejects empty uploads and explains why", async () => {
    const { post } = await setup();
    const res = await post({ steps: "lots" });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("steps: not a number");
  });

  it("logs and deletes manual workouts and clears data", async () => {
    const { home, read, confirmed, post } = await setup();
    await home.act("me", { type: "health.workout", date: "2027-06-01", workout: "Walk", minutes: 20 });
    const [w] = (await read()).workouts;
    expect(w).toMatchObject({ type: "Walk", minutes: 20, manual: true });
    await home.act("me", { type: "health.workout.delete", id: w.id });
    await post({ steps: 10 });
    await confirmed({ type: "health.clear" });
    expect(await read()).toMatchObject({ days: [], workouts: [] });
  });

  it("keeps demo data out of the real database", async () => {
    const { home, deps } = makeHome({ DEMO_MODE: "true" });
    const s = await home.health!.state();
    expect(s.days).toHaveLength(60);
    expect(s.workouts.length).toBeGreaterThan(10);
    expect(await deps.healthDb.all("SELECT name FROM sqlite_master WHERE name LIKE 'health%'")).toEqual([]);
  });
});

describe("shortcut generator", () => {
  const url = "https://home.example.com/ingest/health";
  type Flow = { WFWorkflowActions: { WFWorkflowActionIdentifier: string; WFWorkflowActionParameters: any }[] };
  const posts = (f: Flow) => f.WFWorkflowActions.filter((a) => a.WFWorkflowActionIdentifier.endsWith("downloadurl")).map((a) => a.WFWorkflowActionParameters);

  it("sends fields the server understands, with no embedded token", () => {
    const flow: Flow = syncShortcut({ url, metrics: Object.keys(METRICS), days: 30 });
    const sample: Record<string, string> = { steps: "100", distance: "2", energy: "300", exercise: "20", weight: "80", resting: "60", heart: "70" };
    posts(flow).forEach((p, i) => {
      const key = Object.keys(METRICS)[i];
      const body: Record<string, string> = {};
      for (const f of p.WFJSONValues.Value.WFDictionaryFieldValueItems) {
        const k = f.WFKey.Value.string;
        body[k] = k === "sent_at" ? "2027-06-01" : k === "window_days" ? f.WFValue.Value.string
          : key === "sleep" ? "2027-05-31T23:00:00-04:00|2027-06-01T06:00:00-04:00|Asleep"
          : `2027-06-01T00:00:00-04:00|${sample[key]}|${METRICS[key].unit ?? "count"}`;
      }
      expect(parse(body).days.size, key).toBe(1);
    });
    expect(plist(flow)).not.toContain("hh_");
  });

  it("builds a workout shortcut the server accepts", () => {
    const [p] = posts(workoutShortcut({ url }));
    const line = p.WFJSONValues.Value.WFDictionaryFieldValueItems[1].WFValue.Value.string as string;
    const filled = ["Run", "25", "2027-06-01T07:00:00-04:00"].reduce((s, v) => s.replace("\uFFFC", v), line);
    expect(parse({ workouts: filled }).workouts[0]).toMatchObject({ type: "Run", minutes: 25, date: "2027-06-01" });
  });
});
