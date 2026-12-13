import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { consoleTypeOf } from "@/lib/stationPlayPricing";

export const dynamic = "force-dynamic";

/**
 * POST /api/owner/stations/qr-sticker
 *
 * The printed QR for a PS5 station: the one way a customer can pay for a PS5
 * kept in rest mode, since it has no screen of ours to draw a code on.
 *
 * Body: { cafeId, stationName, replace?: boolean }
 * Returns the station's live sticker, creating one the first time. With
 * replace, the old sticker stops working and a new one is made (for a sticker
 * that was peeled off, damaged or photographed).
 *
 * PS5 stations only. A PC shows a fresh code on its own lock screen, which is
 * stronger, and a fixed sticker would only weaken it.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) return auth.response;
    const { ownerId, supabase } = auth.context;

    const body = await request.json().catch(() => ({}));
    const cafeId = String(body?.cafeId || "");
    const stationName = String(body?.stationName || "").trim().toLowerCase();
    const replace = body?.replace === true;

    if (!cafeId || !stationName) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }
    if (consoleTypeOf(stationName) !== "ps5") {
      return NextResponse.json(
        { error: "Printed QR stickers are for PS5 stations. PCs show their own code on the lock screen." },
        { status: 400 }
      );
    }

    const accessResponse = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
    if (accessResponse) return accessResponse;

    if (replace) {
      const { error } = await supabase
        .from("station_qr_stickers")
        .update({ revoked_at: new Date().toISOString() })
        .eq("cafe_id", cafeId)
        .eq("station_name", stationName)
        .is("revoked_at", null);
      if (error) {
        console.error("Could not retire the old sticker:", error.message);
        return NextResponse.json({ error: "Could not replace the sticker" }, { status: 500 });
      }
    } else {
      const { data: existing, error } = await supabase
        .from("station_qr_stickers")
        .select("code, created_at")
        .eq("cafe_id", cafeId)
        .eq("station_name", stationName)
        .is("revoked_at", null)
        .maybeSingle();
      if (error) {
        console.error("Could not read the sticker:", error.message);
        return NextResponse.json(
          {
            error:
              "Could not load the QR sticker. If this is the first time, the station_qr_stickers " +
              "table may not exist yet — run migration 20261213120000_add_station_qr_stickers.sql.",
          },
          { status: 500 }
        );
      }
      if (existing) return NextResponse.json(stickerResponse(request, existing.code, existing.created_at));
    }

    // 18 random bytes: 24 URL-safe characters. Short enough to keep the QR
    // easy to scan from a small sticker, far too many to guess.
    const code = randomBytes(18).toString("base64url");
    const { data, error } = await supabase
      .from("station_qr_stickers")
      .insert({ cafe_id: cafeId, station_name: stationName, code, created_by: ownerId })
      .select("code, created_at")
      .single();

    if (error || !data) {
      // Two owners pressing at once hit the one-live-sticker index; the
      // second simply reads what the first made.
      const { data: raced } = await supabase
        .from("station_qr_stickers")
        .select("code, created_at")
        .eq("cafe_id", cafeId)
        .eq("station_name", stationName)
        .is("revoked_at", null)
        .maybeSingle();
      if (raced) return NextResponse.json(stickerResponse(request, raced.code, raced.created_at));
      console.error("Could not create a sticker:", error?.message);
      return NextResponse.json({ error: "Could not create the QR sticker" }, { status: 500 });
    }

    return NextResponse.json(stickerResponse(request, data.code, data.created_at));
  } catch (err) {
    console.error("QR sticker error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

function stickerResponse(request: NextRequest, code: string, createdAt: string) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || request.nextUrl.origin;
  return { code, url: `${origin}/play/s/${code}`, createdAt };
}
