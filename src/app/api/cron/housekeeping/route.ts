import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { runHousekeepingJobs } from "@/lib/housekeeping";
import { syncDueStationSessions } from "@/lib/stationSchedule";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/housekeeping
 *
 * Three jobs the database has always been able to do and was never asked to.
 *
 * check_subscription_expiry, auto_complete_ended_bookings and
 * purge_expired_unlock_tokens all existed as functions, attached to no trigger
 * and named in no schedule — so none of them had ever run. The visible cost was
 * six memberships sitting 'active' past their expiry date, which means six
 * customers able to spend hours they no longer owned.
 *
 * Each is run independently and a failure in one does not stop the next: they
 * have nothing to do with each other, and losing all three because one threw
 * would be how this quietly stops working again.
 */

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    console.error("[Housekeeping] CRON_SECRET is not set; rejecting request.");
    return NextResponse.json({ error: "Server misconfigured" }, { status: 503 });
  }

  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const results = await runHousekeepingJobs(supabase, [
    "check_subscription_expiry",
    "auto_complete_ended_bookings",
    "purge_expired_unlock_tokens",
  ]);

  try {
    const stationSync = await syncDueStationSessions(supabase);
    results.push({
      job: "station_sync",
      ok: stationSync.failed === 0,
      detail: `unlocked=${stationSync.unlocked} completed=${stationSync.completed} skipped=${stationSync.skipped} failed=${stationSync.failed}`,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("[Housekeeping] station_sync threw:", detail);
    results.push({ job: "station_sync", ok: false, detail });
  }

  const failed = results.filter((result) => !result.ok);
  console.log(`[Housekeeping] ${results.length - failed.length}/${results.length} jobs ran cleanly.`);

  // 200 even with a failure: this is a scheduled job, and a non-200 buys a
  // retry of all three when only one was broken. The detail is in the body.
  return NextResponse.json({ results });
}
