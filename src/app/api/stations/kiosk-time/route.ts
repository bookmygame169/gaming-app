import { NextRequest, NextResponse } from "next/server";
import { recordWalletOnBill } from "@/lib/walletOnBill";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import {
  MAX_HOURS_IN_ONE_GO,
  consoleTypeOf,
  durationOptions,
  priceForDuration,
  withWholeHourBlocks,
  type PricingRow,
} from "@/lib/stationPlayPricing";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { extendLiveSession } from "@/lib/sessionExtension";
import { getWalletBalance, isMissingWalletTable } from "@/lib/wallet";
import { phoneKey } from "@/lib/phone";
import { purchaseKey, timeLabel, timePackOptions } from "@/lib/kioskTime";
import { checkWalletPin } from "@/lib/walletPin";

export const dynamic = "force-dynamic";

/**
 * POST /api/stations/kiosk-time
 *
 * More time from the PC, paid from the customer's wallet, added at once.
 *
 * Body: { cafeId, stationName, bookingId, action: "options" | "buy", minutes?, requestId?, expectedTotal? }
 *
 * The wallet is the one way to pay that this server can see for itself: the
 * café was paid when it was topped up, and a spend is a row the overdraw
 * trigger checks. So, unlike UPI to the café's own account, nobody has to
 * look at a phone and approve it. UPI and cash still go through the staff
 * request on the PC, unchanged.
 *
 * The price is looked up here and never taken from the PC, and the session
 * and the customer are the ones the booking says, never what the PC sends.
 */
