import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { sendStationCommands } from "@/lib/stationCommands";
import {
  cleanDisplayName,
  GUEST_BACKSTOP_SECONDS,
  guestSessionId,
  isPcAction,
  pickWakeHelpers,
  planPcAction,
  type PcState,
} from "@/lib/pcActions";
import { OFFLINE_AFTER_SECONDS } from "@/lib/stationOnline";

export const dynamic = "force-dynamic";

type Row = {
  station_name: string;
  status: string | null;
  session_id: string | null;
  last_seen_at: string | null;
  mac_address: string | null;
  removed_at: string | null;
};

function toState(row: Row, nowMs: number): PcState {
  const seen = row.last_seen_at ? Date.parse(row.last_seen_at) : 0;
  return {
    stationName: row.station_name,
    online: !row.removed_at && nowMs - seen < OFFLINE_AFTER_SECONDS * 1000,
    status: row.status ?? "locked",
    sessionId: row.session_id,
    macAddress: row.mac_address,
  };
}

/**
 * POST /api/owner/stations/manage
 *
 * The owner's per-PC actions other than lock and unlock (those stay in
 * /control, which keeps their audit trail).
 *
 * Body: {
 *   cafeId, stationName,
 *   action: "reboot" | "shutdown" | "add_time" | "remove_time" | "scan_apps"
 *         | "wake" | "benchmark" | "logout" | "guest"
 *         | "rename" | "remove" | "restore",
 *   minutes?: number,       // add_time / remove_time
 *   displayName?: string,   // rename; empty clears it
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) return auth.response;

    const { ownerId, supabase } = auth.context;
    const body = await request.json().catch(() => ({}));

    const cafeId = String(body?.cafeId || "");
    const stationName = String(body?.stationName || "").trim().toLowerCase();
    const action = body?.action;

    if (!cafeId || !stationName) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }
    if (!isPcAction(action)) {
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
    if (accessError) return accessError;

    const { data, error } = (await supabase
      .from("station_status")
      .select("station_name, status, session_id, last_seen_at, mac_address, removed_at")
      .eq("cafe_id", cafeId)) as { data: Row[] | null; error: { message: string } | null };

    if (error) {
      console.error("PC manage: could not read station_status:", error.message);
      return NextResponse.json(
        {
          error: /mac_address|removed_at/i.test(error.message)
            ? "PC management needs a database update (migration 20261215140000_station_management.sql)."
            : "Could not read the PCs.",
        },
        { status: 500 }
      );
    }

    const rows = data ?? [];
    const row = rows.find((r) => r.station_name === stationName);
    if (!row) {
      return NextResponse.json({ error: `${stationName.toUpperCase()} is not one of this café's PCs.` }, { status: 404 });
    }

    const now = Date.now();
    const target = toState(row, now);
    const plan = planPcAction(action, target, {
      minutes: Number(body?.minutes),
      sessionId: action === "guest" ? guestSessionId(ownerId, now) : undefined,
    });
    if (!plan.ok) {
      return NextResponse.json({ error: plan.error }, { status: 409 });
    }

    // Records only.
    if (action === "rename" || action === "remove" || action === "restore") {
      const changes =
        action === "rename"
          ? { display_name: cleanDisplayName(body?.displayName) }
          : { removed_at: action === "remove" ? new Date().toISOString() : null };

      const { error: updateError } = await supabase
        .from("station_status")
        .update(changes)
        .eq("cafe_id", cafeId)
        .eq("station_name", stationName);

      if (updateError) {
        console.error(`PC manage: ${action} failed:`, updateError.message);
        return NextResponse.json({ error: "Could not save that change." }, { status: 500 });
      }

      return NextResponse.json({ success: true, action, stationName, ...changes });
    }

    if (row.removed_at) {
      return NextResponse.json({ error: `${stationName.toUpperCase()} has been removed. Restore it first.` }, { status: 409 });
    }

    // A PC that is off cannot hear anything; its neighbours send the packet.
    const recipients =
      action === "wake"
        ? pickWakeHelpers(
            stationName,
            rows.filter((r) => !r.removed_at).map((r) => toState(r, now))
          )
        : [stationName];

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "No other PC is on to send the wake signal. Turn one PC on by hand first." },
        { status: 409 }
      );
    }

    try {
      await sendStationCommands(recipients, () => plan.command!, { cafeId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error(`PC manage: ${action} publish failed:`, err);
      return NextResponse.json({ error: `Could not reach ${stationName.toUpperCase()}: ${message}` }, { status: 502 });
    }

    console.info(`PC manage: ${ownerId.slice(0, 8)} sent ${action} for ${cafeId}/${stationName} via ${recipients.join(",")}`);

    // A guest session opens the PC like any staff unlock, so it goes in the
    // same audit trail.
    if (action === "guest") {
      const { error: logError } = await supabase.from("station_unlock_log").insert({
        cafe_id: cafeId,
        station_name: stationName,
        action: "unlock",
        booking_id: null,
        trigger_source: "staff_manual",
        staff_id: ownerId,
        booking_amount: null,
        payment_mode: null,
        booking_status: "guest",
        duration_seconds: GUEST_BACKSTOP_SECONDS,
      });
      if (logError) console.error("AUDIT WRITE FAILED for guest session:", logError.message);
    }

    return NextResponse.json({ success: true, action, stationName, via: recipients });
  } catch (err: unknown) {
    console.error("PC manage error:", err);
    return NextResponse.json({ error: "Failed to send that to the PC." }, { status: 500 });
  }
}
