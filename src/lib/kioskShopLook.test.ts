import { describe, expect, it } from "vitest";
import { itemArt, timePacks } from "./kioskShopLook";

describe("itemArt", () => {
  it("picks a picture from the item's name", () => {
    expect(itemArt("Red Bull", "Drinks")).toBe("energy");
    expect(itemArt("Cold Coffee", "Drinks")).toBe("coffee");
    expect(itemArt("Coke 300ml", "Drinks")).toBe("soda");
    expect(itemArt("Masala Maggi", "Food")).toBe("noodles");
    expect(itemArt("KitKat", "Snacks")).toBe("sweet");
    expect(itemArt("Lays Magic Masala", "Snacks")).toBe("chips");
  });
  it("falls back on the category", () => {
    expect(itemArt("Nimbu Pani", "Drinks")).toBe("soda");
    expect(itemArt("Something", "Other")).toBe("food");
  });
});

describe("timePacks", () => {
  it("splits the label and marks the cheapest per hour", () => {
    const packs = timePacks([
      { label: "1 hour", price: "₹60" },
      { label: "2 hours", price: "₹110" },
      { label: "5 hours", price: "₹250" },
    ]);
    expect(packs.map((p) => [p.amount, p.unit])).toEqual([["1", "HOUR"], ["2", "HOURS"], ["5", "HOURS"]]);
    expect(packs.map((p) => p.bestValue)).toEqual([false, false, true]);
  });
  it("does not crown a tie or a guess", () => {
    expect(timePacks([{ label: "1 hour", price: "₹50" }, { label: "2 hours", price: "₹100" }]).some((p) => p.bestValue)).toBe(false);
    expect(timePacks([{ label: "Night pass", price: "₹300" }])[0]).toMatchObject({ amount: null, bestValue: false });
  });
});
