import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { cleanPcReport } from "@/lib/pcActions";

export const dynamic = "force-dynamic";

/**
 * POST /api/stations/report
 *
 * A PC's details for the dashboard: its hardware and speed score (after the
 * owner presses Benchmark), the launcher accounts signed in on it and the
 * downloads running on it. Sent by the lock app with its station token.
 *
 * Body: { cafeId, stationName, specs?, launcherAccounts?, downloads? }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const identity = readStationIdentity(body);
    if (!identity) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }

    const unauthorized = requireStationToken(request, identity.cafeId, identity.stationName);
    if (unauthorized) return unauthorized;

    const supabase = getSupabaseAdmin();
    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const changes = { ...cleanPcReport(body), details_at: new Date().toISOString() };

    const { error } = await supabase
      .from("station_status")
      .update(changes)
      .eq("cafe_id", identity.cafeId)
      .eq("station_name", identity.stationName)
      .is("removed_at", null);

    if (error) {
      // Before the migration: not worth failing loudly on the PC.
      console.warn("Station report not saved:", error.message);
      return NextResponse.json({ success: false }, { status: 202 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error("Station report error:", err);
    return NextResponse.json({ error: "Could not save the report" }, { status: 500 });
  }
}
