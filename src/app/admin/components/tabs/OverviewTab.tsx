"use client";

import {
  BarChart3, CalendarCheck, ChevronRight, IndianRupee, KeyRound, Megaphone, Shield, Store,
  Users,
} from "lucide-react";
import type { NavTab } from "../../types";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Platform totals, recent activity and shortcuts. */
export function OverviewTab() {
  const {
  activeCafeRate, averageBookingsPerCafe, averageRevenuePerBooking, formatCurrency,
  handleTabChange, loadingData, stats,
} = useAdminDashboard();
  return (
    <div className="space-y-5">
              {/* Revenue Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Today", value: formatCurrency(stats?.todayRevenue || 0), sub: `${stats?.todayBookings || 0} bookings today`, color: "text-emerald-400", glow: "from-emerald-500/10" },
                  { label: "This Month", value: formatCurrency(stats?.monthRevenue || 0), sub: `${new Date().toLocaleString('en-IN', { month: 'long' })} 1st onwards`, color: "text-blue-400", glow: "from-blue-500/10" },
                  { label: "This Week", value: formatCurrency(stats?.weekRevenue || 0), sub: "Last 7 days", color: "text-violet-400", glow: "from-violet-500/10" },
                  { label: "All Time", value: formatCurrency(stats?.totalRevenue || 0), sub: "Platform total", color: "text-amber-400", glow: "from-amber-500/10" },
                ].map(c => (
                  <div key={c.label} className={`relative overflow-hidden rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5`}>
                    <div className={`absolute inset-0 bg-gradient-to-br ${c.glow} to-transparent pointer-events-none`} />
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-2">{c.label} Revenue</p>
                    <p className={`text-2xl font-bold ${c.color} leading-none`}>{loadingData ? "…" : c.value}</p>
                    <p className="text-xs text-slate-600 mt-1.5">{c.sub}</p>
                  </div>
                ))}
              </div>

              {/* Platform Stats Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: "Total Cafés", value: stats?.totalCafes || 0, sub: `${stats?.activeCafes || 0} active · ${stats?.pendingCafes || 0} inactive`, icon: <Store size={16} />, iconBg: "bg-blue-500/10 text-blue-400", tab: "cafes" as NavTab },
                  { label: "Registered Users", value: stats?.totalUsers || 0, sub: `${stats?.totalOwners || 0} café owners`, icon: <Users size={16} />, iconBg: "bg-violet-500/10 text-violet-400", tab: "users" as NavTab },
                  { label: "Total Bookings", value: stats?.totalBookings || 0, sub: `${stats?.todayBookings || 0} booked today`, icon: <CalendarCheck size={16} />, iconBg: "bg-emerald-500/10 text-emerald-400", tab: "bookings" as NavTab },
                  { label: "Avg per Booking", value: formatCurrency(averageRevenuePerBooking), sub: `${averageBookingsPerCafe} bookings / café avg`, icon: <BarChart3 size={16} />, iconBg: "bg-amber-500/10 text-amber-400", tab: "revenue" as NavTab },
                ].map(c => (
                  <button key={c.label} onClick={() => handleTabChange(c.tab)} className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 text-left hover:border-white/[0.09] hover:bg-white/[0.04] transition-all group">
                    <div className="flex items-start justify-between mb-3">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest">{c.label}</p>
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${c.iconBg}`}>{c.icon}</div>
                    </div>
                    <p className="text-2xl font-bold text-white leading-none">{loadingData ? "…" : c.value}</p>
                    <p className="text-xs text-slate-600 mt-1.5">{c.sub}</p>
                  </button>
                ))}
              </div>

              {/* Bottom row: Platform health + Quick actions */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Health metrics */}
                <div className="lg:col-span-2 rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
                  <h3 className="text-sm font-semibold text-white mb-4">Platform Health</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      { label: "Network Activated", value: `${activeCafeRate}%`, note: `${stats?.activeCafes || 0} of ${stats?.totalCafes || 0} cafés live`, color: "text-emerald-400", bar: activeCafeRate },
                      { label: "Avg Booking Value", value: formatCurrency(averageRevenuePerBooking), note: "Gross ÷ total bookings", color: "text-blue-400", bar: Math.min(100, averageRevenuePerBooking / 10) },
                      { label: "Bookings / Café", value: `${averageBookingsPerCafe}`, note: "Platform activity density", color: "text-amber-400", bar: Math.min(100, averageBookingsPerCafe) },
                    ].map(m => (
                      <div key={m.label} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-4">
                        <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">{m.label}</p>
                        <p className={`text-xl font-bold ${m.color} mb-1`}>{loadingData ? "…" : m.value}</p>
                        <div className="h-1 rounded-full bg-white/[0.08] mb-2 overflow-hidden">
                          <div className="h-full rounded-full bg-current transition-all" style={{ width: `${m.bar}%` }} />
                        </div>
                        <p className="text-[11px] text-slate-600">{m.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
                  <h3 className="text-sm font-semibold text-white mb-4">Quick Actions</h3>
                  <div className="space-y-2">
                    {[
                      { label: "Manage Cafés", icon: <Store size={14} />, tab: "cafes" as NavTab },
                      { label: "View Bookings", icon: <CalendarCheck size={14} />, tab: "bookings" as NavTab },
                      { label: "Revenue Report", icon: <IndianRupee size={14} />, tab: "revenue" as NavTab },
                      { label: "Owner Access", icon: <KeyRound size={14} />, tab: "owner-access" as NavTab },
                      { label: "Audit Trail", icon: <Shield size={14} />, tab: "audit-logs" as NavTab },
                      { label: "Announcements", icon: <Megaphone size={14} />, tab: "announcements" as NavTab },
                    ].map(a => (
                      <button key={a.tab} onClick={() => handleTabChange(a.tab)} className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 bg-white/[0.03] hover:bg-white/[0.06] hover:text-white transition-all">
                        <span className="flex items-center gap-2.5 text-slate-500">{a.icon}<span className="text-slate-300">{a.label}</span></span>
                        <ChevronRight size={14} className="text-slate-600" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
  );
}
