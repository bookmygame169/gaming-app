"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { getIndiaDateDaysAgo, getIndiaDateString } from "@/lib/indiaTime";
import { useAdminAuth } from "./useAdminAuth";
import { useAdminData } from "./useAdminData";
import { adminPathForTab, type AdminRouteTab } from "../navigation";
import { fetchAdminProfileCounts, fetchAdminProfiles, fetchBookingStats, fetchCafeRollup } from "../adminLookup";
import { fullName } from "../format";
import type { AdminStats, CafeRow, NavTab } from "../types";

/** The tabs that show, filter by or name cafés. */
const TABS_WITH_CAFES = new Set<AdminRouteTab>([
  "cafes", "users", "offline-customers", "bookings", "subscriptions",
  "coupons", "revenue", "reports", "owner-access",
]);

const CAFE_COLUMNS = `
  id, name, slug, address, city, phone, email, description, opening_hours, owner_id,
  is_active, is_featured, created_at, price_starts_from, hourly_price,
  ps5_count, ps4_count, xbox_count, pc_count, vr_count, pool_count, snooker_count,
  arcade_count, steering_wheel_count, racing_sim_count
`;

async function loadStats(): Promise<AdminStats> {
  const today = getIndiaDateString();
  const countCafes = () => supabase.from("cafes").select("id", { count: "exact", head: true });

  const [all, active, inactive, people, bookings] = await Promise.all([
    countCafes(),
    countCafes().eq("is_active", true),
    countCafes().eq("is_active", false),
    fetchAdminProfileCounts(),
    fetchBookingStats(today, getIndiaDateDaysAgo(7), `${today.slice(0, 7)}-01`),
  ]);

  return {
    totalCafes: all.count || 0,
    activeCafes: active.count || 0,
    pendingCafes: inactive.count || 0,
    totalUsers: people.totalUsers,
    totalOwners: people.totalOwners,
    totalBookings: bookings.totalBookings,
    todayBookings: bookings.todayBookings,
    todayRevenue: bookings.revenueToday,
    weekRevenue: bookings.revenueWeek,
    monthRevenue: bookings.revenueMonth,
    totalRevenue: bookings.revenueAll,
  };
}

async function loadCafes(): Promise<CafeRow[]> {
  const [{ data, error }, rollup, profiles] = await Promise.all([
    supabase.from("cafes").select(CAFE_COLUMNS).order("created_at", { ascending: false }),
    fetchCafeRollup(),
    fetchAdminProfiles(),
  ]);
  if (error) throw error;

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  return (data || []).map((cafe) => {
    const owner = profileById.get(cafe.owner_id);
    return {
      ...cafe,
      owner_name: (owner && fullName(owner)) || "Unknown Owner",
      owner_phone: owner?.phone || undefined,
      total_bookings: rollup[cafe.id]?.bookings ?? 0,
      total_revenue: rollup[cafe.id]?.revenue ?? 0,
    };
  });
}

/** What every admin tab shares. Each tab's own data lives in its own hook, next to this one. */
export function useAdminDashboardController(activeTab: AdminRouteTab) {
  const router = useRouter();
  const { allowed: isAdmin, checkingRole: isChecking } = useAdminAuth();
  const [isMobile, setIsMobile] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Old links looked like /admin?tab=cafes.
  useEffect(() => {
    const urlTab = new URLSearchParams(window.location.search).get("tab");
    if (urlTab) router.replace(adminPathForTab(urlTab));
  }, [router]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 1024);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const stats = useAdminData<AdminStats | null>({
    key: isAdmin ? "stats" : null,
    load: loadStats,
    empty: null,
    onError: () => setError("Failed to load platform statistics"),
  });

  const cafes = useAdminData<CafeRow[]>({
    key: isAdmin && TABS_WITH_CAFES.has(activeTab) ? "cafes" : null,
    load: loadCafes,
    empty: [],
    onError: () => setError("Failed to load cafés data"),
  });

  return {
    activeTab,
    router,
    isAdmin,
    isChecking,
    isMobile,
    mobileMenuOpen,
    setMobileMenuOpen,
    handleTabChange: (tab: NavTab) => {
      setMobileMenuOpen(false);
      router.push(adminPathForTab(tab));
    },
    error,
    setError,
    stats: stats.data,
    loadingStats: stats.loading,
    reloadStats: stats.reload,
    cafes: cafes.data,
    loadingCafes: cafes.loading,
    setCafes: cafes.setData,
    reloadCafes: cafes.reload,
    cafeName: (cafeId: string) =>
      cafes.data.find((cafe) => cafe.id === cafeId)?.name || (cafes.loading ? "…" : "Unknown Café"),
  };
}
