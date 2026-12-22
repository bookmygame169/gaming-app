import { useState } from "react";
import { getBookingGamingTotal } from "@/lib/ownerRevenue";
import type { BookingRow } from "../types";
import { ownerApi } from "../ownerApi";
import { useStableHandler } from "./useStableHandler";
import type { useBookingActions } from "./useBookingActions";
import type { OwnerToast } from "./useToast";

/** Deleting the booking that is open for editing, or just one machine of it. */
export function useDeleteBooking({ editing, closeEdit, patchBooking, bookingSaved, bookingGone, toast }:
  Pick<ReturnType<typeof useBookingActions>, "patchBooking" | "bookingSaved" | "bookingGone"> & {
    editing: { booking: BookingRow; itemId: string | null } | null;
    closeEdit: () => void;
    toast: OwnerToast;
  }) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteRemark, setDeleteRemark] = useState("");
  const [deletingBooking, setDeletingBooking] = useState(false);

  const closeDelete = useStableHandler(() => {
    setShowDeleteConfirm(false);
    setDeleteRemark("");
  });

  const deleteItem = async (booking: BookingRow, itemId: string) => {
    const items = booking.booking_items || [];
    const left = items.filter((item) => item.id !== itemId);
    const price = Number(items.find((item) => item.id === itemId)?.price) || 0;
    // Gaming only: snacks are kept, and counted, separately.
    const newTotalAmount = price > 0
      ? Math.max(0, getBookingGamingTotal(booking) - price)
      : left.reduce((sum, item) => sum + (Number(item.price) || 0), 0);

    await ownerApi("/api/owner/billing", {
      method: "DELETE",
      body: { bookingId: booking.id, specificItemId: itemId, newTotalAmount },
      fallbackMessage: "Failed to delete booking item",
    });
    patchBooking(booking.id, { booking_items: left, total_amount: newTotalAmount });
    bookingSaved(booking.id);
    toast.success("Console removed from booking successfully!");
  };

  const deleteWhole = async (booking: BookingRow) => {
    await ownerApi("/api/owner/billing", {
      method: "DELETE",
      body: {
        bookingId: booking.id,
        bookingItemIds: (booking.booking_items || []).map((item) => item.id),
        deleted_remark: deleteRemark.trim() || null,
      },
      fallbackMessage: "Failed to delete booking",
    });
    bookingGone(booking.id);
  };

  const handleDeleteBooking = useStableHandler(async () => {
    if (!editing) return;
    const { booking, itemId } = editing;
    setDeletingBooking(true);
    try {
      if (itemId && (booking.booking_items?.length ?? 0) > 1) await deleteItem(booking, itemId);
      else await deleteWhole(booking);
      closeEdit();
      closeDelete();
    } catch (err) {
      console.error("Error deleting booking:", err);
      toast.error(`Failed to delete booking: ${err instanceof Error ? err.message : err}`);
    } finally {
      setDeletingBooking(false);
    }
  });

  return { showDeleteConfirm, setShowDeleteConfirm, closeDelete, deleteRemark, setDeleteRemark, deletingBooking, handleDeleteBooking };
}
