"use client";

import type { ComponentType } from "react";
import { AlertTriangle } from "lucide-react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import type { AdminRouteTab } from "../navigation";
import { AnnouncementsTab } from "./tabs/AnnouncementsTab";
import { AuditLogsTab } from "./tabs/AuditLogsTab";
import { BookingsTab } from "./tabs/BookingsTab";
import { CafesTab } from "./tabs/CafesTab";
import { CouponsTab } from "./tabs/CouponsTab";
import { OfflineCustomersTab } from "./tabs/OfflineCustomersTab";
import { OverviewTab } from "./tabs/OverviewTab";
import { OwnerAccessTab } from "./tabs/OwnerAccessTab";
import { ReportsTab } from "./tabs/ReportsTab";
import { RevenueTab } from "./tabs/RevenueTab";
import { SettingsTab } from "./tabs/SettingsTab";
import { SubscriptionsTab } from "./tabs/SubscriptionsTab";
import { UsersTab } from "./tabs/UsersTab";

const TABS: Record<AdminRouteTab, ComponentType> = {
  overview: OverviewTab,
  cafes: CafesTab,
  users: UsersTab,
  'offline-customers': OfflineCustomersTab,
  bookings: BookingsTab,
  revenue: RevenueTab,
  reports: ReportsTab,
  announcements: AnnouncementsTab,
  'audit-logs': AuditLogsTab,
  coupons: CouponsTab,
  subscriptions: SubscriptionsTab,
  settings: SettingsTab,
  'owner-access': OwnerAccessTab,
};

export function AdminTabContent() {
  const { activeTab, error } = useAdminDashboard();
  const Tab = TABS[activeTab];

  return (
    <div className="p-5 md:p-8 pb-16 space-y-6">
      {error && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          <AlertTriangle size={16} className="shrink-0" />{error}
        </div>
      )}
      <Tab />
    </div>
  );
}
