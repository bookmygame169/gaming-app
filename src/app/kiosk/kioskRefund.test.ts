import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as time } from "../api/stations/kiosk-time/route";
import { RefundedError, WalletPinError, kioskCallError } from "./WalletPin";
import { keepSellable } from "./ShopTab";

const ledger = vi.fn();
const extend = vi.fn();

vi.mock("@/lib/stationAgentAuth", () => ({
  readStationIdentity: () => ({ cafeId: "cafe", stationName: "pc1" }),
  requireStationToken: () => null,
  requireKnownStation: () => null,
}));
vi.mock("@/lib/walletPin", () => ({ checkWalletPin: async () => ({ ok: true }) }));
vi.mock("@/lib/stationLiveSession", () => ({
  findLiveBookingForStation: () => ({ id: "current", customerPhone: "9876543210" }),
}));
vi.mock("@/lib/sessionExtension", async (original) => ({
  ...(await original<object>()),
  extendLiveSession: (...args: unknown[]) => extend(...args),
}));
vi.mock("@/lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      insert: ledger,
      select() { return this; },
      eq() { return this; },
      data: [{ duration_minutes: 60, price: 60, quantity: 1 }],
    }),
  }),
}));

async function buy() {
  const response = await time(new NextRequest("http://localhost/", {
    method: "POST",
    body: JSON.stringify({ action: "buy", bookingId: "current", expectedTotal: 60, minutes: 60, requestId: "request001" }),
  }));
  return { status: response.status, body: await response.json() };
}

describe("time paid for but not added", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ledger.mockReset().mockReturnValue({ error: null });
    extend.mockReset();
  });

  it("is refunded, and says so in a way the page can retry", async () => {
    extend.mockResolvedValue({ ok: false, status: 409, error: "This PC is booked next." });
    const { body } = await buy();
    expect(ledger.mock.calls.map(([row]) => row.amount)).toEqual([-60, 60]);
    expect(body).toMatchObject({ refunded: true });
    expect(kioskCallError(body, "x")).toBeInstanceOf(RefundedError);
  });

  it("never says the wallet was not charged when the refund failed", async () => {
    extend.mockResolvedValue({ ok: false, status: 409, error: "This PC is booked next." });
    ledger.mockReturnValueOnce({ error: null }).mockReturnValueOnce({ error: { message: "down" } });
    const { body } = await buy();
    expect(body.error).toMatch(/₹60 was taken/);
    expect(body.error).not.toMatch(/not charged/);
    expect(body.refunded).toBeUndefined();
  });

  it("never says nothing was charged after the money was taken", async () => {
    extend.mockRejectedValue(new Error("connection reset"));
    const { status, body } = await buy();
    expect(status).toBe(500);
    expect(body.error).toMatch(/payment went through/);
    expect(kioskCallError(body, "x")).not.toBeInstanceOf(RefundedError);
  });

  it("still asks for the PIN when that is what is missing", () => {
    expect(kioskCallError({ error: "PIN", pin: "enter" }, "x")).toBeInstanceOf(WalletPinError);
  });
});

describe("cart", () => {
  it("drops what left the menu and is untouched otherwise", () => {
    const cart = { a: 1, b: 2 };
    expect(keepSellable(cart, [{ id: "a" }])).toEqual({ a: 1 });
    expect(keepSellable(cart, [{ id: "a" }, { id: "b" }, { id: "c" }])).toBe(cart);
  });
});
