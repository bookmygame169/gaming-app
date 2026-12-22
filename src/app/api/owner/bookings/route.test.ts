import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { requireOwnerContext } from "@/lib/ownerAuth";
import { fakeSupabase } from "@/test/fakeSupabase";
import { GET } from "./route";

vi.mock("@/lib/ownerAuth", async (original) => ({
  ...(await original<typeof import("@/lib/ownerAuth")>()),
  requireOwnerContext: vi.fn(),
}));
vi.mock("@/lib/autoComplete", () => ({ completeEndedBookings: vi.fn(async () => undefined) }));

it("counts every booking, not only the first 1,000", async () => {
  const all = Array.from({ length: 2300 }, (_, i) => ({
    id: `b${i}`,
    booking_date: "2026-12-01",
    start_time: "1:00 pm",
    duration: 60,
    status: "completed",
    payment_mode: "cash",
    total_amount: 10,
    booking_items: [{ id: `i${i}`, price: 10, title: "60|pc-01" }],
    booking_orders: [],
  }));
  const db = fakeSupabase(({ table, range }) => {
    if (table === "cafes") return { data: [{ id: "cafe", name: "Cafe" }] };
    if (table !== "bookings") return { data: [] };
    // Like the real one: never more than 1,000 rows, whatever was asked for.
    const [start, end] = range ?? [0, all.length - 1];
    return { data: all.slice(start, Math.min(end + 1, start + 1000)) };
  });
  vi.mocked(requireOwnerContext).mockResolvedValue({
    context: { ownerId: "owner", supabase: db.client },
  } as unknown as Awaited<ReturnType<typeof requireOwnerContext>>);

  const res = await GET(new NextRequest("https://example.test/api/owner/bookings?cafeId=cafe"));
  const body = await res.json();
  expect(res.status).toBe(200);
  expect(JSON.stringify(body)).toContain("2300");
  expect(JSON.stringify(body)).toContain("23000");
});
