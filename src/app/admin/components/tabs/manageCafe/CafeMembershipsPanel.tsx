"use client";

import { useAdminDashboard } from "../../../context/AdminDashboardContext";

/** The membership plans the café sells. */
export function CafeMembershipsPanel({ managedCafeId }: { managedCafeId: string }) {
  const {
  cafeMembershipPlans, deleteMembershipPlan, formatCurrency, loadCafeMemberships,
  loadingMemberships, membershipForm, membershipMsg, saveMembershipPlan,
  savingMembership, setMembershipForm, toggleMembershipActive,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
          {/* Add plan form */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Add Membership Plan</h3>
            {membershipMsg && (
              <div className={`px-3 py-2 rounded-xl text-xs border ${membershipMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>{membershipMsg.text}</div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Plan Name</label>
                <input type="text" placeholder="e.g. PS5 Day Pass" value={membershipForm.name} onChange={e => setMembershipForm(p => ({...p, name: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Type</label>
                <select value={membershipForm.plan_type} onChange={e => setMembershipForm(p => ({...p, plan_type: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  <option value="hourly_package">Hourly Package</option>
                  <option value="day_pass">Day Pass</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Console</label>
                <select value={membershipForm.console_type} onChange={e => setMembershipForm(p => ({...p, console_type: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  {['ps5','ps4','xbox','pc','vr','pool','snooker','arcade'].map(c => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Price (₹)</label>
                <input type="number" placeholder="500" value={membershipForm.price} onChange={e => setMembershipForm(p => ({...p, price: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none" />
              </div>
              {membershipForm.plan_type !== 'day_pass' && (
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Hours</label>
                  <input type="number" placeholder="10" value={membershipForm.hours} onChange={e => setMembershipForm(p => ({...p, hours: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none" />
                </div>
              )}
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Validity (days)</label>
                <input type="number" placeholder="30" value={membershipForm.validity_days} onChange={e => setMembershipForm(p => ({...p, validity_days: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Players</label>
                <select value={membershipForm.player_count} onChange={e => setMembershipForm(p => ({...p, player_count: e.target.value}))} className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  <option value="single">Single</option>
                  <option value="double">Double</option>
                </select>
              </div>
            </div>
            <button onClick={() => saveMembershipPlan(managedCafeId)} disabled={savingMembership || !membershipForm.name || !membershipForm.price} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-violet-500 hover:bg-violet-400 text-white transition-colors disabled:opacity-50">
              {savingMembership ? 'Saving…' : '+ Add Plan'}
            </button>
          </div>

          {/* Plans list */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Existing Plans</h3>
              <button onClick={() => loadCafeMemberships(managedCafeId)} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
            </div>
            {loadingMemberships ? (
              <div className="py-10 text-center text-sm text-slate-500">Loading…</div>
            ) : cafeMembershipPlans.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">No membership plans yet.</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-white/[0.03] border-b border-white/[0.08]">
                  <tr>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Name</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Type</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Console</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Price</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Hours</th>
                    <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Validity</th>
                    <th className="px-4 py-3 text-right text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {cafeMembershipPlans.map(plan => (
                    <tr key={plan.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="px-4 py-3 text-sm font-semibold text-white">{plan.name}</td>
                      <td className="px-4 py-3 text-sm">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${plan.plan_type === 'day_pass' ? 'bg-amber-500/15 text-amber-400' : 'bg-violet-500/15 text-violet-400'}`}>
                          {plan.plan_type === 'day_pass' ? 'Day Pass' : 'Hourly'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-400 uppercase">{plan.console_type}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-emerald-400">{formatCurrency(plan.price)}</td>
                      <td className="px-4 py-3 text-sm text-slate-400">{plan.hours ? `${plan.hours}h` : '—'}</td>
                      <td className="px-4 py-3 text-sm text-slate-400">{plan.validity_days}d</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => toggleMembershipActive(plan.id, plan.is_active)} className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${plan.is_active ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}>
                            {plan.is_active ? 'Disable' : 'Enable'}
                          </button>
                          <button onClick={() => deleteMembershipPlan(plan.id, managedCafeId)} className="px-3 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                        </div>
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
