import { describe, expect, it } from "vitest";
import { type StockRow, couponDiscount, normalizeCart, priceCart, shopCategoryName, spreadDiscount } from "./kioskShop";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const stock: StockRow[] = [
  { id: A, name: "Coke", category: "Drinks", price: "40", stock_quantity: 10, is_available: true },
  { id: B, name: "Maggi", category: "Food", price: 60.4, stock_quantity: 2, is_available: null },
];

describe("normalizeCart", () => {
  it("merges repeats, drops junk and caps quantities", () => {
    const cart = normalizeCart([{ id: A, quantity: 2 }, { id: A, quantity: 1 }, { id: "x", quantity: 1 }, { id: B, quantity: 99 }, { id: B, quantity: -1 }]);
    expect(cart && Object.fromEntries(cart)).toEqual({ [A]: 3, [B]: 20 });
  });

  it("refuses an empty or malformed cart", () => {
    expect(normalizeCart([])).toBeNull();
    expect(normalizeCart("nope")).toBeNull();
    expect(normalizeCart([{ id: A, quantity: 0 }])).toBeNull();
  });
});

describe("priceCart", () => {
  it("prices from the stock list, not from the request", () => {
    expect(priceCart(new Map([[A, 2], [B, 1]]), stock)).toEqual({
      lines: [
        { inventory_item_id: A, name: "Coke", quantity: 2, unit_price: 40 },
        { inventory_item_id: B, name: "Maggi", quantity: 1, unit_price: 60 },
      ],
      subtotal: 140,
    });
  });

  it("refuses more than is in stock, and unavailable items", () => {
    expect(priceCart(new Map([[B, 3]]), stock)).toEqual({ error: "Only 2 Maggi left." });
    expect(priceCart(new Map([[A, 1]]), [{ ...stock[0], is_available: false }])).toEqual({ error: "Coke is no longer available." });
    expect(priceCart(new Map([["33333333-3333-3333-3333-333333333333", 1]]), stock)).toHaveProperty("error");
  });
});

describe("coupons", () => {
  it("works out percentage, cap and flat discounts", () => {
    expect(couponDiscount(200, { discount_type: "percentage", discount_value: 10, max_discount_amount: null })).toBe(20);
    expect(couponDiscount(1000, { discount_type: "percentage", discount_value: 50, max_discount_amount: 100 })).toBe(100);
    expect(couponDiscount(80, { discount_type: "flat", discount_value: 100, max_discount_amount: null })).toBe(80);
    expect(couponDiscount(80, { discount_type: "flat", discount_value: 0, max_discount_amount: null })).toBe(0);
  });

  it("spreads a discount over the lines so they still add up", () => {
    const lines = [
      { inventory_item_id: A, name: "Coke", quantity: 3, unit_price: 40 },
      { inventory_item_id: B, name: "Maggi", quantity: 1, unit_price: 61 },
    ];
    const totals = spreadDiscount(lines, 25);
    expect(totals.reduce((a, b) => a + b, 0)).toBe(181 - 25);
    expect(totals.every((t) => t >= 0)).toBe(true);
    expect(spreadDiscount(lines, 0)).toEqual([120, 61]);
    expect(spreadDiscount(lines, 999)).toEqual([0, 0]);
  });
});

describe("shop category names", () => {
  it("turns the dashboard's keys into words", () => {
    expect(shopCategoryName("cold_drinks")).toBe("Cold drinks");
    expect(shopCategoryName("combo")).toBe("Combos");
    expect(shopCategoryName("Desserts")).toBe("Desserts");
    expect(shopCategoryName(null)).toBe("Other");
  });
});
