import type { SupabaseClient } from "@supabase/supabase-js";
import { bookingInstantFields } from "@/lib/bookingInstants";
import { getIndiaDateString } from "@/lib/indiaTime";
import { sendOwnerAlert } from "@/lib/ownerPush";

/** "Ending soon" means this close to the end, or closer. */
export const ENDING_SOON_MS = 2 * 60_000;

type Row = {
  id: string;
  booking_date: string | null;
  start_time: string | null;
  duration: number | string | null;
  ends_at: string | null;
  end_alert_for: string | null;
  customer_name: string | null;
  booking_items: { title: string | null; station_names: string[] | null }[] | null;
};

/**
 * When the session ends, worked out from its start and length.
 *
 * Not ends_at alone: adding time from the Billing screen changes the length
 * without touching ends_at, while the PC's own "more time" moves both. Start
 * plus length is right in both cases; ends_at is the fallback.
 */
export function sessionEnd(row: Pick<Row, "booking_date" | "start_time" | "duration" | "ends_at">): Date | null {
  const fromLength = bookingInstantFields(row.booking_date, row.start_time, Number(row.duration) || null);
  const iso = fromLength?.ends_at ?? row.ends_at;
  if (!iso) return null;
  const end = new Date(iso);
  return Number.isNaN(end.getTime()) ? null : end;
}

/** Bookings whose end is now within ENDING_SOON_MS and still ahead. */
export function endingSoon<T extends Pick<Row, "booking_date" | "start_time" | "duration" | "ends_at">>(
  rows: T[],
  now: Date
): { row: T; end: Date }[] {
  return rows.flatMap((row) => {
    const end = sessionEnd(row);
    if (!end) return [];
    const left = end.getTime() - now.getTime();
    return left > 0 && left <= ENDING_SOON_MS ? [{ row, end }] : [];
  });
}

/**
 * Tells the owner's phone about sessions with two minutes left.
 *
 * Runs from the station heartbeat sweep (there is no minute-by-minute cron on
 * this hosting plan), so it fires while at least one lock agent at the café
 * is online. Each end time is claimed in bookings.end_alert_for before the
 * alert goes out, so several heartbeats never send it twice - and a session
 * extended after its alert gets a fresh one for its new end.
 *
 * Never throws: the heartbeat it rides on must still answer.
 */
export async function alertSessionsEndingSoon(supabase: SupabaseClient, cafeId: string, now = new Date()): Promise<void> {
  try {
    const today = getIndiaDateString(now);
    const yesterday = getIndiaDateString(new Date(now.getTime() - 24 * 60 * 60_000));

    const { data, error } = await supabase
      .from("bookings")
      .select("id, booking_date, start_time, duration, ends_at, end_alert_for, customer_name, booking_items(title, station_names)")
      .eq("cafe_id", cafeId)
      .in("status", ["in-progress", "confirmed"])
      .is("deleted_at", null)
      // Yesterday too: a session that started before midnight ends after it.
      .in("booking_date", [today, yesterday])
      .limit(200);

    if (error || !data?.length) return;

    for (const { row, end } of endingSoon(data as Row[], now)) {
      const endIso = end.toISOString();
      if (row.end_alert_for && new Date(row.end_alert_for).getTime() === end.getTime()) continue;

      // Claimed first, so only one heartbeat sends it.
      const { data: claimed } = await supabase
        .from("bookings")
        .update({ end_alert_for: endIso })
        .eq("id", row.id)
        .or(`end_alert_for.is.null,end_alert_for.neq.${endIso}`)
        .select("id");

      if (!claimed?.length) continue;

      const stations = (row.booking_items ?? [])
        .flatMap((item) => item.station_names ?? [])
        .map((name) => name.toUpperCase());
      const where = stations.length ? stations.join(", ") : (row.booking_items?.[0]?.title ?? "A session");
      const minutesLeft = Math.max(1, Math.round((end.getTime() - now.getTime()) / 60_000));

      await sendOwnerAlert(supabase, cafeId, {
        title: `${where} ends in ${minutesLeft} min`,
        body: `${row.customer_name || "Customer"} · ends ${end.toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        })}. Add time or get ready to check out.`,
        url: "/owner",
        tag: `ending-${row.id}`,
      });
    }
  } catch (err) {
    console.error("Ending-soon alerts failed:", err);
  }
}
