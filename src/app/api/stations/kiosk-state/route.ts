import { loadRepairs } from "@/lib/kioskCoverRepair";
import { release } from "@/lib/kioskHealth";
import { oldestLiveTimer } from "@/lib/sessionEnd";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { getWalletBalance } from "@/lib/wallet";
import { buildKioskCustomer, cleanCoverUrl, type KioskState } from "@/lib/kioskState";

export const dynamic = "force-dynamic";

/**
 * POST /api/stations/kiosk-state
 *
 * What the kiosk screen on a gaming PC shows about the session in progress:
 * the café's name, and for the customer sitting there, a first name, their
 * wallet balance at this café and any membership hours.
 *
 * Asked by the kiosk page running inside the lock agent, with that station's
 * own token. The agent stays the authority on whether the PC is locked and how
 * long is left - this only puts a name and a balance beside it.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const identity = readStationIdentity(body);
    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;

    if (!identity) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const [
      repairs,
      { data: cafe },
      booking,
      { data: subscription, error: planError },
      { data: station },
      { data: coverRows },
    ] = await Promise.all([
      Promise.race([
        loadRepairs(identity.cafeId, identity.stationName).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]),
      supabase.from("cafes").select("name").eq("id", identity.cafeId).maybeSingle(),
      findLiveBookingForStation(supabase, identity.cafeId, identity.stationName, true),
      supabase
        .from("subscriptions")
        .select("hours_remaining, is_unlimited, membership_plans(name)")
        .eq("cafe_id", identity.cafeId)
        .eq("assigned_console_station", identity.stationName)
        .eq("timer_active", true)
        // No sitting lasts a day. An older timer is one that was never
        // stopped: its plan must not greet the next customer, nor keep this
        // PC from ever counting as idle.
        .gte("timer_start_time", oldestLiveTimer())
        .limit(1)
        .maybeSingle(),
      supabase
        .from("station_status")
        .select("status,session_id,last_seen_at")
        .eq("cafe_id", identity.cafeId)
        .eq("station_name", identity.stationName)
        .maybeSingle(),
      supabase
        .from("cafe_pc_games")
        .select("name, cover_url")
        .eq("cafe_id", identity.cafeId)
        .eq("active", true)
        .not("cover_url", "is", null),
    ]);

    const covers: Record<string, string> = {};
    for (const row of (coverRows ?? []) as { name: string | null; cover_url: string | null }[]) {
      const url = cleanCoverUrl(row.cover_url);
      if (row.name && url) covers[row.name.trim().toLowerCase()] = url;
    }

    let customer = null;
    if (booking || subscription) {
      const walletBalance = booking?.customerPhone
        ? await getWalletBalance(supabase, identity.cafeId, booking.customerPhone)
        : 0;

      const planRow = subscription
        ? ((Array.isArray(subscription.membership_plans)
            ? subscription.membership_plans[0]
            : subscription.membership_plans) as { name?: string | null } | null)
        : null;

      customer = buildKioskCustomer({
        customerName: booking?.customerName ?? null,
        walletBalance,
        plan: subscription
          ? {
              name: planRow?.name ?? null,
              hoursRemaining: Number(subscription.hours_remaining) || 0,
              unlimited: subscription.is_unlimited === true,
            }
          : null,
      });
    }

    // Older pages only read "covers". Send repairs there so even an open
    // session can recover without restarting. Updated pages retain each
    // revision in memory, independently of owner settings and native media.
    if (repairs && typeof body.artVersion !== "string") {
      for (const [name, uri] of Object.entries(repairs.images)) covers[name] ??= uri;
    }
    const state: KioskState = {
      repairs:
        typeof body.artVersion === "string" && repairs && body.artVersion !== repairs.version
          ? repairs
          : undefined,
      release,
      idle:
        !booking &&
        !subscription &&
        !planError &&
        station?.status === "locked" &&
        !station.session_id &&
        Date.now() - Date.parse(station.last_seen_at) < 90000,
      bookingId: booking?.id ?? null,
      cafeName: (cafe?.name as string | undefined) ?? null,
      stationName: identity.stationName,
      customer,
      covers,
    };

    return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("Unexpected error loading kiosk state:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
