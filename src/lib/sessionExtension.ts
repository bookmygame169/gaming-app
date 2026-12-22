import type { SupabaseClient } from "@supabase/supabase-js";
import { stationAssignmentFields } from "@/lib/ownerStationAssignments";
import { syncStationsForBooking } from "@/lib/stationSync";
import { toRupees } from "@/lib/wallet";

/**
 * Lengthening a session someone is already playing.
 *
 * Shared by the owner approving "more time" from the bell and by a customer
 * paying for it from their wallet on the PC: both must grow the same booking
 * in the same way, or reports and the machine's clock drift apart.
 */

type LiveBookingRow = {
  id: string;
  status: string | null;
  deleted_at: string | null;
  duration: number | null;
  total_amount: number | string | null;
  ends_at: string | null;
};

export type ExtensionResult = { ok: true } | { ok: false; status: number; error: string };

/**
 * Adds `minutes` and `amount` to a running booking, then tells the PC.
 *
 * Nothing is undone here on failure: the caller holds whatever it took first
 * (a claimed request, a wallet spend) and puts that back itself.
 */
export async function extendLiveSession(
  supabase: SupabaseClient,
  {
    cafeId,
    bookingId,
    stationName,
    minutes,
    amount,
  }: { cafeId: string; bookingId: string; stationName: string; minutes: number; amount: number }
): Promise<ExtensionResult> {
  const { data, error: loadError } = await supabase
    .from("bookings")
    .select("id, status, deleted_at, duration, total_amount, ends_at")
    .eq("id", bookingId)
    .eq("cafe_id", cafeId)
    .maybeSingle();
  if (loadError) console.error("Could not load the session to extend:", loadError.message);
  const booking = data as LiveBookingRow | null;

  if (!booking) {
    return { ok: false, status: 404, error: "Could not find that session." };
  }

  // The customer may have run out, or ended it themselves, since asking.
  // Selling more of a session that is over would take money for nothing.
  if (booking.status !== "in-progress" || booking.deleted_at) {
    return { ok: false, status: 409, error: "That session has already ended. Start a new one instead." };
  }

  const newDuration = (Number(booking.duration) || 0) + minutes;
  const newAmount = toRupees(booking.total_amount) + amount;

  // The item's title carries the minutes, and reports read them from there
  // rather than from the booking's own column. Leaving it alone would have
  // every extension reported at the length originally sold.
  const { data: items } = await supabase
    .from("booking_items")
    .select("id, price, station_names")
    .eq("booking_id", bookingId);

  const rows = items || [];

  // The item that names this station, or the only item there is. Anything
  // else is a booking covering several machines, where guessing which line to
  // lengthen would be worse than lengthening none of them.
  const item =
    rows.find((row) => ((row.station_names as string[] | null) || []).includes(stationName)) ||
    (rows.length === 1 ? rows[0] : null);

  if (item) {
    const { error: itemError } = await supabase
      .from("booking_items")
      .update({
        ...stationAssignmentFields(newDuration, [stationName]),
        price: toRupees(item.price) + amount,
      })
      .eq("id", item.id);

    if (itemError) {
      console.error("Could not lengthen the booking item:", itemError.message);
      return { ok: false, status: 500, error: "Could not extend that session." };
    }
  } else {
    console.warn(
      `Booking ${bookingId} has no item for ${stationName}; extending the booking alone. ` +
        "Reports read the length off the item, so this one will read short."
    );
  }

  // Moved from the end it already had rather than recomputed from the start
  // time, so a session that began late ends late.
  const endsAt =
    booking.ends_at
      ? new Date(new Date(booking.ends_at).getTime() + minutes * 60_000).toISOString()
      : null;

  const { error: updateError } = await supabase
    .from("bookings")
    .update({
      duration: newDuration,
      total_amount: newAmount,
      ...(endsAt ? { ends_at: endsAt } : {}),
    })
    .eq("id", bookingId);

  if (updateError) {
    console.error("Could not lengthen the booking:", updateError.message);
    return { ok: false, status: 500, error: "Could not extend that session." };
  }

  // The machine hears about it last, deliberately: a PC running longer than
  // the booking says is time nobody is being charged for.
  try {
    await syncStationsForBooking(supabase, bookingId);
  } catch (err) {
    // Not rolled back. The customer has paid and the books are right, and the
    // sweep re-states every live session, so the machine catches up by itself.
    console.error("Extension recorded, but the PC was not reached:", err);
  }

  return { ok: true };
}
