import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * How long a "pay now with UPI" booking holds its machine before it is paid.
 *
 * Long enough to open a UPI app, pay and type the transaction number in; short
 * enough that a customer who changes their mind at the payment step does not
 * block the seat for the evening.
 */
export const UNPAID_UPI_HOLD_MINUTES = 15;

/**
 * Cancels online "pay now by UPI" bookings nobody paid for.
 *
 * Payment goes straight to the café's UPI id with no gateway, so nothing tells
 * this app the money moved; the customer enters the transaction number and the
 * owner confirms it (see /api/bookings/[id]/payment-claim and the Payments
 * tab). A booking is released only when, after the hold, it is still pending
 * AND has no claim waiting for the owner or already verified - a customer who
 * has paid and said so is never cancelled because the owner was slow to look.
 *
 * Only online bookings that chose UPI: an owner's own advance booking is also
 * "pending" and "upi", and is left alone.
 *
 * Called where seats are counted (placing a booking, the availability and live
 * views) and where the owner looks at payments, rather than on a timer - the
 * hosting plan has no frequent cron, and these are the moments it matters.
 * Never throws: failing to tidy up must not stop a booking or a page.
 */
export async function releaseUnpaidUpiBookings(supabase: SupabaseClient, cafeId: string): Promise<number> {
  try {
    const cutoff = new Date(Date.now() - UNPAID_UPI_HOLD_MINUTES * 60_000).toISOString();

    const { data: stale, error } = await supabase
      .from("bookings")
      .select("id")
      .eq("cafe_id", cafeId)
      .eq("status", "pending")
      .eq("source", "online")
      .eq("payment_mode", "upi")
      .is("deleted_at", null)
      .lt("created_at", cutoff)
      .limit(50);

    if (error || !stale || stale.length === 0) return 0;

    const ids = stale.map((row) => row.id as string);

    const { data: claims } = await supabase
      .from("booking_payment_claims")
      .select("booking_id")
      .in("booking_id", ids)
      .in("status", ["claimed", "verified"]);

    const claimed = new Set((claims ?? []).map((row) => row.booking_id as string));
    const unpaid = ids.filter((id) => !claimed.has(id));
    if (unpaid.length === 0) return 0;

    // Guarded on status so a booking confirmed a moment ago is never undone.
    const { data: cancelled, error: cancelError } = await supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .in("id", unpaid)
      .eq("status", "pending")
      .select("id");

    if (cancelError) {
      console.error("Could not release unpaid UPI bookings:", cancelError.message);
      return 0;
    }

    if (cancelled && cancelled.length > 0) {
      console.log(
        `Released ${cancelled.length} unpaid UPI booking(s) at café ${cafeId} after ${UNPAID_UPI_HOLD_MINUTES} min.`
      );
    }
    return cancelled?.length ?? 0;
  } catch (err) {
    console.error("Releasing unpaid UPI bookings failed:", err);
    return 0;
  }
}
