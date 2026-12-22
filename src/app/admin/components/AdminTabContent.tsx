"use client";

import { AlertTriangle } from "lucide-react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { OverviewTab } from "./tabs/OverviewTab";
import { CafesTab } from "./tabs/CafesTab";
import { ManageCafePanel } from "./tabs/ManageCafePanel";
import { ManageUserPanel } from "./tabs/ManageUserPanel";
import { UsersTab } from "./tabs/UsersTab";
import { OfflineCustomersTab } from "./tabs/OfflineCustomersTab";
import { BookingsTab } from "./tabs/BookingsTab";
import { RevenueTab } from "./tabs/RevenueTab";
import { ReportsTab } from "./tabs/ReportsTab";
import { AnnouncementsTab } from "./tabs/AnnouncementsTab";
import { AuditLogsTab } from "./tabs/AuditLogsTab";
import { CouponsTab } from "./tabs/CouponsTab";
import { SubscriptionsTab } from "./tabs/SubscriptionsTab";
import { SettingsTab } from "./tabs/SettingsTab";
import { OwnerAccessTab } from "./tabs/OwnerAccessTab";

export function AdminTabContent() {
  const { activeTab, error, managedCafeId, managedUserId } = useAdminDashboard();

  return (
    <div className="p-5 md:p-8 pb-16 space-y-6">
      {error && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm">
          <AlertTriangle size={16} className="shrink-0" />{error}
        </div>
      )}
          {/* Error Message */}
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && <OverviewTab />}


          {/* ─── CAFES TAB ─── */}
          {activeTab === 'cafes' && !managedCafeId && <CafesTab />}

          {/* ─── CAFE MANAGE PANEL ─── */}
          {activeTab === 'cafes' && managedCafeId && <ManageCafePanel />}

          {/* ─── USERS TAB ─── */}
          {activeTab === 'users' && managedUserId && <ManageUserPanel />}

          {activeTab === 'users' && !managedUserId && <UsersTab />}

          {/* ─── OFFLINE CUSTOMERS TAB ─── */}
          {activeTab === 'offline-customers' && <OfflineCustomersTab />}

          {/* ─── BOOKINGS TAB ─── */}
          {activeTab === 'bookings' && <BookingsTab />}

          {/* ─── REVENUE TAB ─── */}
          {activeTab === 'revenue' && <RevenueTab />}

          {/* ─── REPORTS TAB ─── */}
          {activeTab === 'reports' && <ReportsTab />}

          {/* ─── ANNOUNCEMENTS TAB ─── */}
          {activeTab === 'announcements' && <AnnouncementsTab />}

          {/* ─── AUDIT LOGS TAB ─── */}
          {activeTab === 'audit-logs' && <AuditLogsTab />}

          {/* ─── COUPONS TAB ─── */}
          {activeTab === 'coupons' && <CouponsTab />}

          {/* ─── SUBSCRIPTIONS TAB ─── */}
          {activeTab === 'subscriptions' && <SubscriptionsTab />}

          {/* ─── SETTINGS TAB ─── */}
          {activeTab === 'settings' && <SettingsTab />}

          {/* ─── OWNER ACCESS TAB ─── */}
          {activeTab === 'owner-access' && <OwnerAccessTab />}
    </div>
  );
}
