import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireUser } from "@/lib/userAuth";
import { enforceRateLimit } from "@/lib/ratelimit";
import { issueUnlockToken } from "@/lib/stationUnlockTokens";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ code: string }> };

/**
 * POST /api/play/sticker/<code>
 *
 * A signed-in customer has scanned the printed QR on a PS5 station. Returns a
 * fresh single-use token for that station; the phone then opens the ordinary
 * /play/<token> page, where they pay (or start on their plan) exactly as on a
 * PC. Nothing is unlocked here.
 *
 * Signed-in only, so the code is not spent while someone is still on the
 * login page, and rate limited, since each call writes a row.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { response: authResponse } = await requireUser(request);
    if (authResponse) return authResponse;

    const limited = await enforceRateLimit(request, null, 20, 10 * 60 * 1000);
    if (limited) return limited;

    const { code } = await params;
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code || "")) {
      return NextResponse.json({ error: "This QR code is not valid." }, { status: 404 });
    }

    const supabase = getSupabaseAdmin();
    const { data: sticker, error } = await supabase
      .from("station_qr_stickers")
      .select("cafe_id, station_name, revoked_at")
      .eq("code", code)
      .maybeSingle();

    if (error) {
      console.error("Sticker lookup failed:", error.message);
      return NextResponse.json({ error: "Could not read this QR code" }, { status: 500 });
    }
    if (!sticker) {
      return NextResponse.json({ error: "This QR code is not valid." }, { status: 404 });
    }
    if (sticker.revoked_at) {
      return NextResponse.json(
        { error: "This QR sticker has been replaced. Please ask at the counter." },
        { status: 410 }
      );
    }

    const issued = await issueUnlockToken(supabase, sticker.cafe_id, sticker.station_name);
    if ("error" in issued) {
      return NextResponse.json({ error: issued.error }, { status: 500 });
    }

    return NextResponse.json({ token: issued.token });
  } catch (err) {
    console.error("Unexpected error reading a QR sticker:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
