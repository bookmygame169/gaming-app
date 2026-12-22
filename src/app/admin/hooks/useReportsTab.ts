import { useState } from "react";
import { getIndiaDateDaysAgo } from "@/lib/indiaTime";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { fetchAdminReportBookings } from "../adminLookup";
import { useAdminData } from "./useAdminData";

export type ReportBooking = {
  booking_date: string;
  start_time: string;
  total_amount: number;
  status: string;
  source: string | null;
};

/** "7:30 pm" and "19:30" are both "7 PM". */
export function hourLabel(startTime: string | null): string {
  const time = (startTime || "").trim();
  const hour = (parseInt(time, 10) || 0) % (/[ap]m/i.test(time) ? 12 : 24) + (/pm/i.test(time) ? 12 : 0);
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

/** Adds up a period's bookings by day, by starting hour and by where they came from. */
export function summariseBookings(bookings: ReportBooking[]) {
  const days = new Map<string, { date: string; bookings: number; revenue: number; cancelled: number }>();
  const hours = new Map<string, number>();
  const sources = { online: 0, walkin: 0, membership: 0, onlineRev: 0, walkinRev: 0, membershipRev: 0 };

  for (const booking of bookings) {
    const cancelled = booking.status === "cancelled";
    const revenue = cancelled ? 0 : Number(booking.total_amount) || 0;

    const date = (booking.booking_date || "").slice(0, 10);
    const day = days.get(date) ?? { date, bookings: 0, revenue: 0, cancelled: 0 };
    day.bookings += 1;
    day.revenue += revenue;
    if (cancelled) day.cancelled += 1;
    days.set(date, day);

    const hour = hourLabel(booking.start_time);
    hours.set(hour, (hours.get(hour) || 0) + 1);

    const source = (booking.source || "").toLowerCase();
    const kind = source === "online" || source === "membership" ? source : "walkin";
    sources[kind] += 1;
    sources[`${kind}Rev`] += revenue;
  }

  return {
    days: [...days.values()],
    peakHours: [...hours].map(([hour, count]) => ({ hour, count })).sort((a, b) => b.count - a.count).slice(0, 10),
    sources,
  };
}

export function useReportsTab() {
  const { setError } = useAdminDashboard();
  const [periodDays, setPeriodDays] = useState<30 | 60 | 90>(30);
  const { data, loading } = useAdminData({
    key: `report-${periodDays}`,
    load: async () => summariseBookings(await fetchAdminReportBookings<ReportBooking>(getIndiaDateDaysAgo(periodDays))),
    empty: summariseBookings([]),
    onError: () => setError("Failed to load the report"),
  });

  return { ...data, loading, periodDays, setPeriodDays };
}
