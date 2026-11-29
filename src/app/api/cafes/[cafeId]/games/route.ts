import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { loadCafeGames } from "@/lib/gamePricing";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ cafeId: string }> };

/**
 * GET /api/cafes/:cafeId/games
 *
 * A café's game-specific prices (e.g. GTA 6 on PS5), for the booking page and
 * the owner's billing screen. Public: these are prices shown on the café page.
 * Through the server rather than straight from the browser because some
 * customers' internet providers block the database host.
 */
export async function GET(_request: NextRequest, { params }: RouteContext) {
  const { cafeId } = await params;
  if (!cafeId) {
    return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  }

  const games = await loadCafeGames(getSupabaseAdmin(), cafeId);
  return NextResponse.json({ games }, { headers: { "Cache-Control": "no-store" } });
}
