import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { requireOwnerContext } from "@/lib/ownerAuth";
import { fakeSupabase } from "@/test/fakeSupabase";
import { POST } from "./route";

vi.mock("@/lib/ownerAuth", () => ({
  requireOwnerContext: vi.fn(),
  requireOwnerCafeAccess: vi.fn(async () => null),
}));

function lookup(db: ReturnType<typeof fakeSupabase>, body: Record<string, unknown>) {
  vi.mocked(requireOwnerContext).mockResolvedValue({
    context: { ownerId: "owner", supabase: db.client },
  } as unknown as Awaited<ReturnType<typeof requireOwnerContext>>);
  return POST(
    new NextRequest("https://example.test/api/owner/lookup", {
      method: "POST",
      body: JSON.stringify({ cafeId: "cafe", ...body }),
    })
  );
}

it("lists the snacks on a booking", async () => {
  const db = fakeSupabase(({ table, columns }) => {
    if (table === "bookings") {
      // The live table has no updated_at; asking for it fails the whole query.
      return columns.includes("updated_at")
        ? { error: { message: "column bookings.updated_at does not exist" } }
        : { data: { id: "b1" } };
    }
    return { data: [{ id: "o1", item_name: "Chips" }] };
  });
  const res = await lookup(db, { shape: "orders-by-booking", bookingId: "b1" });
  expect(res.status).toBe(200);
  expect((await res.json()).rows).toEqual([{ id: "o1", item_name: "Chips" }]);
});
