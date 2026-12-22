"use client";

import { downloadCsv } from "@/lib/downloadCsv";
import { tdCls, thCls } from "../AdminTableHelpers";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Memberships customers have bought. */
export function SubscriptionsTab() {
  const {
  activeSubscriptions, cafes, filteredSubscriptions, formatCurrency, formatDate,
  loadingSubscriptions, setSubscriptionCafeFilter, setSubscriptionSearch,
  subscriptionCafeFilter, subscriptionRevenue, subscriptionSearch,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
              {/* Stats row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Subscriptions', value: filteredSubscriptions.length, color: 'text-white' },
                  { label: 'Currently Active', value: activeSubscriptions.length, color: 'text-emerald-400' },
                  { label: 'Total Revenue', value: formatCurrency(subscriptionRevenue), color: 'text-amber-400' },
                  { label: 'Avg Paid', value: filteredSubscriptions.length > 0 ? formatCurrency(Math.round(subscriptionRevenue / filteredSubscriptions.length)) : '—', color: 'text-blue-400' },
                ].map(s => (
                  <div key={s.label} className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{s.label}</p>
                    <p className={`text-2xl font-bold ${s.color}`}>{loadingSubscriptions ? '…' : s.value}</p>
                  </div>
                ))}
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
                <input
                  type="text"
                  placeholder="Search by customer name or café…"
                  value={subscriptionSearch}
                  onChange={e => setSubscriptionSearch(e.target.value)}
                  className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
                <select value={subscriptionCafeFilter} onChange={e => setSubscriptionCafeFilter(e.target.value)} className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  <option value="all">All Cafés</option>
                  {cafes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
                  {filteredSubscriptions.length} result{filteredSubscriptions.length !== 1 ? 's' : ''}
                </div>
                <button onClick={() => {
                  const rows = [['Customer', 'Phone', 'Café', 'Plan', 'Console', 'Amount Paid (₹)', 'Hours Remaining', 'Timer Active', 'Purchase Date']];
                  filteredSubscriptions.forEach((s) => rows.push([s.customer_name||'', s.customer_phone||'', s.cafe_name||'', s.membership_plans?.name||'', s.membership_plans?.console_type||'', s.amount_paid||0, s.hours_remaining||0, s.timer_active?'Yes':'No', s.purchase_date||'']));
                  downloadCsv('subscriptions', rows);
                }} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors">
                  ↓ Export CSV
                </button>
              </div>

              {/* Table */}
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/[0.04] border-b border-white/[0.08]">
                      <tr>
                        <th className={thCls}>Customer</th>
                        <th className={thCls}>Café</th>
                        <th className={thCls}>Plan</th>
                        <th className={thCls}>Console</th>
                        <th className={thCls}>Hours Left</th>
                        <th className={thCls}>Amount Paid</th>
                        <th className={thCls}>Status</th>
                        <th className={thCls}>Purchase Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {loadingSubscriptions ? (
                        <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">Loading subscriptions…</td></tr>
                      ) : filteredSubscriptions.length === 0 ? (
                        <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No subscriptions found</td></tr>
                      ) : filteredSubscriptions.map((s) => (
                        <tr key={s.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="text-sm font-semibold text-white">{s.customer_name || 'Unknown'}</div>
                            {s.customer_phone && <div className="text-xs text-slate-500 mt-0.5">{s.customer_phone}</div>}
                          </td>
                          <td className={tdCls}>{s.cafe_name}</td>
                          <td className="px-4 py-3.5">
                            <div className="text-sm text-slate-300">{s.membership_plans?.name || '—'}</div>
                            <div className="text-xs text-slate-500 mt-0.5 uppercase">{s.membership_plans?.plan_type || ''}</div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400 uppercase">
                              {s.membership_plans?.console_type || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`text-sm font-semibold ${(s.hours_remaining || 0) <= 1 ? 'text-red-400' : (s.hours_remaining || 0) <= 3 ? 'text-amber-400' : 'text-emerald-400'}`}>
                              {s.hours_remaining != null ? `${Number(s.hours_remaining).toFixed(1)}h` : '—'}
                            </span>
                          </td>
                          <td className={`${tdCls} font-semibold text-emerald-400`}>{formatCurrency(s.amount_paid || 0)}</td>
                          <td className="px-4 py-3.5">
                            {s.timer_active
                              ? <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />Active</span>
                              : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/[0.06] text-slate-400">Idle</span>}
                          </td>
                          <td className={tdCls}>{s.purchase_date ? formatDate(s.purchase_date.slice(0, 10)) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
  );
}
