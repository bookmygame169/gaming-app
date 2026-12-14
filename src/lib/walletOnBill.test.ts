import { describe, expect, it } from "vitest";
import { nextPaid } from "./walletOnBill";

const NOW = "2026-12-14T12:00:00.000Z";

describe("wallet payments on the bill", () => {
  it("a pay-at-the-end booking starts counting from the wallet payment", () => {
    expect(nextPaid({ paid_amount: null, paid_at: null }, 110, NOW)).toEqual({ paid_amount: 110, paid_at: NOW });
  });

  it("ignores a stale paid amount on a booking nobody has paid towards", () => {
    expect(nextPaid({ paid_amount: 500, paid_at: null }, 60, NOW)).toEqual({ paid_amount: 60, paid_at: NOW });
  });

  it("adds to what was paid at the counter, keeping when that was", () => {
    const at = "2026-12-14T10:00:00.000Z";
    expect(nextPaid({ paid_amount: 200, paid_at: at }, 130, NOW)).toEqual({ paid_amount: 330, paid_at: at });
  });

  it("a refund takes it back off, never below zero", () => {
    const at = "2026-12-14T10:00:00.000Z";
    expect(nextPaid({ paid_amount: "330", paid_at: at }, -130, NOW)).toEqual({ paid_amount: 200, paid_at: at });
    expect(nextPaid({ paid_amount: 50, paid_at: at }, -130, NOW)).toEqual({ paid_amount: 0, paid_at: at });
  });
});
