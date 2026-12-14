import { describe, expect, it } from "vitest";
import { getOwnerPaymentSplit } from "./ownerRevenue";

const booking = (over: Record<string, unknown>) => ({
  status: "completed",
  total_amount: 300,
  booking_items: [{ price: 300 }],
  ...over,
});

describe("payment split for reports", () => {
  it("cash and UPI bookings go wholly to their bucket", () => {
    expect(getOwnerPaymentSplit(booking({ payment_mode: "cash" }))).toEqual({ cash: 300, upi: 0, wallet: 0 });
    expect(getOwnerPaymentSplit(booking({ payment_mode: "gpay" }))).toEqual({ cash: 0, upi: 300, wallet: 0 });
  });

  it("a booking paid wholly from the wallet online is all wallet", () => {
    expect(getOwnerPaymentSplit(booking({ payment_mode: "wallet" }))).toEqual({ cash: 0, upi: 0, wallet: 300 });
  });

  it("time bought from the wallet on the PC comes out of the cash checkout", () => {
    expect(getOwnerPaymentSplit(booking({ payment_mode: "cash", wallet_paid: 110 }))).toEqual({ cash: 190, upi: 0, wallet: 110 });
    expect(getOwnerPaymentSplit(booking({ payment_mode: "upi", wallet_paid: "60" }))).toEqual({ cash: 0, upi: 240, wallet: 60 });
  });

  it("never counts more wallet than the booking cost", () => {
    expect(getOwnerPaymentSplit(booking({ payment_mode: "cash", wallet_paid: 900 }))).toEqual({ cash: 0, upi: 0, wallet: 300 });
  });
});
