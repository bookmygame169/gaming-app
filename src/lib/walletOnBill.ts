import type { SupabaseClient } from "@supabase/supabase-js";
import { toRupees } from "@/lib/wallet";

/**
 * Money a customer pays from their wallet during a session (more time, food
 * from the PC) is already paid. It goes onto the booking's paid amount, so
 * checkout asks the counter only for the rest instead of charging it twice.
 *
 * The bill's "paid so far" is paid_amount, counted once paid_at is set (see
 * getBookingAmountDue); wallet_paid keeps the wallet's share for reports.
 * A refund takes the amount back off both.
 */
export function nextPaid(
  current: { paid_amount: unknown; paid_at: string | null },
  delta: number,
  now: string
): { paid_amount: number; paid_at: string | null } {
  // A booking nobody has paid towards yet counts from zero, whatever is stored.
  const before = current.paid_at ? toRupees(current.paid_amount) : 0;
  const paid = Math.max(0, before + Math.round(delta));
  return { paid_amount: paid, paid_at: current.paid_at ?? (paid > 0 ? now : null) };
}

/**
 * Adds (or, for a refund, takes away) a wallet payment on a booking's bill.
 * Compare-and-set on the value read, retried, so two payments landing
 * together both count. Never throws: the wallet has already moved, and a
 * failure here only means staff see more due than is.
 */
export async function recordWalletOnBill(
  supabase: SupabaseClient,
  bookingId: string,
  delta: number
): Promise<boolean> {
  if (!bookingId || !Number.isFinite(delta) || delta === 0) return true;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data: row, error } = await supabase
      .from("bookings")
      .select("paid_amount, paid_at, wallet_paid")
      .eq("id", bookingId)
      .maybeSingle();
    if (error || !row) {
      console.error(`Wallet payment not put on the bill of ${bookingId}:`, error?.message ?? "booking not found");
      return false;
    }
    const next = {
      ...nextPaid(row as { paid_amount: unknown; paid_at: string | null }, delta, new Date().toISOString()),
      // The wallet's share, for reports: never more than was taken from it.
      wallet_paid: Math.max(0, toRupees(row.wallet_paid) + Math.round(delta)),
    };
    let update = supabase.from("bookings").update(next).eq("id", bookingId).eq("wallet_paid", row.wallet_paid ?? 0);
    update = row.paid_at === null ? update.is("paid_at", null) : update.eq("paid_at", row.paid_at);
    update = row.paid_amount === null ? update.is("paid_amount", null) : update.eq("paid_amount", row.paid_amount);
    const { data: written, error: writeError } = await update.select("id");
    if (writeError) {
      console.error(`Wallet payment not put on the bill of ${bookingId}:`, writeError.message);
      return false;
    }
    if (written && written.length > 0) return true;
    // Someone else changed it between the read and the write: read again.
  }
  console.error(`Wallet payment not put on the bill of ${bookingId}: kept changing underneath`);
  return false;
}
