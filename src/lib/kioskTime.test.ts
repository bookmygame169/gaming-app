import { describe, expect, it } from "vitest";
import { purchaseKey, timeLabel, timePackOptions } from "./kioskTime";

describe("kiosk time packs", () => {
  it("labels lengths the way people say them", () => {
    expect(timeLabel(60)).toBe("1 hour");
    expect(timeLabel(180)).toBe("3 hours");
    expect(timeLabel(30)).toBe("30 minutes");
  });

  it("lists what is sold, shortest first, and drops free or empty rows", () => {
    expect(
      timePackOptions([
        { durationMinutes: 120, price: 110 },
        { durationMinutes: 30, price: 35 },
        { durationMinutes: 60, price: 0 },
      ])
    ).toEqual([
      { minutes: 30, label: "30 minutes", price: 35 },
      { minutes: 120, label: "2 hours", price: 110 },
    ]);
  });

  it("only accepts a plain one-off id as the purchase key", () => {
    expect(purchaseKey("a1b2c3d4e5")).toBe("kiosk-time:a1b2c3d4e5");
    expect(purchaseKey("short")).toBeNull();
    expect(purchaseKey("has spaces in it")).toBeNull();
    expect(purchaseKey(42)).toBeNull();
  });
});
