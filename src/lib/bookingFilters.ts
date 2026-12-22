import { parseTimeToMinutes } from "@/lib/timeUtils";
import { getIndiaCurrentMinutes, getIndiaDateDaysAgo, getIndiaDateString } from "@/lib/indiaTime";

export { getIndiaCurrentMinutes, getIndiaDateString };
type BookingLike = {
  booking_items?: unknown[] | null;
  booking_orders?: unknown[] | null;
  payment_mode?: string | null;
};

type BookingItemLike = {
  title?: string | null;
};

type RealtimeBookingLike = BookingLike & {
  booking_date?: string | null;
  booking_items?: BookingItemLike[] | null;
  duration?: number | null;
  id?: string | null;
  start_time?: string | null;
  status?: string | null;
};

export function isOwnerUseBooking(booking: BookingLike | null | undefined): boolean {
  return (booking?.payment_mode || "").toLowerCase().trim() === "owner";
}

export function isSnackOnlyOrderBooking(booking: BookingLike | null | undefined): boolean {
  const bookingItemCount = Array.isArray(booking?.booking_items) ? booking.booking_items.length : 0;
  const bookingOrderCount = Array.isArray(booking?.booking_orders) ? booking.booking_orders.length : 0;
  return bookingOrderCount > 0 && bookingItemCount === 0;
}

export function isSessionBooking(booking: BookingLike | null | undefined): boolean {
  if (!booking) return false;
  if (isOwnerUseBooking(booking)) return false;
  if (isSnackOnlyOrderBooking(booking)) return false;
  return true;
}

export function parseBookingStartMinutes(startTime?: string | null): number | null {
  // Kept as a name because it reads well at the call sites; the parsing itself
  // lives in one place now.
  return parseTimeToMinutes(startTime);
}

export function getBookingItemDurationMinutes(
  item?: BookingItemLike | null,
  fallbackDuration = 60
): number {
  const titleDuration = item?.title?.split("|")[0] || "";
  const parsedDuration = parseInt(titleDuration, 10);
  if (!Number.isNaN(parsedDuration) && parsedDuration > 0) {
    return parsedDuration;
  }
  return fallbackDuration > 0 ? fallbackDuration : 60;
}

export function getBookingDurationMinutes(booking: RealtimeBookingLike): number {
  const fallbackDuration = booking.duration || 60;
  const itemDurations = ((booking.booking_items || []) as BookingItemLike[]).map((item) =>
    getBookingItemDurationMinutes(item, fallbackDuration)
  );
  return itemDurations.length > 0 ? Math.max(...itemDurations) : fallbackDuration;
}

/**
 * Whether a booking's session has begun (or is over). A customer may only
 * cancel before this - the refund policy says so, and a wallet-paid session
 * cancelled after being played was money handed back for play already had.
 */
export function bookingHasStarted(
  booking: { status?: string | null; booking_date?: string | null; start_time?: string | null },
  now: Date = new Date()
): boolean {
  const status = (booking.status || "").toLowerCase();
  if (status === "in-progress" || status === "completed") return true;
  if (!booking.booking_date) return false;

  const today = getIndiaDateString(now);
  if (booking.booking_date < today) return true;
  if (booking.booking_date > today) return false;

  const startMinutes = parseBookingStartMinutes(booking.start_time);
  return startMinutes !== null && startMinutes <= getIndiaCurrentMinutes(now);
}

export function getRealtimeBookingStatus(booking: RealtimeBookingLike, now: Date = new Date()): string | null | undefined {
  const status = booking.status?.toLowerCase();
  if (status !== "in-progress" && status !== "confirmed") {
    return booking.status;
  }

  const bookingDate = booking.booking_date;
  if (!bookingDate) return booking.status;

  const todayStr = getIndiaDateString(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getIndiaDateString(yesterday);

  if (bookingDate < yesterdayStr) return "completed";

  const startMinutes = parseBookingStartMinutes(booking.start_time);
  const duration = getBookingDurationMinutes(booking);

  if (bookingDate === todayStr) {
    if (startMinutes === null || duration <= 0) return booking.status;
    const currentMinutes = getIndiaCurrentMinutes(now);
    if (status === "in-progress" && currentMinutes < startMinutes) return "confirmed";
    return currentMinutes >= startMinutes + duration ? "completed" : booking.status;
  }

  if (bookingDate === yesterdayStr) {
    if (startMinutes === null || duration <= 0) return "completed";
    const endMinutes = startMinutes + duration;
    if (endMinutes <= 1440) return "completed";
    return getIndiaCurrentMinutes(now) >= endMinutes - 1440 ? "completed" : booking.status;
  }

  if (bookingDate < todayStr) return "completed";
  if (status === "in-progress") return "confirmed";
  return booking.status;
}

export function normalizeRealtimeBookingStatus<T extends RealtimeBookingLike>(booking: T, now: Date = new Date()): T {
  const nextStatus = getRealtimeBookingStatus(booking, now);
  if (nextStatus === booking.status) {
    return booking;
  }

  return {
    ...booking,
    status: nextStatus,
  };
}

/** Whether a session on this booking, lasting `duration` minutes, is being played now. */
function isPlayingNow(booking: RealtimeBookingLike, duration: number, now: Date): boolean {
  if (booking.status !== "in-progress" || !booking.booking_date) return false;

  const isToday = booking.booking_date === getIndiaDateString(now);
  const startMinutes = parseBookingStartMinutes(booking.start_time);
  if (startMinutes === null || duration <= 0) return isToday;

  const endMinutes = startMinutes + duration;
  const currentMinutes = getIndiaCurrentMinutes(now);
  if (isToday) return currentMinutes >= startMinutes && currentMinutes < endMinutes;

  // Started yesterday and ran past midnight.
  return booking.booking_date === getIndiaDateDaysAgo(1, now) && currentMinutes < endMinutes - 1440;
}

export function isBookingActiveNow(booking: RealtimeBookingLike, now: Date = new Date()): boolean {
  return isPlayingNow(booking, getBookingDurationMinutes(booking), now);
}

export function isBookingItemActiveNow(
  booking: RealtimeBookingLike,
  item?: BookingItemLike | null,
  now: Date = new Date()
): boolean {
  return isPlayingNow(booking, getBookingItemDurationMinutes(item, booking.duration || 60), now);
}

export function getInitialOwnerBookingStatus(
  bookingDate?: string | null,
  startTime?: string | null,
  now: Date = new Date()
): "confirmed" | "in-progress" {
  const todayStr = getIndiaDateString(now);
  if (!bookingDate || bookingDate < todayStr) return "in-progress";
  if (bookingDate > todayStr) return "confirmed";

  const startMinutes = parseBookingStartMinutes(startTime);
  if (startMinutes === null) return "in-progress";

  return getIndiaCurrentMinutes(now) >= startMinutes ? "in-progress" : "confirmed";
}
