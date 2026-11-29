import { describe, expect, it } from "vitest";
import { calcBillingPrice, type StationPricingMap } from "./pricing";

const stationPricing: StationPricingMap = {
  "pc-01": { cafe_id: "cafe", station_name: "pc-01", station_type: "PC", hourly_rate: 150, half_hour_rate: 75 },
  "pc-02": { cafe_id: "cafe", station_name: "pc-02", station_type: "PC", hourly_rate: 200, half_hour_rate: 100 },
};

describe("time adjustment pricing", () => {
  it("uses the assigned station's configured hourly and half-hour rates", () => {
    expect(calcBillingPrice("pc", 1, 90, "cafe", {}, stationPricing, {
      requireConfiguredRate: true,
      stationName: "pc-02",
    })).toBe(300);
  });

  it("rejects a rate missing a required time block", () => {
    const partialPricing: StationPricingMap = {
      "pc-01": { ...stationPricing["pc-01"], half_hour_rate: null },
    };
    expect(() => calcBillingPrice("pc", 1, 90, "cafe", {}, partialPricing, {
      requireConfiguredRate: true,
    })).toThrow("No configured PC price for 90 minutes");
  });

  it("honors an explicitly configured free rate", () => {
    const freePricing: StationPricingMap = {
      "pc-01": { ...stationPricing["pc-01"], hourly_rate: 0 },
    };
    expect(calcBillingPrice("pc", 1, 60, "cafe", {}, freePricing, {
      requireConfiguredRate: true,
    })).toBe(0);
  });
});
