import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { bestCoverMatch, isNotAGame, steamTallCover, type CoverCandidate } from "@/lib/gameCovers";

export const dynamic = "force-dynamic";

const MAX_RESULTS = 8;

type SteamSearchItem = { type?: string; name?: string; id?: number };

async function withTimeout(url: string, init: RequestInit & { next?: { revalidate: number } }, ms: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Some store entries have no tall cover; those are dropped rather than shown broken. */
async function hasCover(url: string): Promise<boolean> {
  try {
    const res = await withTimeout(url, { method: "HEAD", next: { revalidate: 86400 } }, 3000);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * GET /api/owner/game-covers?cafeId=&q=
 *
 * Covers on Steam for a game name, for the owner to pick from in the PC game
 * menu editor. Owner-only, and asked through this server rather than from the
 * browser because the cafés' ISP blocks a lot of outside hosts.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  const query = (request.nextUrl.searchParams.get("q") || "").trim().slice(0, 80);
  if (!cafeId || !query) {
    return NextResponse.json({ error: "cafeId and q are required" }, { status: 400 });
  }

  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  try {
    const res = await withTimeout(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&cc=IN&l=english`,
      { next: { revalidate: 86400 } },
      6000
    );
    if (!res.ok) throw new Error(`Steam answered ${res.status}`);
    const data = (await res.json()) as { items?: SteamSearchItem[] };

    const found = (data.items ?? [])
      .filter((item) => item.type === "app" && typeof item.id === "number" && item.name && !isNotAGame(item.name))
      .slice(0, MAX_RESULTS)
      .map((item) => ({ appId: item.id as number, name: item.name as string, cover: steamTallCover(item.id as number) }));

    const checked = await Promise.all(found.map(async (c) => ((await hasCover(c.cover)) ? c : null)));
    const results = checked.filter((c): c is CoverCandidate => c !== null);

    return NextResponse.json({ results, best: bestCoverMatch(query, results)?.appId ?? null });
  } catch (err) {
    console.error("Cover search failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "Could not reach Steam to search covers. Try again, or upload an image." },
      { status: 502 }
    );
  }
}
