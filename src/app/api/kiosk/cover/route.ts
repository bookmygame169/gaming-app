import { NextRequest, NextResponse } from "next/server";
import { isNotAGame, steamTallCover } from "@/lib/gameCovers";

import { artworkId, artworkKey, artworkName } from "@/lib/kioskArt";

type SteamSearchItem = { type?: string; name?: string; id?: number };
type StoreItem = {
  appid?: number;
  assets?: { asset_url_format?: string; library_capsule?: string; community_icon?: string; header?: string };
};

const DAY = 86400;
const ASSET_BASE = "https://shared.akamai.steamstatic.com/store_item_assets/";

async function steamFetch(url: string, ttl = DAY): Promise<Response | null> {
  // Twice: Steam's store API answers a busy moment with an error, and a tile
  // that gets one keeps its plain look for the rest of the session.
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { signal: controller.signal, next: { revalidate: ttl } });
      if (res.ok) return res;
      if (res.status === 404) return null;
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
async function artworkSources(appId: number, icon: boolean): Promise<string[]> {
  const input = JSON.stringify({
    ids: [{ appid: appId }],
    context: { language: "english", country_code: "IN" },
    data_request: { include_assets: true },
  });
  const res = await steamFetch(
    `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(input)}`
  );
  if (!res) return [];
  const data = (await res.json().catch(() => null)) as { response?: { store_items?: StoreItem[] } } | null;
  const assets = data?.response?.store_items?.[0]?.assets;
  const urls: string[] = [];
  if (icon && assets?.community_icon && /^[a-f0-9]{40}$/i.test(assets.community_icon)) {
    urls.push(`https://shared.akamai.steamstatic.com/community_assets/images/apps/${appId}/${assets.community_icon}.jpg`);
  }
  for (const file of [assets?.library_capsule, assets?.header]) {
    if (file && assets?.asset_url_format) urls.push(ASSET_BASE + assets.asset_url_format.replace("${FILENAME}", file));
  }
  return urls;
}

async function appIdByName(name: string): Promise<number | null> {
  const verified = artworkId(name);
  if (verified) return verified;
  const cleaned = artworkName(name);
  const key = artworkKey(cleaned);
  if (!key) return null;
  for (const term of new Set([cleaned, name.replace(/[™®©]/g, "").trim()])) {
    const res = await steamFetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&cc=IN&l=english`, 300
    );
    if (!res) continue;
    const data = (await res.json().catch(() => null)) as { items?: SteamSearchItem[] } | null;
    const matches = (data?.items ?? []).filter(item =>
      item.type === "app" && typeof item.id === "number" && item.name &&
      !isNotAGame(item.name) && artworkKey(item.name) === key
    );
    if (matches.length) return matches.length === 1 ? matches[0].id ?? null : null;
  }
  return null;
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
  const bytes = await res.arrayBuffer().catch(() => null);
  if (!bytes) return null;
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

    let appId = /^\d{1,10}$/.test(rawId) ? Number(rawId) : null;
    if (appId === null) {
      if (!name) return notFound();
      appId = await appIdByName(name);
      if (appId === null) return notFound();
    }

    const sources = await artworkSources(appId, params.get("kind") === "icon");
    for (const url of new Set([...sources, steamTallCover(appId)])) {
      const picture = await sendPicture(url);
      if (picture) return picture;
    }
    return notFound();
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
