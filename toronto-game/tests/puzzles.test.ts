import { describe, expect, it } from "vitest";
import {
  checkCode, checkDelivery, checkOrder, checkOutfit, checkShot, clock, expectedLanterns, flashSale, makeChart,
  outfitSolutions, outfitStats, puzzlesFor, tvQuiz,
} from "../src/core/puzzles";
import { START_MONEY } from "../src/core/save";
import { CLUE_IDS, DIFFICULTIES } from "../src/core/types";

const seeds = Array.from({ length: 60 }, (_, i) => i * 104729 + 7);

describe.each(DIFFICULTIES)("puzzles on %s", (d) => {
  it("always has an affordable outfit, and harder levels have fewer", () => {
    for (const seed of seeds) {
      const p = puzzlesFor(seed, d).outfit;
      for (const s of p.shelf) expect(Number.isInteger(s.sale)).toBe(true);
      expect(p.budget).toBeLessThanOrEqual(START_MONEY);
      const sols = outfitSolutions(p).filter((c) => checkOutfit(p, c.ids, START_MONEY, c.total).ok);
      expect(sols.length).toBeGreaterThan(0);
      if (d === "expert") expect(sols.length).toBeLessThan(12);
    }
  });

  it("generates consistent orderings", () => {
    for (const seed of seeds) {
      const p = puzzlesFor(seed, d);
      expect(new Set(p.viral.order).size).toBe(p.viral.order.length);
      expect(p.viral.rules.length).toBeGreaterThan(0);
      expect(p.schedule.rules.length).toBeGreaterThan(0);
      expect(p.route.notes).toHaveLength(p.route.order.length);
      for (let i = 1; i < p.route.order.length; i += 1) expect(p.route.times[p.route.order[i]]).toBeGreaterThan(p.route.times[p.route.order[i - 1]]);
      expect(checkOrder(p.edit.answer, p.edit.scenes).ok).toBe(false);
      expect(checkOrder(p.schedule.answer, p.schedule.answer).ok).toBe(true);
      expect(Number.isInteger(p.code.answer)).toBe(true);
    }
  });

  it("makes valid quizzes and charts", () => {
    for (const seed of seeds.slice(0, 20)) {
      for (const q of [...flashSale(seed, d), ...tvQuiz(seed)]) {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.options.length).toBeGreaterThanOrEqual(3);
      }
      expect(makeChart(seed, d).length).toBeGreaterThan(20);
    }
  });
});

describe("rules", () => {
  const p = puzzlesFor(42, "classic");
  it("varies between seeds and repeats for the same seed", () => {
    const sigs = new Set(seeds.map((s) => JSON.stringify(puzzlesFor(s, "classic").route.order)));
    expect(sigs.size).toBeGreaterThan(8);
    expect(puzzlesFor(42, "classic")).toEqual(p);
  });
  it("requires the player to compute the total", () => {
    const total = outfitStats(p.outfit, p.outfit.example).total;
    expect(checkOutfit(p.outfit, p.outfit.example, 100).ok).toBe(false);
    expect(checkOutfit(p.outfit, p.outfit.example, 100, total + 1).ok).toBe(false);
    expect(checkOutfit(p.outfit, p.outfit.example, 100, total).ok).toBe(true);
    expect(checkOutfit(p.outfit, [], 100, 0).ok).toBe(false);
  });
  it("enforces shot and delivery order", () => {
    const [a, b] = p.viral.order;
    expect(checkShot(p.viral, [], b, true).ok).toBe(false);
    expect(checkShot(p.viral, [], a, false).ok).toBe(false);
    expect(checkShot(p.viral, [], a, true).ok).toBe(true);
    expect(checkDelivery(p.route, [], p.route.order[1]).ok).toBe(false);
    expect(checkDelivery(p.route, [], p.route.order[0]).ok).toBe(true);
  });
  it("checks codes and reversed lanterns", () => {
    expect(checkCode(p.code, ["square"], p.code.answer).ok).toBe(false);
    expect(checkCode(p.code, [...CLUE_IDS], p.code.answer + 1).ok).toBe(false);
    expect(checkCode(p.code, [...CLUE_IDS], p.code.answer).ok).toBe(true);
    expect(expectedLanterns({ seq: [0, 1, 2], reverse: true })).toEqual([2, 1, 0]);
    expect(clock(13 * 60 + 5)).toBe("1:05 p.m.");
  });
});
