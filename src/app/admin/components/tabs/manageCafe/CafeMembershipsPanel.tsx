"use client";

import { formatCurrency } from "../../../format";
import { useCafeMemberships } from "../../../hooks/useCafeMemberships";
import { tdCls, thCls } from "../../AdminTableHelpers";
import { Field, FormNotice, inputCls, Pill } from "../../FormHelpers";

const CONSOLES = ['ps5', 'ps4', 'xbox', 'pc', 'vr', 'pool', 'snooker', 'arcade'];

/** The membership plans the café sells. */
export function CafeMembershipsPanel({ cafeId }: { cafeId: string }) {
  const { plans, loading, reload, form, setForm, saving, message, create, toggle, remove } = useCafeMemberships(cafeId);
  const set = (changes: Partial<typeof form>) => setForm(current => ({ ...current, ...changes }));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white">Add Membership Plan</h3>
        <FormNotice message={message} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <Field label="Plan Name">
            <input type="text" placeholder="e.g. PS5 Day Pass" value={form.name} onChange={e => set({ name: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Type">
            <select value={form.plan_type} onChange={e => set({ plan_type: e.target.value })} className={inputCls}>
              <option value="hourly_package">Hourly Package</option>
              <option value="day_pass">Day Pass</option>
            </select>
          </Field>
          <Field label="Console">
            <select value={form.console_type} onChange={e => set({ console_type: e.target.value })} className={inputCls}>
              {CONSOLES.map(console => <option key={console} value={console}>{console.toUpperCase()}</option>)}
            </select>
          </Field>
          <Field label="Price (₹)">
            <input type="number" placeholder="500" value={form.price} onChange={e => set({ price: e.target.value })} className={inputCls} />
          </Field>
          {form.plan_type !== 'day_pass' && (
            <Field label="Hours">
              <input type="number" placeholder="10" value={form.hours} onChange={e => set({ hours: e.target.value })} className={inputCls} />
            </Field>
          )}
          <Field label="Validity (days)">
            <input type="number" placeholder="30" value={form.validity_days} onChange={e => set({ validity_days: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Players">
            <select value={form.player_count} onChange={e => set({ player_count: e.target.value })} className={inputCls}>
              <option value="single">Single</option>
              <option value="double">Double</option>
            </select>
          </Field>
        </div>
        <button onClick={create} disabled={saving || !form.name || !form.price} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-violet-500 hover:bg-violet-400 text-white transition-colors disabled:opacity-50">
          {saving ? 'Saving…' : '+ Add Plan'}
        </button>
      </div>

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Existing Plans</h3>
          <button onClick={reload} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
        </div>
        {loading || plans.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">{loading ? 'Loading…' : 'No membership plans yet.'}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white/[0.03] border-b border-white/[0.08]">
                <tr>
                  {['Name', 'Type', 'Console', 'Price', 'Hours', 'Validity'].map(heading => <th key={heading} className={thCls}>{heading}</th>)}
                  <th className={`${thCls} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {plans.map(plan => (
                  <tr key={plan.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className={`${tdCls} font-semibold`}>{plan.name}</td>
                    <td className={tdCls}>{plan.plan_type === 'day_pass' ? <Pill color="amber">Day Pass</Pill> : <Pill color="violet">Hourly</Pill>}</td>
                    <td className={`${tdCls} uppercase`}>{plan.console_type}</td>
                    <td className={`${tdCls} font-semibold`}>{formatCurrency(plan.price)}</td>
                    <td className={tdCls}>{plan.hours ? `${plan.hours}h` : '—'}</td>
                    <td className={tdCls}>{plan.validity_days}d</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button onClick={() => toggle(plan)} className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${plan.is_active ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}>
                          {plan.is_active ? 'Disable' : 'Enable'}
                        </button>
                        <button onClick={() => remove(plan)} className="px-3 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
