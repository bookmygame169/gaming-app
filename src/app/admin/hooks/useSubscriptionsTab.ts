import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { fetchAdminSubscriptions } from "../adminLookup";
import { useAdminData } from "./useAdminData";

export type SubscriptionRow = {
  id: string;
  cafe_id: string;
  customer_name: string | null;
  customer_phone: string | null;
  amount_paid: number | string | null;
  purchase_date: string | null;
  hours_remaining: number | string | null;
  timer_active: boolean | null;
  membership_plans?: { name?: string; console_type?: string; plan_type?: string } | null;
};

export function useSubscriptionsTab() {
  const { cafeName, setError } = useAdminDashboard();
  const { data, loading } = useAdminData<SubscriptionRow[]>({
    key: "subscriptions",
    load: () => fetchAdminSubscriptions<SubscriptionRow>(),
    empty: [],
    onError: () => setError("Failed to load subscriptions"),
  });
  const [search, setSearch] = useState("");
  const [cafeFilter, setCafeFilter] = useState("all");

  const wanted = search.toLowerCase();
  const filtered = data
    .map((row) => ({ ...row, cafe_name: cafeName(row.cafe_id) }))
    .filter((row) => {
      if (cafeFilter !== "all" && row.cafe_id !== cafeFilter) return false;
      return (row.customer_name || "").toLowerCase().includes(wanted) || row.cafe_name.toLowerCase().includes(wanted);
    });

  return {
    loading,
    filtered,
    active: filtered.filter((row) => row.timer_active),
    revenue: filtered.reduce((sum, row) => sum + (Number(row.amount_paid) || 0), 0),
    search,
    setSearch,
    cafeFilter,
    setCafeFilter,
  };
}
