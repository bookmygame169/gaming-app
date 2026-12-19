import { NextRequest, NextResponse } from "next/server";
import { bestCoverMatch, isNotAGame, normalizeGameName, steamTallCover, type CoverCandidate } from "@/lib/gameCovers";

type SteamSearchItem = { type?: string; name?: string; id?: number };
type StoreItem = {
  appid?: number;
  assets?: { asset_url_format?: string; library_capsule?: string };
};

const DAY = 86400;
const ASSET_BASE = "https://shared.akamai.steamstatic.com/store_item_assets/";

async function steamFetch(url: string): Promise<Response | null> {
  // Twice: Steam's store API answers a busy moment with an error, and a tile
  // that gets one keeps its plain look for the rest of the session.
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { signal: controller.signal, next: { revalidate: DAY } });
      if (res.ok) return res;
    } catch {
      // try again
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * The exact address of a game's tall cover. Newer games keep it under a
 * hashed folder (apps/3751260/<hash>/library_capsule.jpg), so the plain
 * apps/<id>/library_600x900.jpg address is a 404 for them.
 */
async function exactCover(appId: number): Promise<string | null> {
  const input = JSON.stringify({
    ids: [{ appid: appId }],
    context: { language: "english", country_code: "IN" },
    data_request: { include_assets: true },
  });
  const res = await steamFetch(
    `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(input)}`
  );
  if (!res) return null;
  const data = (await res.json().catch(() => null)) as { response?: { store_items?: StoreItem[] } } | null;
  const assets = data?.response?.store_items?.[0]?.assets;
  if (!assets?.asset_url_format || !assets.library_capsule) return null;
  return ASSET_BASE + assets.asset_url_format.replace("${FILENAME}", assets.library_capsule);
}

async function appIdByName(name: string): Promise<number | null> {
  // "Rocket League®" finds nothing on Steam's search; "Rocket League" does.
  const term = name.replace(/[™®©]/g, "").trim();
  const res = await steamFetch(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&cc=IN&l=english`
  );
  if (!res) return null;
  const data = (await res.json().catch(() => null)) as { items?: SteamSearchItem[] } | null;
  const candidates: CoverCandidate[] = (data?.items ?? [])
    .filter((item) => item.type === "app" && typeof item.id === "number" && item.name && !isNotAGame(item.name))
    .map((item) => ({ appId: item.id as number, name: item.name as string, cover: steamTallCover(item.id as number) }));
  return bestCoverMatch(name, candidates)?.appId ?? null;
}

/**
 * GET /api/kiosk/cover?appId=739630
 * GET /api/kiosk/cover?name=Phasmophobia
 *
 * Sends the kiosk to Steam's tall cover for a game: by its Steam id when the
 * PC knows it, else found by name. A fallback for tiles with no picture from
 * the PC. Only a clear name match counts (see bestCoverMatch), since a wrong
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
    new NextResponse(null, { status: 404, headers: { "Cache-Control": `public, s-maxage=${DAY}` } });

  try {
    let appId = /^\d{1,10}$/.test(rawId) ? Number(rawId) : null;
    if (appId === null) {
      if (!normalizeGameName(name)) return notFound();
      appId = await appIdByName(name);
      if (appId === null) return notFound();
    }

    const cover = (await exactCover(appId)) ?? steamTallCover(appId);
    return NextResponse.redirect(cover, {
      status: 302,
      headers: { "Cache-Control": `public, s-maxage=${DAY}, max-age=${DAY}` },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
