"use client";

import { downloadCsv } from "@/lib/downloadCsv";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Revenue by café. */
export function RevenueTab() {
  const {
  bookings, cafes, formatCurrency, loadingData, revenueCafeFilter, revenueFilteredCafes,
  setRevenueCafeFilter, stats,
} = useAdminDashboard();
  return (
    <div className="space-y-5">
              {/* Summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Today', value: formatCurrency(stats?.todayRevenue||0), sub: `${stats?.todayBookings||0} bookings`, colorClass: 'text-emerald-400', borderClass: 'border-emerald-500/20', bgClass: 'bg-emerald-500/5' },
                  { label: 'This Week', value: formatCurrency(stats?.weekRevenue||0), sub: 'Last 7 days', colorClass: 'text-blue-400', borderClass: 'border-blue-500/20', bgClass: 'bg-blue-500/5' },
                  { label: 'This Month', value: formatCurrency(stats?.monthRevenue||0), sub: `${new Date().toLocaleString('en-IN', { month: 'long' })} 1st onwards`, colorClass: 'text-violet-400', borderClass: 'border-violet-500/20', bgClass: 'bg-violet-500/5' },
                  { label: 'All Time', value: formatCurrency(stats?.totalRevenue||0), sub: `${stats?.totalBookings||0} total bookings`, colorClass: 'text-amber-400', borderClass: 'border-amber-500/20', bgClass: 'bg-amber-500/5' },
                ].map(c => (
                  <div key={c.label} className={`rounded-2xl ${c.bgClass} border ${c.borderClass} p-5`}>
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-2">{c.label}</p>
                    <p className={`text-2xl font-bold ${c.colorClass}`}>{loadingData ? '…' : c.value}</p>
                    <p className="text-xs text-slate-600 mt-1.5">{c.sub}</p>
                  </div>
                ))}
              </div>

              {/* Source breakdown */}
              {bookings.length > 0 && (() => {
                const onlineRev = bookings.filter(b => b.source?.toLowerCase() === 'online' && b.status !== 'cancelled').reduce((s, b) => s + (b.total_amount || 0), 0);
                const walkinRev = bookings.filter(b => { const src = b.source?.toLowerCase() || ''; return (src === 'walk_in' || src === 'walk-in') && b.status !== 'cancelled'; }).reduce((s, b) => s + (b.total_amount || 0), 0);
                const memberRev = bookings.filter(b => b.source?.toLowerCase() === 'membership' && b.status !== 'cancelled').reduce((s, b) => s + (b.total_amount || 0), 0);
                const total = onlineRev + walkinRev + memberRev || 1;
                return (
                  <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
                    <h3 className="text-sm font-semibold text-white mb-4">Revenue by Source <span className="text-[11px] text-slate-500 font-normal ml-1">(from loaded bookings)</span></h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {[
                        { label: 'Online', rev: onlineRev, pct: (onlineRev/total*100).toFixed(1), color: 'bg-blue-500', textColor: 'text-blue-400' },
                        { label: 'Walk-in', rev: walkinRev, pct: (walkinRev/total*100).toFixed(1), color: 'bg-amber-500', textColor: 'text-amber-400' },
                        { label: 'Membership', rev: memberRev, pct: (memberRev/total*100).toFixed(1), color: 'bg-violet-500', textColor: 'text-violet-400' },
                      ].map(s => (
                        <div key={s.label} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-4">
                          <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">{s.label}</p>
                          <p className={`text-xl font-bold ${s.textColor} mb-2`}>{formatCurrency(s.rev)}</p>
                          <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                            <div className={`h-full ${s.color} rounded-full`} style={{ width: `${s.pct}%` }} />
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{s.pct}% of loaded revenue</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Café filter + export */}
              <div className="flex flex-wrap gap-3 items-center">
                <select value={revenueCafeFilter} onChange={e => setRevenueCafeFilter(e.target.value)} className="px-4 py-2.5 rounded-xl bg-[#0d0d14] border border-white/[0.08] text-sm text-white outline-none">
                  <option value="all">All Cafés</option>
                  {cafes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button onClick={() => {
                  const rows = [['Café', 'Owner', 'City', 'Bookings', 'Revenue (₹)', 'Share %', 'Status']];
                  const total = revenueFilteredCafes.reduce((s, c) => s + (c.total_revenue || 0), 0) || 1;
                  revenueFilteredCafes.forEach(c => rows.push([c.name, c.owner_name||'', c.city||'', String(c.total_bookings||0), String(c.total_revenue||0), ((c.total_revenue||0)/total*100).toFixed(1), c.is_active ? 'Active' : 'Inactive']));
                  downloadCsv('revenue-by-cafe', rows);
                }} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors">
                  ↓ Export CSV
                </button>
                <span className="text-xs text-slate-500">{revenueFilteredCafes.length} café{revenueFilteredCafes.length !== 1 ? 's' : ''} · Total: {formatCurrency(revenueFilteredCafes.reduce((s, c) => s + (c.total_revenue||0), 0))}</span>
              </div>

              {/* Revenue by Café table */}
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-4 border-b border-white/[0.08]">
                  <h3 className="text-sm font-semibold text-white">Revenue by Café</h3>
                </div>
                {cafes.length === 0 ? (
                  <p className="px-5 py-8 text-sm text-slate-500">Visit the Cafés tab first to load café data.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-white/[0.03] border-b border-white/[0.08]">
                        <tr>
                          <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Café</th>
                          <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Owner</th>
                          <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">City</th>
                          <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Bookings</th>
                          <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Revenue</th>
                          <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Share</th>
                          <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Avg / Booking</th>
                          <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {revenueFilteredCafes.map(cafe => {
                          const totalRev = revenueFilteredCafes.reduce((s, c) => s + (c.total_revenue||0), 0) || 1;
                          const share = ((cafe.total_revenue||0)/totalRev*100).toFixed(1);
                          const avgPerBooking = (cafe.total_bookings || 0) > 0 ? Math.round((cafe.total_revenue||0) / cafe.total_bookings!) : 0;
                          const barWidth = ((cafe.total_revenue||0)/totalRev*100).toFixed(0);
                          return (
                            <tr key={cafe.id} className="hover:bg-white/[0.03] transition-colors">
                              <td className="px-4 py-3.5">
                                <div className="text-sm font-semibold text-white">{cafe.name}</div>
                                <div className="text-xs text-slate-500 mt-0.5 truncate max-w-[180px]">{cafe.address}</div>
                                <div className="mt-1.5 h-1 bg-white/[0.06] rounded-full overflow-hidden w-32">
                                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${barWidth}%` }} />
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-sm text-slate-400">{cafe.owner_name||'—'}</td>
                              <td className="px-4 py-3.5 text-sm text-slate-400">{cafe.city||'—'}</td>
                              <td className="px-4 py-3.5 text-sm text-slate-300 text-right">{cafe.total_bookings||0}</td>
                              <td className="px-4 py-3.5 text-sm font-semibold text-emerald-400 text-right">{formatCurrency(cafe.total_revenue||0)}</td>
                              <td className="px-4 py-3.5 text-right">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-400">{share}%</span>
                              </td>
                              <td className="px-4 py-3.5 text-sm text-slate-400 text-right">{avgPerBooking > 0 ? formatCurrency(avgPerBooking) : '—'}</td>
                              <td className="px-4 py-3.5">
                                {cafe.is_active
                                  ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400">Active</span>
                                  : <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-400">Inactive</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
  );
}
