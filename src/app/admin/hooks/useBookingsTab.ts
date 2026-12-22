import { useState } from "react";
import { downloadCsv } from "@/lib/downloadCsv";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { fetchAdminBookings, fetchAdminProfiles } from "../adminLookup";
import { fullName, sourceOf } from "../format";
import type { BookingRow } from "../types";
import { useBookingRows } from "./useBookingRows";
import { useTable } from "./useTable";

const NO_FILTERS = { search: "", status: "all", source: "all", from: "", to: "" };
type Filters = typeof NO_FILTERS;

/** The latest bookings, each with the name of the account that made it. */
async function loadBookings(): Promise<BookingRow[]> {
  const [bookings, profiles] = await Promise.all([fetchAdminBookings<BookingRow>(100), fetchAdminProfiles()]);
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  return bookings.map((booking) => {
    if (!booking.user_id) return { ...booking, user_name: booking.customer_name || "Walk-in" };
    const profile = profileById.get(booking.user_id);
    return { ...booking, user_name: (profile && fullName(profile)) || "Online User" };
  });
}

function matches(booking: BookingRow, filters: Filters): boolean {
  if (filters.status !== "all" && (booking.status || "confirmed") !== filters.status) return false;
  if (filters.source !== "all" && sourceOf(booking) !== filters.source) return false;
  if (filters.from && booking.booking_date < filters.from) return false;
  if (filters.to && booking.booking_date > filters.to) return false;

  const wanted = filters.search.toLowerCase();
  return [booking.user_name, booking.cafe_name, booking.customer_phone].some((text) =>
    (text || "").toLowerCase().includes(wanted)
  );
}

export function useBookingsTab() {
  const { cafeName } = useAdminDashboard();
  const { bookings, loading, updateStatus, remove } = useBookingRows("bookings", loadBookings);
  const [filters, setFilters] = useState(NO_FILTERS);

  const filtered = bookings
    .map((booking) => ({ ...booking, cafe_name: cafeName(booking.cafe_id) }))
    .filter((booking) => matches(booking, filters));
  const table = useTable(filtered);

  return {
    loading,
    updateStatus,
    remove,
    total: filtered.length,
    table,
    filters,
    isFiltered: Object.keys(NO_FILTERS).some((name) => filters[name as keyof Filters] !== NO_FILTERS[name as keyof Filters]),
    setFilter: (name: keyof Filters, value: string) => {
      setFilters((current) => ({ ...current, [name]: value }));
      table.setPage(1);
    },
    clearFilters: () => {
      setFilters(NO_FILTERS);
      table.setPage(1);
    },
    downloadCsv: () =>
      downloadCsv("bookings", [
        ["Café", "Customer", "Phone", "Date", "Time", "Duration (min)", "Amount (₹)", "Source", "Status"],
        ...table.rows.map((b) => [
          b.cafe_name || "", b.user_name || "", b.customer_phone || "",
          b.booking_date, b.start_time, b.duration, b.total_amount, b.source, b.status,
        ]),
      ]),
  };
}
