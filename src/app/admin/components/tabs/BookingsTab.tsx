"use client";

import { Pager, thCls } from "../AdminTableHelpers";
import { formatCurrency, formatDate, sourceOf } from "../../format";
import { useBookingsTab } from "../../hooks/useBookingsTab";

/** Every booking on the platform. */
export function BookingsTab() {
  const tab = useBookingsTab();
  const { filters, setFilter } = tab;
  const bookings = tab.table.rows;
  return (
    <div className="space-y-4">
      {/* Quick stats bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Showing', value: `${bookings.length} bookings`, color: 'text-white' },
          { label: 'Total Revenue', value: formatCurrency(bookings.filter(b => b.status !== 'cancelled').reduce((s, b) => s + (b.total_amount || 0), 0)), color: 'text-emerald-400' },
          { label: 'Online', value: `${bookings.filter(b => sourceOf(b) === 'online').length}`, color: 'text-blue-400' },
          { label: 'Walk-in', value: `${bookings.filter(b => sourceOf(b) === 'walkin').length}`, color: 'text-amber-400' },
        ].map(s => (
          <div key={s.label} className="rounded-xl bg-[#0d0d14] border border-white/[0.08] px-4 py-3">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-0.5">{s.label}</p>
            <p className={`text-base font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
        <input
          type="text"
          placeholder="Search by customer, café or phone…"
          value={filters.search}
          onChange={(e) => { setFilter('search', e.target.value); }}
          className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
        />
        <select
          value={filters.status}
          onChange={(e) => { setFilter('status', e.target.value); }}
          className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="in-progress">In Progress</option>
          <option value="confirmed">Confirmed</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={filters.source}
          onChange={(e) => { setFilter('source', e.target.value); }}
          className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
        >
          <option value="all">All Sources</option>
          <option value="online">Online</option>
          <option value="walkin">Walk-in</option>
          <option value="membership">Membership</option>
        </select>
        <div className="flex items-center gap-1">
          <span className="text-xs text-slate-500">From</span>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => { setFilter('from', e.target.value); }}
            className="px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
          />
          <span className="text-xs text-slate-500">To</span>
          <input
            type="date"
            value={filters.to}
            onChange={(e) => { setFilter('to', e.target.value); }}
            className="px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
          />
        </div>
        {tab.isFiltered && (
          <button onClick={tab.clearFilters} className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.06] text-slate-400 hover:bg-white/[0.09] transition-colors">
            ✕ Clear
          </button>
        )}
        <button onClick={tab.downloadCsv} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors">
          ↓ Export CSV
        </button>
      </div>
      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-white/[0.04] border-b border-white/[0.08]">
              <tr>
                <th className={thCls}>Café</th>
                <th className={thCls}>Customer</th>
                <th className={thCls}>Date</th>
                <th className={thCls}>Time</th>
                <th className={thCls}>Duration</th>
                <th className={thCls}>Amount</th>
                <th className={thCls}>Source</th>
                <th className={thCls}>Status</th>
                <th className={`${thCls} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {tab.loading ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Loading bookings…</td></tr>
              ) : tab.table.pageRows.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">No bookings found</td></tr>
              ) : tab.table.pageRows.map(b => (
                <tr key={b.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-4 py-3.5 text-sm font-semibold text-white">{b.cafe_name}</td>
                  <td className="px-4 py-3.5 text-sm">
                    <div className="text-slate-200">{b.user_name}</div>
                    {b.customer_phone && <div className="text-xs text-slate-500 mt-0.5">{b.customer_phone}</div>}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-400">{formatDate(b.booking_date)}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400">{b.start_time}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400">{b.duration} min</td>
                  <td className="px-4 py-3.5 text-sm font-semibold text-emerald-400">{formatCurrency(b.total_amount)}</td>
                  <td className="px-4 py-3.5 text-sm">
                    {sourceOf(b) === 'online'
                      ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400">Online</span>
                      : sourceOf(b) === 'membership'
                      ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-400">Member</span>
                      : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/[0.06] text-slate-400">Walk-in</span>}
                  </td>
                  <td className="px-4 py-3.5 text-sm">
                    <select value={b.status} onChange={e => tab.updateStatus(b.id, e.target.value)} className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
                      {['pending','confirmed','in-progress','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button onClick={() => tab.remove(b.id, b.cafe_name || '')} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager table={tab.table} total={tab.total} />
      </div>
    </div>
  );
}
