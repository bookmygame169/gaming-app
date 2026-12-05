import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireUser } from "@/lib/userAuth";

export const dynamic = "force-dynamic";

/**
 * GET /api/bookings/mine
 *
 * The signed-in customer's last 50 bookings, each with its café, for the
 * My bookings screen.
 *
 * The screen used to ask three things straight from the customer's phone,
 * one after the other: who am I, my bookings, then their cafés. That was
 * three trips to the database host (which some providers block) before
 * anything showed. Here it is one request, answered next to the database.
 *
 * 401 when not signed in, so the screen can send them to log in rather than
 * calling it an error.
 */
export async function GET(request: NextRequest) {
  const { userId, response: authResponse } = await requireUser(request);
  if (authResponse) return authResponse;

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("bookings")
    .select("*, cafe:cafes(id, name, slug, address, city, cover_url)")
    .eq("user_id", userId)
    .order("booking_date", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Could not load customer bookings:", error.message);
    return NextResponse.json({ error: "Could not load your bookings." }, { status: 500 });
  }

  return NextResponse.json({ bookings: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
