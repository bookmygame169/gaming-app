"use client";

import { tdCls, thCls } from "../AdminTableHelpers";
import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** One user opened from the list, with their bookings. */
export function ManageUserPanel() {
  const {
  deleteBookingAdmin, deleteUser, formatCurrency, formatDate, loadingUserBookings,
  managedUserId, setManagedUserId, setUserBookings, updateBookingStatus, updateUserRole,
  userBookings, users,
} = useAdminDashboard();
  const mu = users.find(u => u.id === managedUserId);
  if (!mu) return null;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <button onClick={() => { setManagedUserId(null); setUserBookings([]); }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 bg-white/[0.06] hover:bg-white/[0.08] transition-colors">← Back to Users</button>
        <div>
          <h2 className="text-base font-bold text-white">{mu.name}</h2>
          <p className="text-xs text-slate-500">{mu.phone || 'No phone'} · {mu.role}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <select value={mu.role} onChange={e => updateUserRole(mu.id, e.target.value, mu.name)} className="px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
            <option value="user">User</option>
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
          </select>
          <button onClick={() => deleteUser(mu.id, mu.name)} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors">Delete User</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Bookings', value: mu.total_bookings || 0, color: 'text-blue-400' },
          { label: 'Total Spent', value: formatCurrency(mu.total_spent || 0), color: 'text-emerald-400' },
          { label: 'Role', value: mu.role, color: 'text-violet-400' },
          { label: 'Joined', value: formatDate(mu.created_at), color: 'text-amber-400' },
        ].map(s => (
          <div key={s.label} className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-4">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{s.label}</p>
            <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h3 className="text-sm font-semibold text-white">Booking History</h3>
        </div>
        {loadingUserBookings ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading…</div>
        ) : userBookings.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">No bookings for this user.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-white/[0.03] border-b border-white/[0.08]">
              <tr>
                <th className={thCls}>Café</th>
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
              {userBookings.map(b => (
                <tr key={b.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className={`${tdCls} font-semibold text-white`}>{b.cafe_name}</td>
                  <td className={tdCls}>{formatDate(b.booking_date)}</td>
                  <td className={tdCls}>{b.start_time}</td>
                  <td className={tdCls}>{b.duration} min</td>
                  <td className={`${tdCls} font-semibold text-emerald-400`}>{formatCurrency(b.total_amount)}</td>
                  <td className={tdCls}>{b.source}</td>
                  <td className={tdCls}>
                    <select value={b.status} onChange={e => updateBookingStatus(b.id, e.target.value)} className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none">
                      {['pending','confirmed','in-progress','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className={`${tdCls} text-right`}>
                    <button onClick={() => deleteBookingAdmin(b.id, b.cafe_name || '')} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
