"use client";

import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Every booking on the platform. */
export function BookingsTab() {
  const {
  bookingDateFrom, bookingDateTo, bookingPage, bookingSearch, bookingSourceFilter,
  bookingStatusFilter, deleteBookingAdmin, downloadBookingsCSV, filteredBookings,
  formatCurrency, formatDate, itemsPerPage, loadingData, paginatedBookings,
  setBookingDateFilter, setBookingDateFrom, setBookingDateTo, setBookingPage, setBookingSearch,
  setBookingSourceFilter, setBookingStatusFilter, totalBookingPages, updateBookingStatus,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
              {/* Quick stats bar */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Showing', value: `${filteredBookings.length} bookings`, color: 'text-white' },
                  { label: 'Total Revenue', value: formatCurrency(filteredBookings.filter(b => b.status !== 'cancelled').reduce((s, b) => s + (b.total_amount || 0), 0)), color: 'text-emerald-400' },
                  { label: 'Online', value: `${filteredBookings.filter(b => (b.source || '').toLowerCase() === 'online').length}`, color: 'text-blue-400' },
                  { label: 'Walk-in', value: `${filteredBookings.filter(b => { const s = (b.source || '').toLowerCase(); return s === 'walk_in' || s === 'walk-in'; }).length}`, color: 'text-amber-400' },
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
                  value={bookingSearch}
                  onChange={(e) => { setBookingSearch(e.target.value); setBookingPage(1); }}
                  className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
                <select
                  value={bookingStatusFilter}
                  onChange={(e) => { setBookingStatusFilter(e.target.value); setBookingPage(1); }}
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
                  value={bookingSourceFilter}
                  onChange={(e) => { setBookingSourceFilter(e.target.value); setBookingPage(1); }}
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
                    value={bookingDateFrom}
                    onChange={(e) => { setBookingDateFrom(e.target.value); setBookingDateFilter(''); setBookingPage(1); }}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
                  />
                  <span className="text-xs text-slate-500">To</span>
                  <input
                    type="date"
                    value={bookingDateTo}
                    onChange={(e) => { setBookingDateTo(e.target.value); setBookingDateFilter(''); setBookingPage(1); }}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
                  />
                </div>
                {(bookingDateFrom || bookingDateTo || bookingSourceFilter !== 'all' || bookingStatusFilter !== 'all' || bookingSearch) && (
                  <button onClick={() => { setBookingDateFrom(''); setBookingDateTo(''); setBookingDateFilter(''); setBookingSourceFilter('all'); setBookingStatusFilter('all'); setBookingSearch(''); setBookingPage(1); }} className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.06] text-slate-400 hover:bg-white/[0.09] transition-colors">
                    ✕ Clear
                  </button>
                )}
                <button onClick={downloadBookingsCSV} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors">
                  ↓ Export CSV
                </button>
              </div>
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/[0.04] border-b border-white/[0.08]">
                      <tr>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Café</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Customer</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Date</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Time</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Duration</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Amount</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Source</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Status</th>
                        <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {loadingData ? (
                        <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Loading bookings…</td></tr>
                      ) : paginatedBookings.length === 0 ? (
                        <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">No bookings found</td></tr>
                      ) : paginatedBookings.map(b => (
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
                            {b.source === 'online'
                              ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400">Online</span>
                              : b.source === 'membership'
                              ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-400">Member</span>
                              : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/[0.06] text-slate-400">Walk-in</span>}
                          </td>
                          <td className="px-4 py-3.5 text-sm">
                            <select value={b.status} onChange={e => updateBookingStatus(b.id, e.target.value)} className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
                              {['pending','confirmed','in-progress','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button onClick={() => deleteBookingAdmin(b.id, b.cafe_name || '')} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalBookingPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06]">
                    <span className="text-xs text-slate-500">{((bookingPage-1)*itemsPerPage)+1}–{Math.min(bookingPage*itemsPerPage, filteredBookings.length)} of {filteredBookings.length}</span>
                    <div className="flex gap-1">
                      <button onClick={() => setBookingPage(p=>Math.max(1,p-1))} disabled={bookingPage===1} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-slate-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">Prev</button>
                      {Array.from({length:Math.min(5,totalBookingPages)},(_,i)=>{const n=totalBookingPages<=5?i+1:bookingPage<=3?i+1:bookingPage>=totalBookingPages-2?totalBookingPages-4+i:bookingPage-2+i;return <button key={n} onClick={()=>setBookingPage(n)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${bookingPage===n?'bg-blue-500 text-white':'bg-white/[0.06] text-slate-300 hover:bg-white/[0.08]'}`}>{n}</button>;})}
                      <button onClick={() => setBookingPage(p=>Math.min(totalBookingPages,p+1))} disabled={bookingPage===totalBookingPages} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-slate-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">Next</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
  );
}
