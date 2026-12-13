import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { TOKEN_LIFETIME_SECONDS, issueUnlockToken } from "@/lib/stationUnlockTokens";

export const dynamic = "force-dynamic";

/**
 * POST /api/stations/unlock-token
 *
 * Called by the lock agent while a station sits locked. Returns a fresh
 * single-use code to draw as a QR, and the URL a customer's phone should open.
 *
 * Authenticated with the same heartbeat token as the other station routes —
 * there is no owner session on a gaming PC.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const cafeId = typeof body.cafeId === "string" ? body.cafeId.trim() : "";
    const stationName =
      typeof body.stationName === "string" ? body.stationName.trim().toLowerCase() : "";

    const unauthorized = requireStationToken(request, cafeId || null, stationName || null);
    if (unauthorized) return unauthorized;

    if (!cafeId || !stationName) {
      return NextResponse.json(
        { error: "cafeId and stationName are required" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const unknown = await requireKnownStation(supabase, { cafeId, stationName });
    if (unknown) return unknown;

    const issued = await issueUnlockToken(supabase, cafeId, stationName);
    if ("error" in issued) {
      return NextResponse.json({ error: issued.error }, { status: 500 });
    }
    const { token } = issued;

    const origin =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
      request.nextUrl.origin;

    return NextResponse.json({
      token,
      url: `${origin}/play/${token}`,
      expiresInSeconds: TOKEN_LIFETIME_SECONDS,
    });
  } catch (err) {
    console.error("Unexpected error issuing unlock token:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
