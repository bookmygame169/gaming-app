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

/** Picture hosts the kiosk may load through us, and nothing else. */
function isCoverHost(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  return (
    host === "shared.akamai.steamstatic.com" ||
    host === "cdn.akamai.steamstatic.com" ||
    host === "steamcdn-a.akamaihd.net" ||
    host === "cdn.cloudflare.steamstatic.com" ||
    host === "cdn2.unrealengine.com" ||
    host === "store-images.s-microsoft.com" ||
    (host.endsWith(".supabase.co") && url.pathname.startsWith("/storage/v1/object/public/"))
  );
}

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * The picture itself, from our own address. Café PCs show covers they hold
 * on disk but none fetched from Steam's or Epic's servers, while they always
 * reach this site, so the kiosk loads every cover through here.
 */
async function sendPicture(address: string): Promise<NextResponse | null> {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (!isCoverHost(url)) return null;

  const res = await steamFetch(url.toString());
  const type = res?.headers.get("content-type") ?? "";
  if (!res || !type.startsWith("image/")) return null;
  const bytes = await res.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return null;
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Cache-Control": `public, s-maxage=${7 * DAY}, max-age=${DAY}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * GET /api/kiosk/cover?src=https://cdn2.unrealengine.com/...
 * GET /api/kiosk/cover?appId=739630
 * GET /api/kiosk/cover?name=Phasmophobia
 *
 * Steam's tall cover for a game, sent from our own address: by its Steam id when the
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
    const src = params.get("src");
    if (src) return (await sendPicture(src)) ?? notFound();

    let appId = /^\d{1,10}$/.test(rawId) ? Number(rawId) : null;
    if (appId === null) {
      if (!normalizeGameName(name)) return notFound();
      appId = await appIdByName(name);
      if (appId === null) return notFound();
    }

    const cover = (await exactCover(appId)) ?? steamTallCover(appId);
    return (await sendPicture(cover)) ?? notFound();
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
