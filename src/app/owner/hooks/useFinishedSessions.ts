import { useEffect } from "react";
import { parseBookingStartIst } from "@/lib/sessionPolicy";
import type { BookingRow } from "../types";
import { ownerApi } from "../ownerApi";
import { useStableHandler } from "./useStableHandler";

/** Whether a running session's booked time has passed. Only looks back a day. */
export function timeIsUp(booking: BookingRow, now = Date.now()): boolean {
  if (booking.deleted_at || booking.status !== "in-progress") return false;
  if (!booking.booking_date || !booking.start_time || !booking.duration) return false;

  const start = parseBookingStartIst(booking.booking_date, booking.start_time);
  if (!start) return false;
  const endedFor = now - (start.getTime() + booking.duration * 60_000);
  return endedFor >= 0 && endedFor < 86_400_000;
}

/** Marks sessions completed once their time is up, without waiting for the server's own clean-up. */
export function useFinishedSessions(
  bookings: BookingRow[],
  patchBooking: (id: string, patch: Partial<BookingRow>) => void,
  minute: Date
) {
  const finish = useStableHandler(() => {
    bookings.filter((booking) => timeIsUp(booking)).forEach(({ id }) => {
      patchBooking(id, { status: "completed" });
      ownerApi("/api/owner/billing", { method: "PUT", body: { bookingId: id, booking: { status: "completed" } } })
        .catch((err) => {
          console.error("Failed to auto-complete booking:", id, err);
          patchBooking(id, { status: "in-progress" });
        });
    });
  });

  useEffect(() => { finish(); }, [minute, finish]);
}
