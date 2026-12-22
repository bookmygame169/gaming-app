import { useState } from "react";
import { downloadCsv } from "@/lib/downloadCsv";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { fetchAdminCustomers } from "../adminLookup";
import type { OfflineCustomer } from "../types";
import { useAdminData } from "./useAdminData";

type CustomerBooking = {
  customer_name: string;
  customer_phone: string;
  cafe_id: string;
  total_amount: number | string | null;
  booking_date: string;
  cafes?: { name?: string } | null;
};

/** One entry per phone number, adding up that person's bookings. */
export function groupByPhone(bookings: CustomerBooking[]): OfflineCustomer[] {
  const byPhone = new Map<string, OfflineCustomer>();

  for (const booking of bookings) {
    const amount = Number(booking.total_amount) || 0;
    const visit = {
      cafe_id: booking.cafe_id,
      cafe_name: booking.cafes?.name || "Unknown",
      last_visit: booking.booking_date,
    };
    const customer = byPhone.get(booking.customer_phone);

    if (!customer) {
      byPhone.set(booking.customer_phone, {
        phone: booking.customer_phone,
        name: booking.customer_name,
        total_bookings: 1,
        total_spent: amount,
        ...visit,
      });
      continue;
    }

    customer.total_bookings += 1;
    customer.total_spent += amount;
    if (visit.last_visit > customer.last_visit) Object.assign(customer, visit);
  }

  return [...byPhone.values()];
}

const SORTS = {
  recent: (a: OfflineCustomer, b: OfflineCustomer) => b.last_visit.localeCompare(a.last_visit),
  visits: (a: OfflineCustomer, b: OfflineCustomer) => b.total_bookings - a.total_bookings,
  spend: (a: OfflineCustomer, b: OfflineCustomer) => b.total_spent - a.total_spent,
};

export function useOfflineCustomersTab() {
  const { setError } = useAdminDashboard();
  const { data: customers, loading } = useAdminData<OfflineCustomer[]>({
    key: "offline-customers",
    load: async () => groupByPhone(await fetchAdminCustomers<CustomerBooking>()),
    empty: [],
    onError: () => setError("Failed to load offline customers"),
  });
  const [search, setSearch] = useState("");
  const [cafeFilter, setCafeFilter] = useState("all");
  const [sort, setSort] = useState<keyof typeof SORTS>("recent");

  const filtered = customers
    .filter((customer) => {
      if (cafeFilter !== "all" && customer.cafe_id !== cafeFilter) return false;
      return customer.name.toLowerCase().includes(search.toLowerCase()) || customer.phone.includes(search);
    })
    .sort(SORTS[sort]);

  return {
    customers,
    filtered,
    loading,
    search,
    setSearch,
    cafeFilter,
    setCafeFilter,
    sort,
    setSort,
    downloadCsv: () =>
      downloadCsv("offline-customers", [
        ["Name", "Phone", "Last Café", "Total Visits", "Total Spent (₹)", "Last Visit"],
        ...filtered.map((c) => [c.name, c.phone, c.cafe_name, c.total_bookings, c.total_spent, c.last_visit]),
      ]),
  };
}