export async function POST(request: NextRequest) {
  // Once true, no error below may claim that nothing was charged.
  let charged = false;
  try {
    const body = await request.json().catch(() => ({}));
    const identity = readStationIdentity(body);
    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;
    if (!identity) {
      return NextResponse.json({ error: "cafeId and stationName are required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const { cafeId, stationName } = identity;
    const [{ data: prices }, live] = await Promise.all([
      supabase
        .from("console_pricing")
        .select("duration_minutes, price, quantity")
        .eq("cafe_id", cafeId)
        .eq("console_type", consoleTypeOf(stationName)),
      findLiveBookingForStation(supabase, cafeId, stationName),
    ]);
    const rows = (prices || []) as PricingRow[];
    if (body.bookingId !== (live?.id ?? null)) {
      return NextResponse.json({ error: "Session changed. Reopen Add Time after the screen refreshes." }, { status: 409 });
    }
    const phone = phoneKey(live?.customerPhone);

    if (body.action === "options") {
      return NextResponse.json({
        packs: timePackOptions(withWholeHourBlocks(durationOptions(rows))),
        // Null when there is no wallet to pay from: nobody known on this
        // session, so the PC offers only UPI or the counter.
        walletBalance: live && phone ? await getWalletBalance(supabase, cafeId, phone) : null,
      });
    }

    if (body.action !== "buy") {
      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    const key = purchaseKey(body.requestId);
    const minutes = Math.round(Number(body.minutes));
    if (!key || !Number.isFinite(minutes) || minutes <= 0 || minutes > MAX_HOURS_IN_ONE_GO * 60) {
      return NextResponse.json({ error: "Choose how much time to add." }, { status: 400 });
    }

    if (!live) {
      return NextResponse.json(
        { error: "No running session was found for this PC. Please ask at the counter." },
        { status: 409 }
      );
    }
    if (!phone) {
      return NextResponse.json(
        { error: "This session has no phone number, so there is no wallet to pay from. Pay by UPI or at the counter." },
        { status: 409 }
      );
    }

    const price = priceForDuration(rows, minutes);
    if (price === null || price <= 0) {
      return NextResponse.json({ error: "That length is not sold here. Please ask at the counter." }, { status: 400 });
    }

    if (body.expectedTotal !== price) {
      return NextResponse.json({ error: "Price changed. Reopen Add Time to review the new price." }, { status: 409 });
    }
    const label = timeLabel(minutes);

    // Only the wallet's owner spends it: anyone at the PC can tap, only they
    // know the PIN. A retry of a payment already made is answered below.
    const pin = await checkWalletPin(supabase, cafeId, phone, body);
    if (!pin.ok) return NextResponse.json({ error: pin.error, pin: pin.pin }, { status: pin.status });

    // Paid first. The unique key turns a double tap or a retry into "already
    // done", and the trigger refuses a spend the balance cannot cover even if
    // two arrive together.
    const { error: spendError } = await supabase.from("wallet_ledger").insert({
      cafe_id: cafeId,
      customer_phone: phone,
      amount: -price,
      reason: "spend",
      booking_id: live.id,
      idempotency_key: key,
      payment_mode: "wallet",
      note: `${stationName.toUpperCase()}: ${label} more, from the PC`,
    });

    if (spendError) {
      if (spendError.code === "23505") {
        // A debit alone does not prove the extension finished or was not refunded.
        return NextResponse.json(
          { error: "Payment already attempted. Check your timer and balance or ask staff." },
          { status: 409 }
        );
      }
      if (spendError.code === "23514" || /balance is only/i.test(spendError.message)) {
        return NextResponse.json(
          {
            error: `Not enough in your wallet for ${label} (₹${price}). Pay by UPI or at the counter, or top up first.`,
            walletBalance: await getWalletBalance(supabase, cafeId, phone),
          },
          { status: 402 }
        );
      }
      if (isMissingWalletTable(spendError.message)) {
        return NextResponse.json({ error: "Wallet payments are not set up at this café." }, { status: 503 });
      }
      console.error("Kiosk wallet spend failed:", spendError.message);
      return NextResponse.json({ error: "Could not take the payment. Nothing was charged." }, { status: 500 });
    }

    charged = true;

    const extended = await extendLiveSession(supabase, {
      cafeId,
      bookingId: live.id,
      stationName,
      minutes,
      amount: price,
    });

    if (!extended.ok) {
      // Paid but not given: put the money straight back.
      const { error: refundError } = await supabase.from("wallet_ledger").insert({
        cafe_id: cafeId,
        customer_phone: phone,
        amount: price,
        reason: "refund",
        booking_id: live.id,
        idempotency_key: `${key}:refund`,
        note: `${stationName.toUpperCase()}: time could not be added, refunded`,
      });
      if (refundError) {
        console.error(`Kiosk time NOT refunded after a failed extension (${key}):`, refundError.message);
        return NextResponse.json(
          { error: `${extended.error} ₹${price} was taken from your wallet. Please ask staff to give it back.` },
          { status: extended.status }
        );
      }
      return NextResponse.json(
        { error: `${extended.error} Your wallet was not charged.`, refunded: true },
        { status: extended.status }
      );
    }

    // Already paid: on the bill as paid, so checkout does not ask for it again.
    await recordWalletOnBill(supabase, live.id, price);

    await supabase.from("station_unlock_log").insert({
      cafe_id: cafeId,
      station_name: stationName,
      action: "unlock",
      booking_id: live.id,
      trigger_source: "kiosk_wallet_extend",
      booking_amount: price,
      payment_mode: "wallet",
      booking_status: "in-progress",
      duration_seconds: minutes * 60,
    });

    console.log(`Kiosk wallet time: ${stationName} +${minutes} min for ₹${price} (booking ${live.id}).`);

    return NextResponse.json({
      ok: true,
      minutes,
      label,
      amount: price,
      walletBalance: await getWalletBalance(supabase, cafeId, phone),
    });
  } catch (err) {
    console.error("Unexpected error buying time from the PC:", err);
    return NextResponse.json(
      {
        error: charged
          ? "Your payment went through, but we could not confirm the time. Check your timer, and ask staff before paying again."
          : "Something went wrong. Nothing was charged.",
      },
      { status: 500 }
    );
  }
}
