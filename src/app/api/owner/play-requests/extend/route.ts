import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { extendLiveSession } from "@/lib/sessionExtension";
import { toRupees } from "@/lib/wallet";

export const dynamic = "force-dynamic";

/** The most one approval may add, and the least. */
const MAX_EXTENSION_MINUTES = 3 * 60;
const MIN_EXTENSION_MINUTES = 15;

type ExtendRequestRow = {
  id: string;
  cafe_id: string;
  station_name: string;
  request_type: string;
  duration_minutes: number | null;
  amount: number | string;
  payment_method: "online" | "counter";
  status: string;
  extends_booking_id: string | null;
};

/**
 * POST /api/owner/play-requests/extend
 *
 * The owner agreeing to more time for somebody already playing.
 *
 * Body: { cafeId, requestId, action: "approve" | "decline", minutes?, reason? }
 *
 * Its own route rather than a branch of the ordinary approval, because it does
 * something different enough to be worth keeping apart: nothing is unlocked and
 * no booking is created. The booking the customer is already in grows, and the
 * machine hears about it through the ordinary sync - which sends what is now
 * left rather than what was bought, and which the agent applies without
 * restarting anything, so their game is never touched.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) return auth.response;

    const { ownerId, supabase } = auth.context;
    const body = await request.json().catch(() => ({}));

    const cafeId = String(body?.cafeId || "");
    const requestId = String(body?.requestId || "");
    const action = body?.action === "decline" ? "decline" : "approve";

    if (!cafeId || !requestId) {
      return NextResponse.json({ error: "cafeId and requestId are required" }, { status: 400 });
    }

    const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
    if (accessError) return accessError;

    const { data: found, error: loadError } = await supabase
      .from("station_play_requests")
      .select(
        "id, cafe_id, station_name, request_type, duration_minutes, amount, payment_method, status, extends_booking_id"
      )
      .eq("id", requestId)
      .eq("cafe_id", cafeId)
      .maybeSingle();

    if (loadError) {
      console.error("Could not load the extension request:", loadError.message);
      return NextResponse.json({ error: "Could not load that request." }, { status: 500 });
    }

    if (!found) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }

    const playRequest = found as ExtendRequestRow;

    if (playRequest.request_type !== "extend") {
      return NextResponse.json(
        { error: "That request is for a new session, not more time." },
        { status: 400 }
      );
    }

    if (playRequest.status !== "pending") {
      return NextResponse.json(
        { error: `This request was already ${playRequest.status}.` },
        { status: 409 }
      );
    }

    if (action === "decline") {
      const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 200) : "";

      const { error: declineError } = await supabase
        .from("station_play_requests")
        .update({
          status: "rejected",
          decline_reason: reason || null,
          decided_by: ownerId,
          decided_at: new Date().toISOString(),
        })
        .eq("id", requestId)
        .eq("status", "pending");

      if (declineError) {
        console.error("Could not decline the extension:", declineError.message);
        return NextResponse.json({ error: "Could not decline that request." }, { status: 500 });
      }

      return NextResponse.json({ success: true, status: "rejected" });
    }

    const bookingId = playRequest.extends_booking_id;
    if (!bookingId) {
      return NextResponse.json(
        { error: "That request does not say which session to extend." },
        { status: 400 }
      );
    }

    const requested = Number(body?.minutes);
    const minutes = Number.isFinite(requested) && requested > 0
      ? Math.min(MAX_EXTENSION_MINUTES, Math.max(MIN_EXTENSION_MINUTES, Math.round(requested)))
      : Math.max(MIN_EXTENSION_MINUTES, Number(playRequest.duration_minutes) || 60);

    const amount = toRupees(playRequest.amount);
    const stationName = playRequest.station_name;

    // Claimed first, exactly as a new session is: whoever's update matches
    // status = 'pending' is the one person who answered this. Two staff on two
    // phones must not both add an hour.
    const { data: claimed, error: claimError } = await supabase
      .from("station_play_requests")
      .update({ status: "approved", decided_by: ownerId, decided_at: new Date().toISOString() })
      .eq("id", requestId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claimError) {
      console.error("Could not claim the extension request:", claimError.message);
      return NextResponse.json({ error: "Could not approve that request." }, { status: 500 });
    }

    if (!claimed) {
      return NextResponse.json({ error: "Someone just answered this request." }, { status: 409 });
    }

    const undoClaim = async () => {
      await supabase
        .from("station_play_requests")
        .update({ status: "pending", decided_by: null, decided_at: null })
        .eq("id", requestId);
    };

    const extended = await extendLiveSession(supabase, { cafeId, bookingId, stationName, minutes, amount });
    if (!extended.ok) {
      await undoClaim();
      return NextResponse.json({ error: extended.error }, { status: extended.status });
    }

    await supabase
      .from("station_play_requests")
      .update({ booking_id: bookingId, approved_minutes: minutes })
      .eq("id", requestId);

    await supabase.from("station_unlock_log").insert({
      cafe_id: cafeId,
      station_name: stationName,
      action: "unlock",
      booking_id: bookingId,
      trigger_source: "lock_screen_extend",
      staff_id: ownerId,
      booking_amount: amount,
      payment_mode: playRequest.payment_method === "online" ? "upi" : "cash",
      booking_status: "in-progress",
      duration_seconds: minutes * 60,
    });

    return NextResponse.json({
      success: true,
      status: "approved",
      extended: true,
      bookingId,
      minutes,
      station: stationName,
    });
  } catch (err) {
    console.error("Unexpected error extending a session:", err);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
