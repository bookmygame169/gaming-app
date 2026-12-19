import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as shop } from "../api/stations/kiosk-shop/route";
import { POST as time } from "../api/stations/kiosk-time/route";

const itemId = "10000000-0000-0000-0000-000000000001";
const writes = vi.fn();
const debit = vi.fn(() => ({ error: { code: "23505" } }));

vi.mock("@/lib/stationAgentAuth", () => ({
  readStationIdentity: () => ({ cafeId: "cafe", stationName: "pc1" }),
  requireStationToken: () => null,
  requireKnownStation: () => null,
}));
// The wallet PIN has its own tests (walletPin.test.ts); here it is taken as
// typed correctly, so these reach the price, session and duplicate checks.
vi.mock("@/lib/walletPin", () => ({ checkWalletPin: async () => ({ ok: true }) }));
vi.mock("@/lib/stationLiveSession", () => ({
  findLiveBookingForStation: () => ({ id: "current", customerPhone: "9876543210" }),
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from(table: string) {
      if (table === "wallet_ledger" || table === "kiosk_orders") writes(table);
      return {
        maybeSingle: () => ({ data: null }),
        insert: debit,
        select() { return this; },
        eq() { return this; },
        data: [{ duration_minutes: 60, price: 60, quantity: 1 }],
        order: () => ({ data: [{ id: itemId, name: "Drink", price: 165, is_available: true, stock_quantity: 2 }] }),
      };
    },
  }),
}));

function request(action: string, bookingId: string, expectedTotal?: number) {
  return new NextRequest("http://localhost/", {
    method: "POST",
    body: JSON.stringify({
      action, bookingId, expectedTotal, minutes: 60, requestId: "request001",
      payWith: "wallet", items: [{ id: itemId, quantity: 1 }],
    }),
  });
}

describe("kiosk purchase confirmation", () => {
  it("quotes the server price", async () => {
    const result = await shop(request("quote", "current"));
    expect(await result.json()).toMatchObject({ total: 165 });
  });

  for (const [action, post] of [["order", shop], ["buy", time]] as const) {
    it(`rejects a missing or outdated ${action} price before charging`, async () => {
      for (const total of [undefined, 40]) {
        const result = await post(request(action, "current", total));
        expect(result.status).toBe(409);
        expect((await result.json()).error).toMatch(/Price changed/);
      }
      expect(writes).not.toHaveBeenCalled();
    });

    it(`blocks a previous customer's ${action} request`, async () => {
      const result = await post(request(action, "previous", action === "buy" ? 60 : 165));
      expect(result.status).toBe(409);
      expect((await result.json()).error).toMatch(/Session changed/);
      expect(writes).not.toHaveBeenCalled();
    });
    it(`does not treat a duplicate debit as a successful ${action}`, async () => {
      writes.mockClear();
      debit.mockClear();
      const result = await post(request(action, "current", action === "buy" ? 60 : 165));
      expect(result.status).toBe(409);
      expect((await result.json()).error).toMatch(/already attempted/);
      expect(debit).toHaveBeenCalledTimes(1);
      writes.mockClear();
    });
  }
});
