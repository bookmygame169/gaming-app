"use client";

import { thCls } from "../AdminTableHelpers";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Walk-in customers known only by the phone number on their bookings. */
export function OfflineCustomersTab() {
  const {
  cafes, downloadOfflineCustomersCSV, filteredOfflineCustomers, formatCurrency, formatDate,
  offlineCafeFilter, offlineCustomers, offlineCustomersLoading, offlineSearch, offlineSort,
  setOfflineCafeFilter, setOfflineSearch, setOfflineSort,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
              {/* Stats strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Unique Customers', value: offlineCustomers.length, color: 'text-blue-400' },
                  { label: 'Filtered Results', value: filteredOfflineCustomers.length, color: 'text-violet-400' },
                  { label: 'Total Walk-in Bookings', value: offlineCustomers.reduce((s, c) => s + c.total_bookings, 0), color: 'text-emerald-400' },
                  { label: 'Total Walk-in Revenue', value: formatCurrency(offlineCustomers.reduce((s, c) => s + c.total_spent, 0)), color: 'text-amber-400' },
                ].map(s => (
                  <div key={s.label} className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-4">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{s.label}</p>
                    <p className={`text-xl font-bold ${s.color}`}>{offlineCustomersLoading ? '…' : s.value}</p>
                  </div>
                ))}
              </div>

              {/* Filters */}
              <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
                <input
                  type="text"
                  placeholder="Search by name or phone…"
                  value={offlineSearch}
                  onChange={e => setOfflineSearch(e.target.value)}
                  className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500/50"
                />
                <select
                  value={offlineCafeFilter}
                  onChange={e => setOfflineCafeFilter(e.target.value)}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
                >
                  <option value="all">All Cafés</option>
                  {cafes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {/* Sort buttons */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.06]">
                  {([
                    { key: 'recent', label: 'Recent' },
                    { key: 'visits', label: 'Top Visits' },
                    { key: 'spend',  label: 'Top Spend' },
                  ] as const).map(s => (
                    <button
                      key={s.key}
                      onClick={() => setOfflineSort(s.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${offlineSort === s.key ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
                  {filteredOfflineCustomers.length} result{filteredOfflineCustomers.length !== 1 ? 's' : ''}
                </div>
                <button
                  onClick={downloadOfflineCustomersCSV}
                  disabled={filteredOfflineCustomers.length === 0}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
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
                        <th className={thCls}>Phone</th>
                        <th className={thCls}>Last Café</th>
                        <th className={thCls}>Bookings</th>
                        <th className={thCls}>Total Spent</th>
                        <th className={thCls}>Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {offlineCustomersLoading ? (
                        <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Loading offline customers…</td></tr>
                      ) : filteredOfflineCustomers.length === 0 ? (
                        <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">No offline customers found</td></tr>
                      ) : filteredOfflineCustomers.map(c => (
                        <tr key={c.phone} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-violet-500/15 flex items-center justify-center text-violet-400 text-xs font-bold shrink-0">
                                {c.name.charAt(0).toUpperCase()}
                              </div>
                              <span className="text-sm font-semibold text-white">{c.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-sm font-mono text-slate-300">{c.phone}</td>
                          <td className="px-4 py-3.5 text-sm text-slate-400">{c.cafe_name}</td>
                          <td className="px-4 py-3.5">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400">
                              {c.total_bookings} {c.total_bookings === 1 ? 'visit' : 'visits'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-sm font-semibold text-emerald-400">{formatCurrency(c.total_spent)}</td>
                          <td className="px-4 py-3.5 text-sm text-slate-400">{formatDate(c.last_visit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
  );
}
