"use client";

import { fetchAdminCafeBookings } from "../../../adminLookup";
import { formatCurrency, formatDate, sourceOf } from "../../../format";
import { useBookingRows } from "../../../hooks/useBookingRows";
import type { BookingRow, CafeRow } from "../../../types";
import { tdCls, thCls } from "../../AdminTableHelpers";

const SOURCE_LABELS: Record<string, string> = { online: 'Online', membership: 'Membership' };

/** The café's latest bookings. */
export function CafeBookingsPanel({ cafe }: { cafe: CafeRow }) {
  const { bookings, loading, reload, updateStatus, remove } =
    useBookingRows(`cafe-bookings-${cafe.id}`, () => fetchAdminCafeBookings<BookingRow>(cafe.id));

  return (
    <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
      <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
        <h3 className="text-sm font-semibold text-white">Bookings</h3>
        <button onClick={reload} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
      </div>
      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading…</div>
      ) : bookings.length === 0 ? (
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
              {bookings.map(b => (
                <tr key={b.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className={tdCls}>{formatDate(b.booking_date)}</td>
                  <td className={`${tdCls} text-cyan-400`}>{b.start_time}</td>
                  <td className={tdCls}>{b.user_name || b.customer_name || 'Walk-in'}</td>
                  <td className={tdCls}>{b.duration} min</td>
                  <td className={tdCls}>{SOURCE_LABELS[sourceOf(b)] ?? 'Walk-in'}</td>
                  <td className={`${tdCls} font-semibold text-emerald-400`}>{formatCurrency(b.total_amount)}</td>
                  <td className={tdCls}>
                    <select value={b.status} onChange={e => updateStatus(b.id, e.target.value)} className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
                      {['pending','confirmed','in-progress','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className={`${tdCls} text-right`}>
                    <button onClick={() => remove(b.id, cafe.name || '')} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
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
