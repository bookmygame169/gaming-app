import { logAdminAction } from "@/lib/auditLog";
import { adminApi, orAlert } from "../adminApi";
import type { BookingRow } from "../types";
import { useAdminData } from "./useAdminData";
import { useAdminDashboard } from "../context/AdminDashboardContext";

/** A list of bookings an admin can change: the platform's latest, one café's, or one customer's. */
export function useBookingRows(key: string, load: () => Promise<BookingRow[]>) {
  const { setError } = useAdminDashboard();
  const bookings = useAdminData<BookingRow[]>({
    key,
    load,
    empty: [],
    onError: () => setError("Failed to load bookings data"),
  });

  return {
    bookings: bookings.data,
    loading: bookings.loading,
    reload: bookings.reload,

    updateStatus: (bookingId: string, status: string) =>
      orAlert("Failed to update status", async () => {
        await adminApi("bookings", "PUT", { bookingId, status });
        bookings.setData((rows) => rows.map((row) => (row.id === bookingId ? { ...row, status } : row)));
      }),

    remove: async (bookingId: string, cafeName: string) => {
      if (!confirm(`Delete booking from "${cafeName}"? This cannot be undone.`)) return;
      await orAlert("Failed to delete booking", async () => {
        await adminApi("bookings", "DELETE", { bookingId });
        bookings.setData((rows) => rows.filter((row) => row.id !== bookingId));
        await logAdminAction({ action: "delete", entityType: "booking", entityId: bookingId, details: { cafeName } });
      });
    },
  };
}
