import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { cleanNewsInput } from "@/lib/kioskNews";

export const dynamic = "force-dynamic";

/** GET /api/owner/kiosk-news?cafeId=... - the café's posts for its PC kiosks, newest first. */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const { data, error } = await supabase
    .from("cafe_news")
    .select("id, title, body, image_url, pinned, expires_at, created_at")
    .eq("cafe_id", cafeId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: "Could not load news." }, { status: 500 });
  return NextResponse.json({ posts: data ?? [] });
}

/** POST /api/owner/kiosk-news  { cafeId, title, body?, imageUrl?, pinned?, expiresAt? } */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = await request.json().catch(() => ({}));
  const cafeId = String(body?.cafeId || "");
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const input = cleanNewsInput(body);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });

  const { data, error } = await supabase
    .from("cafe_news")
    .insert({
      cafe_id: cafeId,
      title: input.title,
      body: input.body,
      image_url: input.imageUrl,
      pinned: input.pinned,
      expires_at: input.expiresAt,
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ id: data.id });
}

/** DELETE /api/owner/kiosk-news?id=... */
export async function DELETE(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const id = request.nextUrl.searchParams.get("id") || "";
  const { data: post } = await supabase.from("cafe_news").select("id, cafe_id").eq("id", id).maybeSingle();
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, post.cafe_id as string);
  if (accessError) return accessError;

  const { error } = await supabase.from("cafe_news").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
