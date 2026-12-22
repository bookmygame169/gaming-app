import { useState } from "react";
import { dispatchOwnerBookingsChanged } from "@/lib/ownerBookingsSync";
import { getInitialOwnerBookingStatus } from "@/lib/bookingFilters";
import type { BookingRow } from "../types";
import { ownerApi, OwnerApiError } from "../ownerApi";
import { normaliseOwnerPaymentMode } from "../utils/dashboardHelpers";
import { useStableHandler } from "./useStableHandler";
import type { OwnerToast } from "./useToast";

type SetBookings = React.Dispatch<React.SetStateAction<BookingRow[]>>;

/** One machine of a bigger booking is shown as "<booking>-item-<item>". */
const realBookingId = (id: string) => id.split("-item-")[0];

/** The one-click changes to a booking: status, payment, checkout, lock and unlock. */
export function useBookingActions({ bookings, setBookings, currentCafeId, refreshData, toast }: {
  bookings: BookingRow[];
  setBookings: SetBookings;
  currentCafeId: string;
  refreshData: () => void;
  toast: OwnerToast;
}) {
  // Goes up after a change, so the Bookings tab reloads its own page of rows.
  const [bookingsMgmtRefreshKey, setBookingsMgmtRefreshKey] = useState(0);

  const isBooking = (row: BookingRow, id: string) => row.id === id || row.originalBookingId === id;

  /** Changes a booking on screen only. */
  const patchBooking = useStableHandler((id: string, patch: Partial<BookingRow>) => {
    setBookings((rows) => rows.map((row) => (isBooking(row, id) ? { ...row, ...patch } : row)));
  });

  /** Tells every list on the screen that a booking was saved. */
  const bookingSaved = useStableHandler((bookingId: string) => {
    setBookingsMgmtRefreshKey((key) => key + 1);
    dispatchOwnerBookingsChanged({ action: "updated", bookingId });
    refreshData();
  });

  const bookingGone = useStableHandler((bookingId: string) => {
    setBookings((rows) => rows.filter((row) => !isBooking(row, bookingId)));
    setBookingsMgmtRefreshKey((key) => key + 1);
    dispatchOwnerBookingsChanged({ action: "deleted", bookingId });
  });

  /** Shows the change at once, saves it, and puts the old value back if that fails. */
  const saveField = async <K extends "status" | "payment_mode">(id: string, field: K, value: string, problem: string) => {
    const before = bookings.find((row) => isBooking(row, id))?.[field];
    patchBooking(id, { [field]: value });
    try {
      await ownerApi("/api/owner/billing", {
        method: "PUT",
        body: { bookingId: id, booking: { [field]: value } },
        signal: AbortSignal.timeout(10_000),
      });
      bookingSaved(id);
      return true;
    } catch (err) {
      console.error(problem, err);
      patchBooking(id, { [field]: before });
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      toast.error(`${problem}: ${timedOut ? "it took too long, so check it was not saved" : err instanceof Error ? err.message : err}`);
      refreshData();
      return false;
    }
  };

  const handlePaymentModeChange = useStableHandler((bookingId: string, mode: string) =>
    saveField(realBookingId(bookingId), "payment_mode", normaliseOwnerPaymentMode(mode), "Failed to update payment mode"));

  const handleBookingStatusChange = useStableHandler(async (bookingId: string, status: string) => {
    const id = realBookingId(bookingId);
    const booking = bookings.find((row) => isBooking(row, id));
    // Confirming a session whose time has already come starts it.
    const next = status === "confirmed" && booking
      ? getInitialOwnerBookingStatus(booking.booking_date, booking.start_time)
      : status;
    await saveField(id, "status", next, "Failed to update booking status");
  });

  const handleEndCollect = useStableHandler(async (bookingId: string, paymentMode: "cash" | "upi" | "wallet") => {
    const booking = { payment_mode: paymentMode, status: "completed" };
    try {
      await ownerApi("/api/owner/billing", { method: "PUT", body: { bookingId, booking, checkout: true } });
      patchBooking(bookingId, booking);
      bookingSaved(bookingId);
      toast.success("Checkout complete.");
      return true;
    } catch (err) {
      toast.error(`Could not complete checkout: ${err instanceof Error ? err.message : err}`);
      return false;
    }
  });

  /**
   * Unlocks or locks the machines of a booking. How long they stay open is
   * worked out on the server. A failure is always shown: staff must not think
   * a PC was unlocked when the command never arrived.
   */
  const handleStationCommand = useStableHandler(async (bookingId: string, action: "unlock" | "lock") => {
    try {
      const { stations } = await ownerApi<{ stations?: string[] }>("/api/owner/stations", {
        body: { bookingId: realBookingId(bookingId), action },
        fallbackMessage: "Failed to send the command",
      });
      toast.success(`${action === "unlock" ? "Unlocked" : "Locked"} ${stations?.join(", ") || "station"}`);
    } catch (err) {
      console.error("[handleStationCommand]", err);
      toast.error(err instanceof Error ? err.message : "Could not reach the station");
    }
  });

  /**
   * The newest copy of a booking before it is changed, and which one of its
   * machines was clicked. Null, with a message shown, if it cannot be edited.
   */
  const loadLatestBooking = useStableHandler(async (row: BookingRow): Promise<{ booking: BookingRow; itemId: string | null } | null> => {
    const bookingId = row.originalBookingId || row.id;
    const itemId = (row.originalBookingId && row.booking_items?.[0]?.id) || null;

    if (row.deleted_at) {
      toast.error("Deleted bookings cannot be edited.");
      bookingGone(bookingId);
      return null;
    }

    try {
      const params = new URLSearchParams({ bookingId });
      if (row.booking_date) params.set("bookingDate", row.booking_date);
      if (row.cafe_id || currentCafeId) params.set("cafeId", row.cafe_id || currentCafeId);
      const { booking } = await ownerApi<{ booking?: BookingRow }>(`/api/owner/bookings?${params}`, { method: "GET" });
      if (!booking) throw new Error("Failed to load the latest booking");

      if (itemId && !booking.booking_items?.some((item) => item.id === itemId)) {
        toast.error("That booking item no longer exists.");
        bookingSaved(bookingId);
        return null;
      }
      return { booking, itemId };
    } catch (err) {
      if (err instanceof OwnerApiError && err.status === 404) {
        toast.error("This booking was deleted or is no longer available.");
        bookingGone(bookingId);
      } else {
        console.error("Failed to load latest booking:", err);
        toast.error("Failed to load the latest booking details.");
      }
      return null;
    }
  });

  return {
    bookingsMgmtRefreshKey, patchBooking, bookingSaved, bookingGone, loadLatestBooking,
    handlePaymentModeChange, handleBookingStatusChange, handleEndCollect, handleStationCommand,
  };
}
