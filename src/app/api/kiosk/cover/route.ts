import { NextRequest, NextResponse } from "next/server";
import { bestCoverMatch, isNotAGame, normalizeGameName, steamTallCover, type CoverCandidate } from "@/lib/gameCovers";

type SteamSearchItem = { type?: string; name?: string; id?: number };

const DAY = 86400;

/**
 * GET /api/kiosk/cover?name=Phasmophobia
 *
 * Sends the kiosk to Steam's tall cover for a game, found by its name. The
 * last fallback for a tile with no other picture: a game installed outside
 * Steam, or one whose art the PC never cached. Only a clear match counts
 * (see bestCoverMatch), since a wrong cover is worse than none; anything else
 * is a 404 and the tile keeps its plain look.
 *
 * Public because the kiosk page calls it from an <img>, and it reveals
 * nothing but what Steam's own store search does. Cached for a day.
 */
export async function GET(request: NextRequest) {
  const name = (request.nextUrl.searchParams.get("name") ?? "").trim().slice(0, 120);
  if (!normalizeGameName(name)) {
    return new NextResponse(null, { status: 404 });
  }

  const notFound = () =>
    new NextResponse(null, { status: 404, headers: { "Cache-Control": `public, s-maxage=${DAY}` } });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      res = await fetch(
        `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&cc=IN&l=english`,
        { signal: controller.signal, next: { revalidate: DAY } }
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return new NextResponse(null, { status: 502 });

    const data = (await res.json()) as { items?: SteamSearchItem[] };
    const candidates: CoverCandidate[] = (data.items ?? [])
      .filter((item) => item.type === "app" && typeof item.id === "number" && item.name && !isNotAGame(item.name))
      .map((item) => ({ appId: item.id as number, name: item.name as string, cover: steamTallCover(item.id as number) }));

    const best = bestCoverMatch(name, candidates);
    if (!best) return notFound();

    return NextResponse.redirect(best.cover, {
      status: 302,
      headers: { "Cache-Control": `public, s-maxage=${DAY}, max-age=${DAY}` },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
