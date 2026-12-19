import { NextRequest, NextResponse } from "next/server";
import { sendPicture, steamPicture } from "@/lib/kioskSteamArt";

/**
 * GET /api/kiosk/cover?src=https://cdn2.unrealengine.com/...
 * GET /api/kiosk/cover?appId=739630
 * GET /api/kiosk/cover?name=Phasmophobia
 *
 * Steam's tall cover for a game, sent from our own address: by its Steam id when the
 * PC knows it, else found by name. A fallback for tiles with no picture from
 * the PC. Only a clear name match counts, since a wrong
 * cover is worse than none; anything else is a 404 and the tile keeps its
 * plain look.
 *
 * Public because the kiosk page calls it from an <img>, and it reveals
 * nothing Steam's own store does not. Cached for a day.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawId = params.get("appId") ?? "";
  const name = (params.get("name") ?? "").trim().slice(0, 120);

  const notFound = () =>
    new NextResponse(null, { status: 404, headers: { "Cache-Control": `public, max-age=0, s-maxage=60` } });

  try {
    const src = params.get("src");
    if (src) return (await sendPicture(src)) ?? notFound();

    return (await steamPicture(rawId, name, params.get("kind") === "icon")) ?? notFound();
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
