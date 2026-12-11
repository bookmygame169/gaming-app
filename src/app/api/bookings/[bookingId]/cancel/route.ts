import { NextRequest, NextResponse, after } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { requireUser } from "@/lib/userAuth";
import {
  getIndiaCurrentMinutes,
  getIndiaDateString,
  parseBookingStartMinutes,
} from "@/lib/bookingFilters";
import { syncStationsForBooking } from "@/lib/stationSync";
import { sendBookingCancellation } from "@/lib/email";
import { sendOwnerAlert } from "@/lib/ownerPush";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { bookingId } = await params;
    if (!bookingId) {
      return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
    }

    const { userId, response: authResponse } = await requireUser(request);
    if (authResponse) return authResponse;

    const supabase = getSupabaseAdmin();

    const { data: booking, error: fetchError } = await supabase
      .from("bookings")
      .select(`
        id,
        user_id,
        cafe_id,
        status,
        payment_mode,
        customer_name,
        booking_date,
        start_time,
        total_amount,
        cafes ( name )
      `)
      .eq("id", bookingId)
      .maybeSingle();

    if (fetchError) {
      console.error("Error loading booking for cancellation:", fetchError);
      return NextResponse.json({ error: "Failed to load booking" }, { status: 500 });
    }

    if (!booking || booking.user_id !== userId) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if ((booking.status || "").toLowerCase() === "cancelled") {
      return NextResponse.json({ error: "Booking is already cancelled" }, { status: 400 });
    }

    const todayStr = getIndiaDateString();
    if (booking.booking_date && booking.booking_date < todayStr) {
      return NextResponse.json({ error: "Past bookings cannot be cancelled" }, { status: 400 });
    }

    // Only before the session starts, as the refund policy says. Without this a
    // wallet-paid session could be played and then cancelled for a refund.
    const status = (booking.status || "").toLowerCase();
    const startMinutes = parseBookingStartMinutes(booking.start_time);
    const started =
      status === "in-progress" ||
      status === "completed" ||
      (booking.booking_date === todayStr &&
        startMinutes !== null &&
        startMinutes <= getIndiaCurrentMinutes());
    if (started) {
      return NextResponse.json(
        { error: "This session has already started, so it can't be cancelled. Please talk to the café." },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabase
      .from("bookings")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", bookingId);

    if (updateError) {
      console.error("Error cancelling booking:", updateError);
      return NextResponse.json({ error: "Failed to cancel booking" }, { status: 500 });
    }

    // Re-locks the machine this booking was holding. Without it a cancelled
    // session leaves a PC unlocked and free to walk up to.
    await syncStationsForBooking(supabase, bookingId);

    // A UPI booking still waiting for the café comes off the owner's "check
    // the payment" list - there is nothing left to confirm. Kept as a record
    // (rejected, with why) rather than deleted, in case money did arrive.
    const wasPending = (booking.status || "").toLowerCase() === "pending";
    if (wasPending) {
      await supabase
        .from("booking_payment_claims")
        .update({ status: "rejected", note: "Cancelled by the customer before the café confirmed." })
        .eq("booking_id", bookingId)
        .eq("status", "claimed");
    }

    // Wallet money goes straight back to the wallet: it never left the café,
    // so there is nothing for anyone to hand back. Keyed on the booking, so a
    // second cancel request cannot refund twice.
    let walletReturned = 0;
    const { data: spends } = await supabase
      .from("wallet_ledger")
      .select("amount, customer_phone, cafe_id")
      .eq("booking_id", bookingId)
      .eq("reason", "spend");
    const spent = -(spends ?? []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
    if (spent > 0 && spends?.[0]) {
      const { error: refundError } = await supabase.from("wallet_ledger").insert({
        cafe_id: spends[0].cafe_id,
        customer_phone: spends[0].customer_phone,
        user_id: userId,
        amount: spent,
        reason: "refund",
        booking_id: bookingId,
        idempotency_key: `cancel:${bookingId}`,
        note: "Booking cancelled",
      });
      if (!refundError || refundError.code === "23505") walletReturned = spent;
      else console.error("Wallet refund on cancel failed:", refundError.message);
    }

    // The owner hears about it, and is told to refund when the customer had
    // already paid by UPI - that money is in the café's bank, not the wallet.
    const paidByUpi = !wasPending && (booking.payment_mode || "").toLowerCase() === "upi";
    if (booking.cafe_id) {
      const cafeId = booking.cafe_id as string;
      const amount = Number(booking.total_amount) || 0;
      after(() =>
        sendOwnerAlert(supabase, cafeId, {
          title: `Booking cancelled · ₹${amount.toLocaleString("en-IN")}`,
          body:
            `${booking.customer_name || "A customer"} · ${booking.booking_date ?? ""} ${booking.start_time ?? ""}` +
            (paidByUpi
              ? "\nPaid by UPI - refund the customer."
              : walletReturned > 0
                ? `\n₹${walletReturned} went back to their wallet automatically.`
              : wasPending
                ? "\nWas waiting for UPI confirmation - if the money arrived, refund it."
                : ""),
          url: "/owner",
          tag: `cancel-${bookingId}`,
        })
      );
    }

    const { data: userData } = await supabase.auth.admin.getUserById(userId);
    const authUser = userData?.user;
    const userEmail = authUser?.email;
    if (userEmail) {
      const cafe = booking.cafes as { name?: string } | null;
      sendBookingCancellation({
        email: userEmail,
        name:
          authUser?.user_metadata?.full_name ||
          authUser?.user_metadata?.name ||
          undefined,
        bookingId,
        cafeName: cafe?.name || "Gaming Cafe",
        bookingDate: booking.booking_date
          ? new Date(booking.booking_date).toLocaleDateString("en-IN", { dateStyle: "long" })
          : "",
        startTime: booking.start_time || "",
        totalAmount: booking.total_amount || 0,
      }).catch((err) => console.error("Cancellation email failed:", err));
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Unexpected error cancelling booking:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
