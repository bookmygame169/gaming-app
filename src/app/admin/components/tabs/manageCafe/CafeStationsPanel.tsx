"use client";

import type { CafeRow } from "@/app/admin/types";
import { useAdminDashboard } from "../../../context/AdminDashboardContext";

/** How many of each machine the café has, and what each costs. */
export function CafeStationsPanel({ managedCafeId, STATION_TYPES, mc }: {
  managedCafeId: string;
  STATION_TYPES: { id: string; label: string; key: string; }[];
  mc: CafeRow;
}) {
  const {
  addStationCount, addStationType, loadStationPricing, loadingStationPricing, 
  saveStationTypePricing, savingStation, savingStationPricing, setAddStationCount,
  setAddStationType, setStationPriceForm, stationPriceForm, stationPricingMsg,
  updateStationCount,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
          {/* Current station counts */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Station Inventory</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {STATION_TYPES.map(st => {
                const count = (mc[st.key as keyof typeof mc] as number | null) || 0;
                return (
                  <div key={st.id} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-3">
                    <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">{st.label}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-xl font-bold text-white">{count}</span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => updateStationCount(st.id, -1)}
                          disabled={savingStation || count === 0}
                          className="w-6 h-6 rounded-lg bg-white/[0.08] text-slate-300 hover:bg-slate-600 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center"
                        >−</button>
                        <button
                          onClick={() => updateStationCount(st.id, 1)}
                          disabled={savingStation}
                          className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center"
                        >+</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add stations in bulk */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Add Stations in Bulk</h3>
            <div className="flex flex-wrap gap-3">
              <select
                value={addStationType}
                onChange={e => setAddStationType(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
              >
                {STATION_TYPES.map(st => <option key={st.id} value={st.id}>{st.label}</option>)}
              </select>
              <input
                type="number"
                min={1}
                max={50}
                value={addStationCount}
                onChange={e => setAddStationCount(Math.max(1, Number(e.target.value)))}
                className="w-20 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
              />
              <button
                onClick={() => updateStationCount(addStationType, addStationCount)}
                disabled={savingStation}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
              >
                {savingStation ? 'Saving…' : `+ Add ${addStationCount}`}
              </button>
            </div>
          </div>

          {/* Station Prices */}
          <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Station Prices</h3>
              <button onClick={() => loadStationPricing(managedCafeId)} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
            </div>

            {stationPricingMsg && (
              <div className={`mb-4 px-3 py-2 rounded-xl text-xs border ${stationPricingMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                {stationPricingMsg.text}
              </div>
            )}

            {loadingStationPricing ? (
              <p className="text-xs text-slate-500 py-4 text-center">Loading pricing…</p>
            ) : (
              <div className="space-y-4">
                {STATION_TYPES.filter(st => ((mc[st.key as keyof typeof mc] as number | null) || 0) > 0).map(st => {
                  const count = (mc[st.key as keyof typeof mc] as number | null) || 0;
                  const f = stationPriceForm[st.label] || {};
                  const setF = (field: string, val: string) =>
                    setStationPriceForm(prev => ({ ...prev, [st.label]: { ...prev[st.label], [field]: val } }));
                  const inp = (label: string, field: string) => (
                    <div key={field}>
                      <label className="block text-[10px] text-slate-500 uppercase tracking-widest mb-1">{label}</label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">₹</span>
                        <input
                          type="number"
                          min={0}
                          value={f[field] ?? ''}
                          onChange={e => setF(field, e.target.value)}
                          placeholder="0"
                          className="w-full pl-6 pr-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-blue-500/50"
                        />
                      </div>
                    </div>
                  );

                  return (
                    <div key={st.id} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <p className="text-sm font-semibold text-white">{st.label}</p>
                          <p className="text-[10px] text-slate-500">{count} station{count !== 1 ? 's' : ''} · prices apply to all</p>
                        </div>
                        <button
                          onClick={() => saveStationTypePricing(managedCafeId, st.label, count)}
                          disabled={savingStationPricing}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
                        >
                          {savingStationPricing ? 'Saving…' : 'Save'}
                        </button>
                      </div>

                      {/* PS5 / Xbox — per-controller pricing */}
                      {(st.label === 'PS5' || st.label === 'Xbox') && (
                        <div className="space-y-3">
                          {[1, 2, 3, 4].map(n => (
                            <div key={n}>
                              <p className="text-[10px] text-slate-400 font-semibold mb-2">{n} Controller{n > 1 ? 's' : ''}</p>
                              <div className="grid grid-cols-2 gap-2">
                                {inp('30 min', `controller_${n}_half_hour`)}
                                {inp('60 min', `controller_${n}_full_hour`)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* PS4 — single / multi player */}
                      {st.label === 'PS4' && (
                        <div className="grid grid-cols-2 gap-2">
                          {inp('Single 30 min', 'single_player_half_hour_rate')}
                          {inp('Single 60 min', 'single_player_rate')}
                          {inp('Multi 30 min', 'multi_player_half_hour_rate')}
                          {inp('Multi 60 min', 'multi_player_rate')}
                        </div>
                      )}

                      {/* All other stations — simple half/full hour */}
                      {st.label !== 'PS5' && st.label !== 'Xbox' && st.label !== 'PS4' && (
                        <div className="grid grid-cols-2 gap-2">
                          {inp('30 min', 'half_hour_rate')}
                          {inp('60 min', 'hourly_rate')}
                        </div>
                      )}
                    </div>
                  );
                })}

                {STATION_TYPES.filter(st => ((mc[st.key as keyof typeof mc] as number | null) || 0) > 0).length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-4">No stations added yet. Add stations above first.</p>
                )}
              </div>
            )}
          </div>
        </div>
  );
}
