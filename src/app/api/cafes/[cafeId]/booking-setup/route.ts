import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { loadCafeGames } from "@/lib/gamePricing";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ cafeId: string }> };

const CAFE_COLUMNS =
  "id, name, slug, cover_url, phone, offers, hourly_price, opening_hours, ps5_count, ps4_count, xbox_count, pc_count, " +
  "pool_count, snooker_count, arcade_count, vr_count, steering_wheel_count, racing_sim_count";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/cafes/:cafeIdOrSlug/booking-setup
 *
 * Everything the booking screen needs before it can draw: the café, its price
 * list and its game prices, in one answer.
 *
 * The screen used to read the café and then the price list straight from the
 * database, one after the other, from the customer's phone - two trips to the
 * database host, which some Indian internet providers block outright. Here
 * the three reads run together on the server, next to the database.
 *
 * Public: these are the prices shown on the café page.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { cafeId: param } = await params;
  if (!param || param.length > 200) {
    return NextResponse.json({ error: "cafe is required" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const isUuid = UUID.test(param);

  const cafeRead = supabase
    .from("cafes")
    .select(CAFE_COLUMNS)
    .eq(isUuid ? "id" : "slug", param)
    .maybeSingle();

  // With an id in hand the price lists need not wait for the café row.
  const [cafeResult, pricingResult, games] = await Promise.all([
    cafeRead,
    isUuid
      ? supabase.from("console_pricing").select("console_type, quantity, duration_minutes, price").eq("cafe_id", param)
      : Promise.resolve(null),
    isUuid ? loadCafeGames(supabase, param) : Promise.resolve(null),
  ]);

  if (cafeResult.error || !cafeResult.data) {
    return NextResponse.json({ error: "This café could not be found." }, { status: 404 });
  }

  const cafe = cafeResult.data as unknown as { id: string };

  // Reached by its slug: the id is only known now.
  const [pricing, cafeGames] = isUuid
    ? [pricingResult, games]
    : await Promise.all([
        supabase.from("console_pricing").select("console_type, quantity, duration_minutes, price").eq("cafe_id", cafe.id),
        loadCafeGames(supabase, cafe.id),
      ]);

  return NextResponse.json(
    {
      cafe: cafeResult.data,
      pricing: pricing?.data ?? [],
      games: cafeGames ?? [],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
