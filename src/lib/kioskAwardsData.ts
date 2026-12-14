import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "@/lib/db/pagination";
import { getIndiaDateString } from "@/lib/indiaTime";
import { phoneKey } from "@/lib/phone";
import type { Challenge, PlayRow } from "@/lib/kioskAwards";

/** How far back awards look. A year covers every badge and keeps the read small. */
const HISTORY_DAYS = 365;
const CACHE_MS = 60_000;

const cache = new Map<string, { at: number; rows: PlayRow[] }>();

export function daysAgo(today: string, days: number): string {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/**
 * A café's completed bookings for the last year, keyed by phone.
 *
 * The whole café is read and matched in JS, as loyalty does, because
 * customer_phone holds whatever was typed at the counter. Held for a minute
 * per café: every PC asks, and the answer barely changes between asks.
 */
export async function loadPlayRows(supabase: SupabaseClient, cafeId: string): Promise<PlayRow[]> {
  const hit = cache.get(cafeId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;

  const since = daysAgo(getIndiaDateString(), HISTORY_DAYS);
  const { rows, error } = await fetchAllRows<{
    customer_phone: string | null;
    customer_name: string | null;
    booking_date: string | null;
    start_time: string | null;
    duration: number | null;
  }>(() =>
    supabase
      .from("bookings")
      .select("customer_phone, customer_name, booking_date, start_time, duration")
      .eq("cafe_id", cafeId)
      .eq("status", "completed")
      .is("deleted_at", null)
      .gte("booking_date", since)
      .order("booking_date")
      .order("id")
  );
  if (error) throw new Error(error);

  const out: PlayRow[] = [];
  for (const row of rows) {
    const phone = phoneKey(row.customer_phone);
    if (!phone || !row.booking_date) continue;
    out.push({
      phone,
      name: row.customer_name,
      date: row.booking_date,
      startTime: row.start_time,
      minutes: Math.max(0, Number(row.duration) || 0),
    });
  }

  cache.set(cafeId, { at: Date.now(), rows: out });
  return out;
}

/** Challenges a customer can see: active, and not finished more than a week ago. */
export async function loadChallenges(supabase: SupabaseClient, cafeId: string, today: string): Promise<Challenge[]> {
  const { data, error } = await supabase
    .from("cafe_challenges")
    .select("id, title, description, kind, target, starts_on, ends_on, reward_points")
    .eq("cafe_id", cafeId)
    .eq("is_active", true)
    .lte("starts_on", today)
    .gte("ends_on", daysAgo(today, 7))
    .order("ends_on");
  // Before the migration runs, there are simply no challenges.
  if (error) return [];
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string | null) ?? null,
    kind: row.kind === "visits" ? "visits" : "minutes",
    target: Number(row.target) || 1,
    startsOn: row.starts_on as string,
    endsOn: row.ends_on as string,
    rewardPoints: Number(row.reward_points) || 0,
  }));
}
