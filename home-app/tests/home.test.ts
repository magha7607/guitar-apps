import { describe, expect, it } from "vitest";
import { nextRun } from "../worker/schedule";
import { fakeFetch, makeHome } from "./helpers";

const demo = () => makeHome({ DEMO_MODE: "true" });

describe("home", () => {
  it("lists missing settings without calling anyone", async () => {
    const f = fakeFetch({});
    const s = await makeHome({}, f.fn).home.state("me");
    expect(s.services.ring).toMatchObject({ state: "setup", missing: ["RING_REFRESH_TOKEN"] });
    expect(s.garage).toBeNull();
    expect(f.calls).toHaveLength(0);
  });

  it("requires a single-use confirmation tied to the action", async () => {
    const { home, store, clock } = demo();
    const a = { type: "water.start", minutes: 5 };
    await expect(home.act("me", a)).rejects.toMatchObject({ status: 428 });
    await expect(home.act("me", { ...a, minutes: 50 }, home.confirm(a).token)).rejects.toMatchObject({ status: 428 });
    const old = home.confirm(a).token;
    clock.now += 120_000;
    await expect(home.act("me", a, old)).rejects.toMatchObject({ status: 428 });
    const t = home.confirm(a).token;
    await home.act("me", a, t);
    await expect(home.act("me", a, t)).rejects.toMatchObject({ status: 428 });
    expect(store.auditLog(2).map((e) => e.outcome)).toEqual(["denied", "ok"]);
  });

  it("stops water when the timer ends", async () => {
    const { home, confirmed, clock, alarm } = demo();
    await confirmed({ type: "water.start", minutes: 5 });
    expect(alarm.at).toBe(clock.now + 300_000);
    expect((await home.state("me")).water?.on).toBe(true);
    clock.now += 300_000;
    await home.tick();
    expect((await home.state("me")).water).toMatchObject({ on: false, endsAt: null, lastRunSeconds: 300 });
  });

  it("runs schedules once and skips very late ones", async () => {
    const { home, clock, alarm, store } = demo();
    await home.state("me");
    clock.now = alarm.at!;
    await home.tick();
    await home.tick();
    expect((await home.state("me")).water?.on).toBe(true);
    expect(store.auditLog().filter((e) => e.summary.startsWith("Started scheduled"))).toHaveLength(1);
    await home.act("me", { type: "water.stop" });
    clock.now = alarm.at! + 3600_000;
    await home.tick();
    expect((await home.state("me")).water?.on).toBe(false);
    expect(store.auditLog(1)[0].detail).toContain("late");
  });

  it("handles daylight saving in schedules", () => {
    const s = { time: "07:00", days: [0, 1, 2, 3, 4, 5, 6] };
    expect(new Date(nextRun(s, Date.parse("2027-01-10T00:00:00Z"), "America/Toronto")!).toISOString()).toBe("2027-01-10T12:00:00.000Z");
    expect(new Date(nextRun(s, Date.parse("2027-07-10T00:00:00Z"), "America/Toronto")!).toISOString()).toBe("2027-07-10T11:00:00.000Z");
  });

  it("moves the demo garage and resets", async () => {
    const { home, confirmed, clock } = demo();
    expect((await home.state("me")).services.garage.state).toBe("setup");
    await home.act("me", { type: "demo.garage", on: true });
    await confirmed({ type: "garage.open" });
    expect((await home.state("me")).garage?.state).toBe("opening");
    clock.now += 7000;
    expect((await home.state("me")).garage?.state).toBe("open");
    await home.act("me", { type: "demo.reset" });
    expect((await home.state("me")).garage).toBeNull();
  });

  it("retries a failed shut-off", async () => {
    let on = false;
    let fail = false;
    const ok = (result: unknown) => ({ success: true, result });
    const f = fakeFetch({
      "/token": ok({ access_token: "t", expire_time: 7200 }),
      "/specifications": ok({ category: "sfkzq", functions: [{ code: "switch", type: "Boolean", values: "{}" }], status: [] }),
      "/commands": (c: { body: string }) => {
        if (fail) return { success: false, code: 2001 };
        on = JSON.parse(c.body).commands[0].value;
        return ok(true);
      },
      "/devices/d1": () => ok({ name: "Tap", online: true, local_key: "LEAK", status: [{ code: "switch", value: on }] }),
    });
    const { home, confirmed, clock, alarm } = makeHome({ TUYA_ACCESS_ID: "i", TUYA_ACCESS_SECRET: "s", TUYA_DEVICE_ID: "d1" }, f.fn);
    expect(JSON.stringify(await home.state("me"))).not.toContain("LEAK");
    await confirmed({ type: "water.start", minutes: 1 });
    fail = true;
    clock.now += 60_000;
    await home.tick();
    expect((await home.state("me")).water?.warning).toContain("Retrying");
    fail = false;
    clock.now = alarm.at!;
    await home.tick();
    expect(on).toBe(false);
  });
});
