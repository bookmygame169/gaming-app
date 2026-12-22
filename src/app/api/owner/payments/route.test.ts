import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { requireOwnerContext } from "@/lib/ownerAuth";
import { fakeSupabase } from "@/test/fakeSupabase";
import { PUT } from "./route";

vi.mock("@/lib/ownerAuth", () => ({
  requireOwnerContext: vi.fn(),
  requireOwnerCafeAccess: vi.fn(async () => null),
}));
vi.mock("@/lib/stationSync", () => ({ syncStationsForBooking: vi.fn(async () => undefined) }));

async function answer(action: "verify" | "reject", stillOpen: boolean) {
  const db = fakeSupabase(({ table, op }) => {
    if (table === "booking_payment_claims") {
      return op === "update"
        ? { data: stillOpen ? { id: "c1" } : null }
        : { data: { id: "c1", cafe_id: "cafe", booking_id: "b1", status: "claimed" } };
    }
    return { data: { id: "b1", source: "qr", status: "pending", deleted_at: null } };
  });
  vi.mocked(requireOwnerContext).mockResolvedValue({
    context: { ownerId: "owner", supabase: db.client },
  } as unknown as Awaited<ReturnType<typeof requireOwnerContext>>);
  const res = await PUT(
    new NextRequest("https://example.test/api/owner/payments", {
      method: "PUT",
      body: JSON.stringify({ cafeId: "cafe", claimId: "c1", action }),
    })
  );
  return { res, bookingUpdates: db.calls.filter((call) => call.table === "bookings" && call.op === "update") };
}

it("leaves the booking alone when someone else answered the payment first", async () => {
  const { res, bookingUpdates } = await answer("reject", false);
  expect(res.status).toBe(409);
  expect(bookingUpdates).toEqual([]);
});

it("cancels a QR booking when its payment is rejected", async () => {
  const { res, bookingUpdates } = await answer("reject", true);
  expect(res.status).toBe(200);
  expect(bookingUpdates[0]?.payload).toMatchObject({ status: "cancelled" });
});
