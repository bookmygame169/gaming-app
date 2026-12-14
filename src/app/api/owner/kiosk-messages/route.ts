import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { cleanMessage } from "@/lib/kioskNews";

export const dynamic = "force-dynamic";

type Row = { id: string; station_name: string; sender: string; body: string; read_at: string | null; created_at: string };

/**
 * GET /api/owner/kiosk-messages?cafeId=... - chats with the PCs over the
 * last 12 hours, one thread per station, threads with unread messages first.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const { data, error } = await supabase
    .from("kiosk_messages")
    .select("id, station_name, sender, body, read_at, created_at")
    .eq("cafe_id", cafeId)
    .gte("created_at", new Date(Date.now() - 12 * 3600 * 1000).toISOString())
    .order("created_at", { ascending: true })
    .limit(500);

  // Before the migration runs, say nothing rather than break the dashboard.
  if (error) return NextResponse.json({ threads: [], unavailable: true });

  const byStation = new Map<string, Row[]>();
  for (const row of (data ?? []) as Row[]) {
    const list = byStation.get(row.station_name) ?? [];
    list.push(row);
    byStation.set(row.station_name, list);
  }

  const threads = Array.from(byStation, ([stationName, rows]) => ({
    stationName,
    unread: rows.filter((r) => r.sender === "customer" && !r.read_at).length,
    lastAt: rows[rows.length - 1].created_at,
    messages: rows.slice(-30).map((r) => ({ id: r.id, sender: r.sender, body: r.body, createdAt: r.created_at })),
  })).sort((a, b) => (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0) || b.lastAt.localeCompare(a.lastAt));

  return NextResponse.json({ threads });
}

/**
 * POST /api/owner/kiosk-messages
 *   { cafeId, stationName, body }        - reply to a PC
 *   { cafeId, stationName, action: "read" } - mark that PC's messages as seen
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = await request.json().catch(() => ({}));
  const cafeId = String(body?.cafeId || "");
  const stationName = String(body?.stationName || "").trim().toLowerCase();
  if (!cafeId || !stationName) {
    return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
  }
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const markRead = () =>
    supabase
      .from("kiosk_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("cafe_id", cafeId)
      .eq("station_name", stationName)
      .eq("sender", "customer")
      .is("read_at", null);

  if (body?.action === "read") {
    const { error } = await markRead();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  const text = cleanMessage(body?.body);
  if (!text) return NextResponse.json({ error: "Type a reply first." }, { status: 400 });

  const { error } = await supabase.from("kiosk_messages").insert({
    cafe_id: cafeId,
    station_name: stationName,
    sender: "staff",
    body: text,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Replying means it was read.
  await markRead();
  return NextResponse.json({ ok: true });
}
