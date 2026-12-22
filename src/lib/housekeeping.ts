import type { SupabaseClient } from "@supabase/supabase-js";

export type HousekeepingResult = { job: string; ok: boolean; detail?: string };

/**
 * Runs database clean-up functions one by one.
 *
 * One failing does not stop the next: they have nothing to do with each other,
 * and losing all of them because one threw is how this quietly stops working.
 */
export async function runHousekeepingJobs(
  supabase: SupabaseClient,
  jobs: readonly string[]
): Promise<HousekeepingResult[]> {
  const results: HousekeepingResult[] = [];
  for (const job of jobs) {
    try {
      const { error } = await supabase.rpc(job);
      if (error) throw new Error(error.message);
      results.push({ job, ok: true });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error(`[Housekeeping] ${job} failed:`, detail);
      results.push({ job, ok: false, detail });
    }
  }
  return results;
}

/**
 * The jobs that are safe at any hour.
 *
 * auto_complete_ended_bookings is left out: it goes by the UTC date, so run at
 * 6 AM in India it would end a session that began before midnight. The due
 * session sweep and the dashboard already complete bookings by their real end.
 */
const ANY_HOUR_JOBS = ["check_subscription_expiry", "purge_expired_unlock_tokens"] as const;

const EVERY_MS = 6 * 60 * 60 * 1000;
let lastStartedAtMs = 0;

/**
 * Housekeeping without a scheduler: called by requests that arrive all day
 * (PC heartbeats, the owner's dashboard) and does the work at most every six
 * hours. Vercel's daily cron did this; Render's free plan has no cron.
 */
export async function runHousekeepingIfDue(supabase: SupabaseClient, now = Date.now()): Promise<void> {
  if (now - lastStartedAtMs < EVERY_MS) return;
  lastStartedAtMs = now;
  await runHousekeepingJobs(supabase, ANY_HOUR_JOBS);
}
