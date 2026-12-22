"use client";

import type { CafeRow } from "@/app/admin/types";
import { useAdminDashboard } from "../../../context/AdminDashboardContext";

/** The café's own details: name, address, contact and price. */
export function CafeInfoPanel({ mc }: {
  mc: CafeRow;
}) {
  const {
  cafeInfoMsg, deleteCafe, editCafeForm, formatCurrency, saveCafeInfoAdmin, savingCafeInfo,
  setEditCafeForm, setManagedCafeId, toggleCafeStatus, toggleFeaturedCafe,
} = useAdminDashboard();
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Basic Info</h3>
            {cafeInfoMsg && (
              <div className={`px-3 py-2 rounded-xl text-xs border ${cafeInfoMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>{cafeInfoMsg.text}</div>
            )}
            {[
              { label: 'Café Name', key: 'name' },
              { label: 'URL Slug', key: 'slug', hint: 'e.g. gamezon-bandra' },
              { label: 'Address', key: 'address' },
              { label: 'City', key: 'city' },
              { label: 'Phone', key: 'phone' },
              { label: 'Email', key: 'email' },
              { label: 'Starting Price (₹)', key: 'price_starts_from' },
              { label: 'Hourly Price (₹)', key: 'hourly_price' },
            ].map(f => (
              <div key={f.key}>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                <input
                  type={f.key.includes('price') ? 'number' : 'text'}
                  value={editCafeForm[f.key] || ''}
                  onChange={e => setEditCafeForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  placeholder={f.hint || ''}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
              </div>
            ))}
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Description</label>
              <textarea
                value={editCafeForm.description || ''}
                onChange={e => setEditCafeForm(prev => ({ ...prev, description: e.target.value }))}
                rows={3}
                className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50 resize-none"
                placeholder="About this café…"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Opens At</label>
                <input
                  type="text"
                  value={editCafeForm.opening_time || ''}
                  onChange={e => setEditCafeForm(prev => ({ ...prev, opening_time: e.target.value }))}
                  placeholder="10:00 AM"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">Closes At</label>
                <input
                  type="text"
                  value={editCafeForm.closing_time || ''}
                  onChange={e => setEditCafeForm(prev => ({ ...prev, closing_time: e.target.value }))}
                  placeholder="11:00 PM"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
              </div>
            </div>
            <button
              onClick={saveCafeInfoAdmin}
              disabled={savingCafeInfo}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
            >
              {savingCafeInfo ? 'Saving…' : 'Save Info'}
            </button>
          </div>

          {/* Quick stats card */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Café Overview</h3>
            {[
              { label: 'Total Bookings', value: mc.total_bookings || 0 },
              { label: 'Total Revenue', value: formatCurrency(mc.total_revenue || 0) },
              { label: 'Owner', value: mc.owner_name || '—' },
              { label: 'Owner Email', value: mc.owner_email || '—' },
              { label: 'Owner Phone', value: mc.owner_phone || '—' },
              { label: 'City', value: mc.city || '—' },
              { label: 'Opening Hours', value: mc.opening_hours || '—' },
            ].map(r => (
              <div key={r.label} className="flex justify-between items-center py-2 border-b border-white/[0.06]">
                <span className="text-xs text-slate-500">{r.label}</span>
                <span className="text-xs font-semibold text-white max-w-[55%] text-right truncate">{r.value}</span>
              </div>
            ))}
            <div className="pt-2 space-y-2">
              <button onClick={() => toggleCafeStatus(mc.id, mc.is_active, mc.name!)} className={`w-full py-2 rounded-xl text-xs font-semibold transition-colors ${mc.is_active ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}>
                {mc.is_active ? 'Deactivate Café' : 'Activate Café'}
              </button>
              <button onClick={() => toggleFeaturedCafe(mc.id, mc.is_featured || false, mc.name!)} className={`w-full py-2 rounded-xl text-xs font-semibold transition-colors ${mc.is_featured ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-white/[0.06] text-slate-400 hover:bg-white/[0.08]'}`}>
                {mc.is_featured ? '⭐ Remove Featured' : '☆ Mark as Featured'}
              </button>
              <button onClick={() => { setManagedCafeId(null); deleteCafe(mc.id, mc.name!); }} className="w-full py-2 rounded-xl text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">
                Delete Café
              </button>
            </div>
          </div>
        </div>
  );
}
