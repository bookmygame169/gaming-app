"use client";

import { tdCls, thCls } from "../../AdminTableHelpers";
import type { CafeRow } from "@/app/admin/types";
import { useAdminDashboard } from "../../../context/AdminDashboardContext";

/** The café's latest bookings. */
export function CafeBookingsPanel({ managedCafeId, mc }: {
  managedCafeId: string;
  mc: CafeRow;
}) {
  const {
  cafeBookings, deleteBookingAdmin, formatCurrency, formatDate, loadCafeBookings,
  loadingCafeBookings, updateBookingStatus,
} = useAdminDashboard();
  return (
    <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Bookings</h3>
            <button onClick={() => loadCafeBookings(managedCafeId)} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
          </div>
          {loadingCafeBookings ? (
            <div className="py-10 text-center text-sm text-slate-500">Loading…</div>
          ) : cafeBookings.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">No bookings yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.03] border-b border-white/[0.08]">
                  <tr>
                    <th className={thCls}>Date</th>
                    <th className={thCls}>Time</th>
                    <th className={thCls}>Customer</th>
                    <th className={thCls}>Duration</th>
                    <th className={thCls}>Source</th>
                    <th className={thCls}>Amount</th>
                    <th className={thCls}>Status</th>
                    <th className={`${thCls} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {cafeBookings.map(b => (
                    <tr key={b.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className={tdCls}>{formatDate(b.booking_date)}</td>
                      <td className={`${tdCls} text-cyan-400`}>{b.start_time}</td>
                      <td className={tdCls}>{b.user_name || b.customer_name || 'Walk-in'}</td>
                      <td className={tdCls}>{b.duration} min</td>
                      <td className={tdCls}>{b.source === 'walk_in' ? 'Walk-in' : 'Online'}</td>
                      <td className={`${tdCls} font-semibold text-emerald-400`}>{formatCurrency(b.total_amount)}</td>
                      <td className={tdCls}>
                        <select value={b.status} onChange={e => updateBookingStatus(b.id, e.target.value)} className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
                          {['pending','confirmed','in-progress','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className={`${tdCls} text-right`}>
                        <button onClick={() => deleteBookingAdmin(b.id, mc.name || '')} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
  );
}
