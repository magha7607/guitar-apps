import { describe, expect, it } from "vitest";
import { LOC, RACES, SPARKS } from "../src/core/map";
import { outfitStats } from "../src/core/puzzles";
import * as R from "../src/core/rules";
import { DEFAULT_LOOK, importLegacy, LEGACY_KEY, loadSlot, migrateLegacy, newGame, sanitize, writeSlot, type Store } from "../src/core/save";
import { CLUE_IDS, DIFFICULTIES, MISSIONS, type Difficulty, type SaveData } from "../src/core/types";

const mem = (): Store => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const ok = (o: R.Outcome) => {
  expect(o.ok ? "ok" : o.reason).toBe("ok");
  return o as Extract<R.Outcome, { ok: true }>;
};
function playTo(stage: SaveData["stage"], d: Difficulty = "classic", seed = 99): SaveData {
  const s = newGame(DEFAULT_LOOK, d, seed);
  const p = R.puzzles(s);
  const steps: (() => void)[] = [
    () => ok(R.buyOutfit(s, p.outfit.example, outfitStats(p.outfit, p.outfit.example).total)),
    () => p.viral.order.forEach((id) => ok(R.film(s, id, true))),
    () => p.route.order.forEach((id) => ok(R.deliver(s, id))),
    () => { ok(R.solveTv(s, p.schedule.answer)); ok(R.solveTv(s, p.edit.answer)); },
    () => { CLUE_IDS.forEach((c) => ok(R.readClue(s, c))); ok(R.enterCode(s, p.code.answer)); },
    () => ok(R.finishLanterns(s)),
    () => {
      expect(R.checkRising(s).ok).toBe(false);
      while (s.followers < s.goal) ok(R.finishQuiz(s, "quiz", 3));
      ok(R.checkRising(s));
    },
    () => ok(R.finishConcert(s, 0.95)),
  ];
  for (const step of steps) {
    if (s.stage === stage) break;
    expect(R.objective(s).targets.length).toBeGreaterThan(0);
    R.brief(s);
    expect(R.objective(s).targets.length).toBeGreaterThan(0);
    step();
  }
  return s;
}

