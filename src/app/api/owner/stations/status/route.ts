import { readReports } from "@/lib/kioskReports";
import { release, type HealthReport } from "@/lib/kioskHealth";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { fetchLatestAgentVersion, isOlderVersion } from "@/lib/agentVersion";

export const dynamic = "force-dynamic";

/**
 * How long without a heartbeat before a station counts as offline.
 *
 * Agents report every 30 seconds, so 90 covers two missed beats — long enough
 * that a brief network hiccup does not show a false alarm, short enough that a
 * killed agent is noticed quickly.
 */
const OFFLINE_AFTER_SECONDS = 90;

type StationStatusRow = {
  station_name: string;
  agent_version?: string | null;
  display_name?: string | null;
  mac_address?: string | null;
  seconds_left?: number | null;
  removed_at?: string | null;
  specs?: unknown;
  launcher_accounts?: unknown;
  downloads?: unknown;
  details_at?: string | null;
  status: string;
  session_id: string | null;
  last_seen_at: string;
};

/**
 * GET /api/owner/stations/status?cafeId=...
 *
 * What each station last reported about itself.
 *
 * `online` is derived here rather than stored, since "offline" is the absence of
 * news — nothing writes a row to say a machine stopped talking.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireOwnerContext(request);
    if (auth.response) return auth.response;

    const { ownerId, supabase } = auth.context;
    const { searchParams } = new URL(request.url);

    const cafeId = searchParams.get("cafeId") || "";
    if (!cafeId) {
      return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
    }

    const accessResponse = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
    if (accessResponse) return accessResponse;

    // Typed as optional so the fallback below, which cannot select it, still
    // satisfies the same shape.
    type StatusRow = {
      station_name: string;
      status: string | null;
      session_id: string | null;
      last_seen_at: string | null;
      agent_version?: string | null;
      display_name?: string | null;
      mac_address?: string | null;
      seconds_left?: number | null;
      removed_at?: string | null;
      specs?: unknown;
      launcher_accounts?: unknown;
      downloads?: unknown;
      details_at?: string | null;
    };

    let { data, error } = (await supabase
      .from("station_status")
      .select("station_name, status, session_id, last_seen_at, agent_version, display_name, mac_address, seconds_left, removed_at, specs, launcher_accounts, downloads, details_at")
      .eq("cafe_id", cafeId)) as { data: StatusRow[] | null; error: { message: string } | null };

    // Before the PC management migration: the list still works, without names,
    // power-on or time left.
    if (error && /display_name|mac_address|seconds_left|removed_at|specs|launcher_accounts|downloads|details_at/i.test(error.message)) {
      ({ data, error } = (await supabase
        .from("station_status")
        .select("station_name, status, session_id, last_seen_at, agent_version")
        .eq("cafe_id", cafeId)) as { data: StatusRow[] | null; error: { message: string } | null });
    }

    // The same fallback as the heartbeat, for the same reason: this page is the
    // one place an owner can see whether their machines are alive, and it went
    // blank behind a message blaming a missing table for a missing column.
    if (error && /agent_version/i.test(error.message)) {
      ({ data, error } = (await supabase
        .from("station_status")
        .select("station_name, status, session_id, last_seen_at")
        .eq("cafe_id", cafeId)) as { data: StatusRow[] | null; error: { message: string } | null });
    }

    if (error) {
      console.error("Failed to read station_status:", error.message);
      return NextResponse.json(
        {
          error:
            "Could not read station status. If this is the first time, the " +
            "station_status table may not exist yet — run migration " +
            "20260806000001_add_station_status.sql.",
        },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as unknown as StationStatusRow[];
    const now = Date.now();

    // Read on its own, so a database without the column yet loses only this.
    const { data: noteRows } = await supabase
      .from("station_status")
      .select("station_name, update_note")
      .eq("cafe_id", cafeId);
    const { data: kioskRows } = await supabase
      .from("station_status")
      .select("station_name, kiosk_note")
      .eq("cafe_id", cafeId);
    const kioskNotes = new Map(
      ((kioskRows ?? []) as { station_name: string; kiosk_note: string | null }[]).map((row) => [
        row.station_name,
        row.kiosk_note,
      ])
    );
    const updateNotes = new Map(
      ((noteRows ?? []) as { station_name: string; update_note: string | null }[]).map((row) => [
        row.station_name,
        row.update_note,
      ])
    );

    // What the PCs themselves check against. Null when GitHub cannot be
    // reached, which reads as "no update to report" rather than as a café full
    // of out-of-date machines.
    const latestAgentVersion = await fetchLatestAgentVersion();

    const health = searchParams.get("health") === "1";
    const { data: cafe } = health
      ? await supabase.from("cafes").select("pc_count").eq("id", cafeId).maybeSingle()
      : { data: null };
    const reports = new Map<string, HealthReport[]>();
    if (health) {
      const queue = rows.filter((row) => !row.removed_at);
      // Bound concurrent storage reads, even for a large floor.
      await Promise.all(Array.from({ length: 4 }, async () => {
        for (let row = queue.pop(); row; row = queue.pop()) {
          reports.set(row.station_name, await readReports(cafeId, row.station_name));
        }
      }));
    }
    return NextResponse.json({
      release,
      pcCount: cafe?.pc_count,
      offlineAfterSeconds: OFFLINE_AFTER_SECONDS,
      latestAgentVersion,
      managementReady: rows.length === 0 || rows.some((row) => "removed_at" in row),
      removed: rows
        .filter((row) => row.removed_at)
        .map((row) => ({ station_name: row.station_name, display_name: row.display_name ?? null })),
      stations: rows.filter((row) => !row.removed_at).map((row) => {
        const secondsSinceSeen = Math.max(
          0,
          Math.round((now - new Date(row.last_seen_at).getTime()) / 1000)
        );

        return {
          station_name: row.station_name,
          status: row.status,
          session_id: row.session_id,
          last_seen_at: row.last_seen_at,
          agent_version: row.agent_version ?? null,
          display_name: row.display_name ?? null,
          can_wake: !!row.mac_address,
          seconds_left: row.status === "unlocked" ? (row.seconds_left ?? null) : null,
          specs: row.specs ?? null,
          launcher_accounts: Array.isArray(row.launcher_accounts) ? row.launcher_accounts : [],
          downloads: Array.isArray(row.downloads) ? row.downloads : [],
          details_at: row.details_at ?? null,
          reports: reports.get(row.station_name),
          seconds_since_seen: secondsSinceSeen,
          online: secondsSinceSeen <= OFFLINE_AFTER_SECONDS,
          update_available: isOlderVersion(row.agent_version ?? null, latestAgentVersion),
          update_note: updateNotes.get(row.station_name) ?? null,
          kiosk_note: kioskNotes.get(row.station_name) ?? null,
        };
      }),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load station status";
    console.error("Owner station status error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
