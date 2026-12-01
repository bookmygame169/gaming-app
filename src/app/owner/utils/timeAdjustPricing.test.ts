import { describe, expect, it } from "vitest";
import { priceAfterTimeChange, type TimeAdjustPricing } from "./timeAdjustPricing";

const pricing: TimeAdjustPricing = {
  cafeId: "cafe",
  consolePricing: {
    cafe: {
      pc: { qty1_30min: 50, qty1_60min: 100, qty2_30min: null, qty2_60min: null, qty3_30min: null, qty3_60min: null, qty4_30min: null, qty4_60min: null },
      ps5: { qty1_30min: 80, qty1_60min: 150, qty2_30min: 150, qty2_60min: 250, qty3_30min: null, qty3_60min: null, qty4_30min: null, qty4_60min: null },
    },
  },
  stationPricing: {},
  games: [{ id: "g", name: "GTA 6", consoleType: "ps5", halfHourPrice: 200, hourPrice: 300, perPlayer: true }],
};

describe("priceAfterTimeChange", () => {
  it("keeps a day-pass price and adds only the extra half hour", () => {
    // 686 minutes sold for 500: re-pricing the whole length used to throw.
    expect(priceAfterTimeChange({ console: "pc", quantity: 1, price: 500 }, 30, pricing)).toBe(550);
  });

  it("charges a game's rate for added game time, per player", () => {
    expect(priceAfterTimeChange({ console: "ps5", quantity: 2, price: 600, game_title: "GTA 6" }, 60, pricing)).toBe(1200);
  });

  it("charges the plain machine rate when there is no game", () => {
    expect(priceAfterTimeChange({ console: "ps5", quantity: 2, price: 250 }, 30, pricing)).toBe(400);
  });

  it("keeps a coupon discount when time is added", () => {
    expect(priceAfterTimeChange({ console: "pc", quantity: 1, price: 80 }, 60, pricing)).toBe(180);
  });

  it("takes off the removed time, never below zero", () => {
    expect(priceAfterTimeChange({ console: "pc", quantity: 1, price: 200 }, -60, pricing)).toBe(100);
    expect(priceAfterTimeChange({ console: "pc", quantity: 1, price: 30 }, -60, pricing)).toBe(0);
  });

  it("leaves the price alone when the time does not change", () => {
    expect(priceAfterTimeChange({ console: "pc", quantity: 1, price: "500" }, 0, pricing)).toBe(500);
  });

  it("refuses when the café has no price for the machine", () => {
    expect(() => priceAfterTimeChange({ console: "vr", quantity: 1, price: 100 }, 30, pricing)).toThrow();
  });
});
