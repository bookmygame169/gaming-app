"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** The admin's own sign-in and platform settings. */
export function SettingsTab() {
  const {
  confirmPassword, currentPassword, formatCurrency, loadingData, newPassword, newUsername,
  saveAdminSettings, savingSettings, setConfirmPassword, setCurrentPassword, setNewPassword,
  setNewUsername, settingsMessage, stats,
} = useAdminDashboard();
  return (
    <div className="max-w-2xl space-y-5">
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-6 space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-white">Admin Credentials</h3>
                  <p className="text-xs text-slate-500 mt-1">Update your admin login username and password</p>
                </div>

                {settingsMessage && (
                  <div className={`px-4 py-3 rounded-xl text-sm border ${settingsMessage.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                    {settingsMessage.text}
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-widest">Current Password *</label>
                    <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Enter current password" className="w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50" />
                  </div>
                  <div className="h-px bg-white/[0.06]" />
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-widest">New Username <span className="text-slate-600 normal-case font-normal">(optional)</span></label>
                    <input type="text" value={newUsername} onChange={e => setNewUsername(e.target.value)} placeholder="Leave blank to keep current" className="w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-widest">New Password <span className="text-slate-600 normal-case font-normal">(optional)</span></label>
                    <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Leave blank to keep current" className="w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-widest">Confirm Password</label>
                    <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" disabled={!newPassword} className="w-full px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50 disabled:opacity-40 disabled:cursor-not-allowed" />
                  </div>
                  <button
                    onClick={saveAdminSettings}
                    disabled={savingSettings || !currentPassword}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {savingSettings ? 'Saving…' : 'Save Changes'}
                  </button>
                  <p className="text-xs text-slate-600">* Current password is required to make any changes</p>
                </div>
              </div>

              {/* Platform Info */}
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-white">Platform Overview</h3>
                  <p className="text-xs text-slate-500 mt-1">Live stats across the entire BookMyGame network</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Total Cafés', value: stats?.totalCafes || 0 },
                    { label: 'Active Cafés', value: stats?.activeCafes || 0 },
                    { label: 'Total Users', value: stats?.totalUsers || 0 },
                    { label: 'Total Bookings', value: stats?.totalBookings || 0 },
                    { label: 'Today Revenue', value: formatCurrency(stats?.todayRevenue || 0) },
                    { label: 'Platform Revenue', value: formatCurrency(stats?.totalRevenue || 0) },
                  ].map(s => (
                    <div key={s.label} className="rounded-xl bg-white/[0.04] border border-white/[0.06] px-4 py-3">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{s.label}</p>
                      <p className="text-lg font-bold text-white">{loadingData ? '…' : s.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Danger Zone */}
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-red-400">Danger Zone</h3>
                  <p className="text-xs text-slate-500 mt-1">Destructive admin actions — proceed with extreme caution</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => { if (window.confirm('Reload all platform data from database?')) window.location.reload(); }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] border border-white/[0.09] text-slate-300 hover:bg-white/[0.09] transition-colors"
                  >
                    <RefreshCw size={14} />Force Full Reload
                  </button>
                  <button
                    onClick={() => { if (window.confirm('Clear all browser caches and reload?')) { localStorage.clear(); sessionStorage.clear(); window.location.reload(); } }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/15 transition-colors"
                  >
                    <AlertTriangle size={14} />Clear Client Cache
                  </button>
                </div>
              </div>
            </div>
  );
}
