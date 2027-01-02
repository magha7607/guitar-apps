import { describe, expect, it } from "vitest";
import {
  BACKSTAGE_ANSWER,
  cartTotal,
  checkBackstage,
  checkOutfit,
  checkPattern,
  salePrice,
  SHOP_ITEMS,
  tryDeliver,
  tryFilmShot,
} from "../src/game/puzzles";
import { defaultSave, loadSave, writeSave } from "../src/game/save";

describe("shop math", () => {
  it("applies marked discounts", () => {
    const tee = SHOP_ITEMS.find((item) => item.id === "star-tee");
    const boots = SHOP_ITEMS.find((item) => item.id === "star-boots");
    expect(tee && salePrice(tee)).toBe(24);
    expect(boots && salePrice(boots)).toBe(40);
  });

  it("accepts a sparkle outfit inside the budget", () => {
    const cart = ["star-tee", "weekend-shorts", "ribbon-flats"];
    expect(cartTotal(cart)).toBe(62);
    expect(checkOutfit(cart, 80).ok).toBe(true);
  });

  it("rejects a plain outfit and an over-budget bag", () => {
    expect(checkOutfit(["cloud-tee", "city-jeans", "ribbon-flats"], 80).ok).toBe(false);
    expect(checkOutfit(["star-tee", "city-jeans", "street-sneakers"], 80).ok).toBe(false);
  });
});

describe("mission rules", () => {
  it("requires viral shots in clue order and facing the landmark", () => {
    expect(tryFilmShot([], "square", true).ok).toBe(false);
    expect(tryFilmShot([], "needle", false).ok).toBe(false);
    const first = tryFilmShot([], "needle", true);
    expect(first.ok).toBe(true);
  });

  it("requires deliveries in showtime order", () => {
    expect(tryDeliver([], "whitby").ok).toBe(false);
    const first = tryDeliver([], "ridge");
    expect(first.ok).toBe(true);
    if (first.ok) expect(tryDeliver(first.delivered, "whitby").ok).toBe(true);
  });

  it("checks the backstage formula and lantern patterns", () => {
    expect(BACKSTAGE_ANSWER).toBe(11);
    expect(checkBackstage(11, 2).ok).toBe(false);
    expect(checkBackstage(11, 3).ok).toBe(true);
    expect(checkPattern(0, [0, 2, 1])).toBe(true);
    expect(checkPattern(0, [0, 1, 2])).toBe(false);
  });
});

describe("save data", () => {
  it("round-trips through localStorage", () => {
    const store = new Map<string, string>();
    const fake = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true });
    const data = defaultSave();
    data.followers = 44;
    writeSave(data);
    expect(loadSave()?.followers).toBe(44);
  });
});
