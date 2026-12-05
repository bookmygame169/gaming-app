import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireUser } from "@/lib/userAuth";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ bookingId: string }> };

/**
 * GET /api/bookings/:bookingId
 *
 * One of the signed-in customer's bookings, with its tickets and its café,
 * for the booking page.
 *
 * The page used to make four reads straight from the customer's phone, each
 * waiting for the one before: the booking, who am I, its tickets, its café.
 * Here they are one request, and the tickets and café are read together.
 *
 * Someone else's booking answers 404, the same as one that does not exist,
 * so a guessed id tells nobody anything.
 */
export async function GET(request: NextRequest, { params }: RouteContext) {
  const { userId, response: authResponse } = await requireUser(request);
  if (authResponse) return authResponse;

  const { bookingId } = await params;
  if (!bookingId) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

  const supabase = getSupabaseAdmin();

  const { data: booking, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Could not load booking:", error.message);
    return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  }
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });

  const [itemsResult, cafeResult] = await Promise.all([
    supabase.from("booking_items").select("*").eq("booking_id", bookingId),
    booking.cafe_id
      ? supabase
          .from("cafes")
          .select("id, name, slug, cover_url, phone, google_maps_url, instagram_url, address, upi_id, upi_display_name")
          .eq("id", booking.cafe_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (itemsResult.error) {
    console.error("Could not load booking items:", itemsResult.error.message);
    return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  }

  return NextResponse.json(
    {
      booking,
      items: itemsResult.data ?? [],
      cafe: cafeResult.error ? null : cafeResult.data ?? null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
