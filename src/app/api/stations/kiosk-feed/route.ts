import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { chatSince, cleanMessage, orderNews, type KioskMessage, type KioskNewsItem } from "@/lib/kioskNews";
import { cleanCoverUrl } from "@/lib/kioskState";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** Today in India, as the tournaments table stores dates. */
function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/**
 * POST /api/stations/kiosk-feed - news and chat for a PC's kiosk.
 *
 * Body: { cafeId, stationName, action, ... } with the station's own token.
 *   news     - the café's posts and its upcoming tournaments.
 *   messages - { secondsPlayed } this session's chat with the counter;
 *              marks staff replies as seen.
 *   send     - { body, secondsPlayed } a message to the counter.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const identity = readStationIdentity(body);
    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;
    if (!identity) return reply({ error: "cafeId and stationName are required" }, 400);

    const supabase = getSupabaseAdmin();
    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const action = String(body?.action || "");

    if (action === "news") {
      const nowIso = new Date().toISOString();
      const [posts, tournaments] = await Promise.all([
        supabase
          .from("cafe_news")
          .select("id, title, body, image_url, pinned, created_at, expires_at")
          .eq("cafe_id", identity.cafeId)
          .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("tournaments")
          .select("id, name, game, description, tournament_date, tournament_time, prize_amount, prize_currency, status, max_participants, current_participants, created_at")
          .eq("cafe_id", identity.cafeId)
          .in("status", ["upcoming", "ongoing"])
          .gte("tournament_date", todayInIndia())
          .order("tournament_date", { ascending: true })
          .limit(5),
      ]);

      const items: KioskNewsItem[] = [
        ...(posts.data ?? []).map((row) => ({
          id: row.id as string,
          kind: "post" as const,
          title: row.title as string,
          body: (row.body as string | null) ?? null,
          imageUrl: cleanCoverUrl(row.image_url),
          pinned: row.pinned === true,
          when: null,
          createdAt: row.created_at as string,
        })),
        ...(tournaments.data ?? []).map((row) => {
          const prize = Number(row.prize_amount) || 0;
          const details = [row.game, prize > 0 ? `Prize ${row.prize_currency || "₹"}${prize.toLocaleString("en-IN")}` : null, row.description]
            .filter(Boolean)
            .join(" · ");
          return {
            id: `t-${row.id}`,
            kind: "tournament" as const,
            status: row.status,
            capacity: row.max_participants,
            entered: row.current_participants,
            title: row.name as string,
            body: details || null,
            imageUrl: null,
            // Coming up soon matters more than a week-old post.
            pinned: true,
            when: [row.tournament_date, row.tournament_time].filter(Boolean).join(" "),
            createdAt: row.created_at as string,
            date: (row.tournament_date as string | null) ?? null,
            time: (row.tournament_time as string | null) ?? null,
            game: (row.game as string | null) ?? null,
            prize: prize > 0 ? `${row.prize_currency || "₹"}${prize.toLocaleString("en-IN")}` : null,
          };
        }),
      ];

      return reply({ items: orderNews(items) });
    }

    if (action === "messages" || action === "send") {
      const since = chatSince(body?.secondsPlayed).toISOString();

      if (action === "send") {
        const text = cleanMessage(body?.body);
        if (!text) return reply({ error: "Type a message first." }, 400);

        // Enough to ask for help a few times; not enough to flood the counter.
        const { count } = await supabase
          .from("kiosk_messages")
          .select("id", { count: "exact", head: true })
          .eq("cafe_id", identity.cafeId)
          .eq("station_name", identity.stationName)
          .eq("sender", "customer")
          .gte("created_at", new Date(Date.now() - 60_000).toISOString());
        if ((count ?? 0) >= 5) return reply({ error: "Slow down a little - staff have your messages." }, 429);

        const booking = await findLiveBookingForStation(supabase, identity.cafeId, identity.stationName);
        const { error } = await supabase.from("kiosk_messages").insert({
          cafe_id: identity.cafeId,
          station_name: identity.stationName,
          booking_id: booking?.id ?? null,
          sender: "customer",
          body: text,
        });
        if (error) {
          console.error("Could not save kiosk message:", error.message);
          return reply({ error: "Could not send. Please ask at the counter." }, 500);
        }
      }

      const { data, error } = await supabase
        .from("kiosk_messages")
        .select("id, sender, body, created_at, read_at")
        .eq("cafe_id", identity.cafeId)
        .eq("station_name", identity.stationName)
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .limit(100);
      if (error) return reply({ error: "Could not load messages." }, 500);

      // The customer has seen staff's replies now.
      if (action === "messages" && body?.markRead === true) {
        await supabase
          .from("kiosk_messages")
          .update({ read_at: new Date().toISOString() })
          .eq("cafe_id", identity.cafeId)
          .eq("station_name", identity.stationName)
          .eq("sender", "staff")
          .is("read_at", null)
          .gte("created_at", since);
      }

      const messages: KioskMessage[] = (data ?? []).map((row) => ({
        id: row.id as string,
        sender: row.sender === "staff" ? "staff" : "customer",
        body: row.body as string,
        createdAt: row.created_at as string,
        seen: row.sender === "customer" ? Boolean(row.read_at) : undefined,
      }));
      return reply({ messages });
    }

    return reply({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("Kiosk feed error:", err);
    return reply({ error: "Internal server error" }, 500);
  }
}
