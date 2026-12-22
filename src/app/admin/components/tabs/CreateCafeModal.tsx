"use client";

import { useCreateCafe } from "../../hooks/useCreateCafe";
import { STATION_TYPES } from "../../stationTypes";
import { FormNotice } from "../FormHelpers";

/** The form that adds a café and links its owner. */
export function CreateCafeModal({ onClose }: { onClose: () => void }) {
  const { form, setField, saving, message, create } = useCreateCafe();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-2xl bg-[#0d0d12] border border-white/[0.09] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-bold text-white">Create New Café</h2>
            <p className="text-xs text-slate-500 mt-0.5">New café is created inactive — activate it from the list after setup</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors">✕</button>
        </div>

        {/* Modal body */}
        <form onSubmit={create} className="overflow-y-auto p-6 space-y-5">
          <FormNotice message={message} />

          {/* Core info */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Basic Info</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Café Name *', key: 'name' as const, placeholder: 'e.g. GameZone PS5 Lounge', required: true },
                { label: 'Address *', key: 'address' as const, placeholder: 'Full address', required: true },
                { label: 'Phone', key: 'phone' as const, placeholder: '+91 XXXXX XXXXX', required: false },
                { label: 'Café Email', key: 'email' as const, placeholder: 'cafe@example.com', required: false },
              ].map(f => (
                <div key={f.key} className={f.key === 'address' ? 'sm:col-span-2' : ''}>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                  <input
                    type="text"
                    value={form[f.key]}
                    onChange={e => setField(f.key, e.target.value)}
                    placeholder={f.placeholder}
                    required={f.required}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/30"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Owner link */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-1">Owner Gmail *</h3>
            <p className="text-[11px] text-slate-600 mb-2">This Gmail will be able to log in to the owner dashboard. A profile is created automatically if the owner hasn't signed up yet.</p>
            <input
              type="email"
              value={form.owner_email}
              onChange={e => setField('owner_email', e.target.value)}
              placeholder="owner@gmail.com"
              required
              className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/30"
            />
          </div>

          {/* Pricing */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Pricing</h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Starting Price (₹)', key: 'price_starts_from' as const },
                { label: 'Hourly Price (₹)', key: 'hourly_price' as const },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                  <input
                    type="number"
                    min="0"
                    value={form[f.key]}
                    onChange={e => setField(f.key, e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none focus:border-violet-500/60"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Stations */}
          <div>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Station Counts</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {STATION_TYPES.map(f => (
                <div key={f.key}>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                  <input
                    type="number"
                    min="0"
                    value={form[f.key]}
                    onChange={e => setField(f.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white text-center outline-none focus:border-violet-500/60"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer buttons */}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] text-slate-300 hover:bg-white/[0.09] transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors">
              {saving ? 'Creating…' : 'Create Café'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