describe("full story", () => {
  it.each(DIFFICULTIES)("plays start to finish on %s", (d) => {
    const s = playTo("done", d);
    expect(s.completed).toEqual([...MISSIONS]);
    expect(s.worn.extra).toBe("encore-crown");
    expect(R.awardBadges(s).map((b) => b.id)).toContain("legend");
    expect(R.awardBadges(s)).toEqual([]);
    expect(sanitize(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it("never repeats a mission reward", () => {
    const s = playTo("done");
    const before = s.followers;
    expect(R.completeMission(s, "finale")).toBeUndefined();
    expect(R.buyOutfit(s, []).ok).toBe(false);
    expect(s.followers).toBe(before);
  });
  it("buying more clothes keeps story progress", () => {
    const s = playTo("backstage");
    ok(R.buyItem(s, "berry-beret"));
    expect(s.stage).toBe("backstage");
    expect(s.worn.extra).toBe("berry-beret");
  });
  it("charges for hints once and drops the perfect bonus", () => {
    const s = playTo("viral");
    R.brief(s);
    const m = s.money;
    ok(R.buyHint(s));
    ok(R.buyHint(s));
    expect(s.money).toBe(m - 5);
    const order = R.puzzles(s).viral.order;
    const last = order.map((id) => ok(R.film(s, id, true))).pop()!;
    expect(last.reward?.bonus).toBe(false);
  });
});

describe("interaction", () => {
  it("arena door works from every side at every stage", () => {
    for (const stage of [...MISSIONS, "done"] as const) {
      const s = playTo(stage);
      R.brief(s);
      s.scooter = { ...LOC.arena };
      for (const [dx, dz] of [[0, 0], [0, -2], [3, 0], [-3, 0], [0, 1.5]]) {
        const { main, ride } = R.pickTargets(s, { x: LOC.arena.x + dx, z: LOC.arena.z + dz });
        expect(main?.id).toBe("arena");
        if (stage !== "route") expect(main?.label).toBe("Lakeside Arena");
        if (!dx && !dz) expect(ride?.id).toBe("scooter");
      }
    }
  });
  it("every objective target has an interaction", () => {
    for (const stage of MISSIONS) {
      const s = playTo(stage);
      for (const b of [false, true]) {
        if (b) R.brief(s);
        for (const t of R.objective(s).targets) expect(R.pickTargets(s, t).main).not.toBeNull();
      }
    }
  });
});

describe("economy, gigs, post-game", () => {
  it("protects the starting budget and sells upgrades", () => {
    expect(R.buyUpgrade(newGame(), "turbo").ok).toBe(false);
    const s = playTo("route");
    s.ride = "scooter";
    const v = R.speedFor(s, false);
    ok(R.buyUpgrade(s, "turbo"));
    expect(R.speedFor(s, false)).toBeGreaterThan(v);
    expect(R.buyUpgrade(s, "turbo").ok).toBe(false);
    s.money = 0;
    expect(R.buyUpgrade(s, "buddy").ok).toBe(false);
  });
  it("runs trend, express, and race gigs", () => {
    const s = playTo("route");
    ok(R.startTrend(s));
    expect(R.startExpress(s).ok).toBe(false);
    const g = s.gig as Extract<SaveData["gig"], { kind: "trend" }>;
    expect(R.film(s, g.spot, true, null, g.filter).ok).toBe(false);
    ok(R.film(s, g.spot, true, g.emote, g.filter));
    ok(R.startExpress(s));
    expect(R.tickGig(s, 999, LOC.spawn)?.ok).toBe(false);
    ok(R.startExpress(s));
    ok(R.deliver(s, (s.gig as { stop: "ridge" }).stop));
    expect(R.startRace(s, "east").ok).toBe(false);
    ok(R.startRace(s, "loop"));
    for (const gate of RACES[0].gates) ok(R.tickGig(s, 1, gate)!);
    expect(s.races.loop).toBe(7);
    expect(R.collectSpark(s, SPARKS[0].id)).toBe(true);
    expect(R.collectSpark(s, SPARKS[0].id)).toBe(false);
  });
  it("rewards remixes after the finale", () => {
    const s = playTo("done");
    for (let i = 0; i < 3; i += 1) ok(R.finishRemix(s, "code", R.remixPuzzles(s).code.answer));
    expect(s.owned).toContain("legend-top");
    ok(R.startRace(s, "east"));
  });
});

describe("saves", () => {
  it("round-trips and rejects junk", () => {
    const store = mem();
    const s = playTo("tv");
    writeSlot(1, s, store);
    expect(loadSlot(1, store)).toEqual(s);
    expect(loadSlot(0, store)).toBeNull();
    expect(sanitize({ version: 9 })).toBeNull();
    const odd = sanitize({ version: 3, money: "lots", look: { skin: "<script>" }, owned: ["nope"], stage: "rising", x: 9999 })!;
    expect(odd.look.skin).toBe(DEFAULT_LOOK.skin);
    expect(odd.owned).toEqual([]);
    expect(odd.goal).toBeGreaterThan(odd.followers);
  });
  it("migrates first-release saves", () => {
    const v1 = { version: 1, money: 41.6, followers: 120, mission: "backstage", completed: ["outfit", "viral", "route"], cart: ["star-tee", "weekend-shorts", "ribbon-flats"], wearingOutfit: true, look: { skin: "#8d5524" }, x: 150, z: 100, sparks: ["s1"] };
    const s = migrateLegacy(v1, 5)!;
    expect(s).toMatchObject({ stage: "backstage", money: 42, followers: 120, sparks: ["s1"] });
    expect(s.worn.top).toBe("star-tee");
    expect(s.look.skin).toBe("#8d5524");
    expect(s.x).toBeGreaterThan(2500);
    expect(migrateLegacy({ ...v1, version: 2, x: -150 })!.x).toBeGreaterThan(2500);
    expect(sanitize(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it("recovers stuck and finished legacy saves", () => {
    expect(migrateLegacy({ version: 1, mission: "viral", completed: ["outfit", "viral", "route"] })!.stage).toBe("backstage");
    expect(migrateLegacy({ version: 2, mission: "finale", completed: ["pattern", "finale"] })!.stage).toBe("done");
    const fin = migrateLegacy({ version: 2, mission: "finale", completed: ["pattern"] })!;
    expect(fin.stage).toBe("rising");
    expect(fin.goal).toBeGreaterThan(fin.followers);
    expect(migrateLegacy({ version: 1 })!.stage).toBe("outfit");
  });
  it("imports a legacy save only once", () => {
    const store = mem();
    store.setItem(LEGACY_KEY, JSON.stringify({ version: 2, mission: "route" }));
    expect(importLegacy(store)).toBe(0);
    expect(loadSlot(0, store)?.stage).toBe("route");
    expect(importLegacy(store)).toBeNull();
  });
});
