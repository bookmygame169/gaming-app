"use client";

import { downloadCsv } from "@/lib/downloadCsv";
import { useAdminDashboard } from "../../context/AdminDashboardContext";
import { formatCurrency, formatDate } from "../../format";
import { useReportsTab } from "../../hooks/useReportsTab";

/** Downloadable reports. */
export function ReportsTab() {
  const { cafes, loadingCafes } = useAdminDashboard();
  const { days, peakHours, sources, loading, periodDays, setPeriodDays } = useReportsTab();
  const total = (field: 'bookings' | 'revenue' | 'cancelled') => days.reduce((sum, day) => sum + day[field], 0);
  const cancelledShare = total('bookings') > 0 ? `${(total('cancelled') / total('bookings') * 100).toFixed(1)}%` : '0%';
  return (
    <div className="space-y-5">
      {/* Period selector */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs text-slate-500 font-semibold uppercase tracking-widest">Period:</span>
        {([30, 60, 90] as const).map(d => (
          <button key={d} onClick={() => setPeriodDays(d)} className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${periodDays === d ? 'bg-blue-500 text-white' : 'bg-white/[0.06] text-slate-400 hover:bg-white/[0.08]'}`}>Last {d} days</button>
        ))}
        {loading && <span className="text-xs text-slate-500">Loading…</span>}
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: `Total Bookings (${periodDays}d)`, value: total('bookings'), color: 'text-blue-400' },
          { label: `Revenue (${periodDays}d)`, value: formatCurrency(total('revenue')), color: 'text-emerald-400' },
          { label: `Cancellations (${periodDays}d)`, value: total('cancelled'), color: 'text-red-400' },
          { label: 'Cancellation Rate', value: cancelledShare, color: 'text-amber-400' },
        ].map(c => (
          <div key={c.label} className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{c.label}</p>
            <p className={`text-2xl font-bold ${c.color}`}>{loading ? '…' : c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Daily trend table */}
        <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Daily Trend</h3>
            <button onClick={() => {
              const rows = [['Date','Bookings','Revenue (₹)','Cancelled'], ...days.map(d => [d.date, d.bookings, d.revenue, d.cancelled])];
              downloadCsv('daily-report', rows);
            }} className="text-xs text-slate-500 hover:text-white transition-colors">↓ CSV</button>
          </div>
          <div className="overflow-y-auto max-h-80">
            {days.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500 text-center">{loading ? 'Loading…' : 'No data for this period.'}</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-white/[0.03] border-b border-white/[0.08] sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Date</th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Bookings</th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Revenue</th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Cancelled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {[...days].reverse().map(d => (
                    <tr key={d.date} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 text-xs text-slate-300">{formatDate(d.date)}</td>
                      <td className="px-4 py-2.5 text-xs text-blue-400 text-right font-semibold">{d.bookings}</td>
                      <td className="px-4 py-2.5 text-xs text-emerald-400 text-right font-semibold">{formatCurrency(d.revenue)}</td>
                      <td className="px-4 py-2.5 text-xs text-right">{d.cancelled > 0 ? <span className="text-red-400">{d.cancelled}</span> : <span className="text-slate-600">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Peak hours */}
        <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Peak Booking Hours</h3>
          {peakHours.length === 0 ? (
            <p className="text-sm text-slate-500">{loading ? 'Loading…' : 'No data.'}</p>
          ) : (
            <div className="space-y-2.5">
              {peakHours.map((h, i) => {
                const max = peakHours[0].count || 1;
                const w = (h.count / max * 100).toFixed(0);
                return (
                  <div key={h.hour} className="flex items-center gap-3">
                    <span className={`w-14 text-xs shrink-0 ${i === 0 ? 'text-amber-400 font-bold' : 'text-slate-400'}`}>{h.hour}</span>
                    <div className="flex-1">
                      <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${i === 0 ? 'bg-amber-400' : 'bg-blue-500/70'}`} style={{ width: `${w}%` }} />
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 w-10 text-right">{h.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Source split */}
        <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Booking Source Split</h3>
          {loading ? <p className="text-sm text-slate-500">Loading…</p> : (
            <div className="space-y-3">
              {[
                { label: 'Online', count: sources.online, rev: sources.onlineRev, color: 'bg-blue-500', textColor: 'text-blue-400' },
                { label: 'Walk-in', count: sources.walkin, rev: sources.walkinRev, color: 'bg-amber-500', textColor: 'text-amber-400' },
                { label: 'Membership', count: sources.membership, rev: sources.membershipRev, color: 'bg-violet-500', textColor: 'text-violet-400' },
              ].map(s => {
                const total = (sources.online + sources.walkin + sources.membership) || 1;
                const pct = (s.count / total * 100).toFixed(1);
                return (
                  <div key={s.label} className="rounded-xl bg-white/[0.04] p-3">
                    <div className="flex justify-between mb-1.5">
                      <span className={`text-sm font-semibold ${s.textColor}`}>{s.label}</span>
                      <span className="text-xs text-slate-400">{s.count} bookings · {formatCurrency(s.rev)}</span>
                    </div>
                    <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                      <div className={`h-full ${s.color} rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">{pct}% of bookings</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top cafés */}
        <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Top Cafés by Revenue</h3>
          {cafes.length === 0 ? (
            <p className="text-sm text-slate-500">{loadingCafes ? 'Loading…' : 'No cafés yet.'}</p>
          ) : (
            <div className="space-y-3">
              {[...cafes].sort((a,b)=>(b.total_revenue||0)-(a.total_revenue||0)).slice(0,7).map((cafe, i) => {
                const max = Math.max(...cafes.map(c=>c.total_revenue||0), 1);
                const w = ((cafe.total_revenue||0)/max*100).toFixed(0);
                return (
                  <div key={cafe.id} className="flex items-center gap-3">
                    <span className={`w-5 text-xs font-bold shrink-0 ${i===0?'text-amber-400':i===1?'text-slate-300':i===2?'text-amber-700':'text-slate-600'}`}>#{i+1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between mb-1">
                        <span className="text-xs text-slate-300 truncate">{cafe.name}</span>
                        <span className="text-xs font-semibold text-emerald-400 ml-2 shrink-0">{formatCurrency(cafe.total_revenue||0)}</span>
                      </div>
                      <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full" style={{width:`${w}%`}} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
