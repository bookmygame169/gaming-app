"use client";

import { useState } from "react";
import { useCafeStations } from "../../../hooks/useCafeStations";
import { priceGroups, STATION_TYPES } from "../../../stationTypes";
import type { CafeRow } from "../../../types";
import { FormNotice } from "../../FormHelpers";

const cardCls = "rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5";
const stepCls = "w-6 h-6 rounded-lg text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center";

/** How many of each machine the café has, and what each costs. */
export function CafeStationsPanel({ cafe }: { cafe: CafeRow }) {
  const { prices, loadingPrices, reloadPrices, setPrice, savingCount, savingPrices, message, changeCount, savePrices } =
    useCafeStations(cafe);
  const [newKey, setNewKey] = useState(STATION_TYPES[0].key);
  const [newCount, setNewCount] = useState(1);
  const owned = STATION_TYPES.filter(type => (cafe[type.key] || 0) > 0);

  return (
    <div className="space-y-4">
      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-white mb-4">Station Inventory</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {STATION_TYPES.map(({ key, label }) => (
            <div key={key} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-3">
              <p className="text-[10px] text-slate-500 uppercase tracking-widest mb-1">{label}</p>
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-white">{cafe[key] || 0}</span>
                <div className="flex gap-1">
                  <button onClick={() => changeCount(key, -1)} disabled={savingCount || !cafe[key]} className={`${stepCls} bg-white/[0.08] text-slate-300 hover:bg-slate-600`}>−</button>
                  <button onClick={() => changeCount(key, 1)} disabled={savingCount} className={`${stepCls} bg-blue-500/20 text-blue-400 hover:bg-blue-500/30`}>+</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={cardCls}>
        <h3 className="text-sm font-semibold text-white mb-3">Add Stations in Bulk</h3>
        <div className="flex flex-wrap gap-3">
          <select
            value={newKey}
            onChange={e => setNewKey(e.target.value as typeof newKey)}
            className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
          >
            {STATION_TYPES.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select>
          <input
            type="number"
            min={1}
            max={50}
            value={newCount}
            onChange={e => setNewCount(Math.max(1, Number(e.target.value)))}
            className="w-20 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
          />
          <button
            onClick={() => changeCount(newKey, newCount)}
            disabled={savingCount}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
          >
            {savingCount ? 'Saving…' : `+ Add ${newCount}`}
          </button>
        </div>
      </div>

      <div className={`${cardCls} space-y-4`}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Station Prices</h3>
          <button onClick={reloadPrices} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
        </div>
        <FormNotice message={message} />

        {loadingPrices || owned.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            {loadingPrices ? 'Loading pricing…' : 'No stations added yet. Add stations above first.'}
          </p>
        ) : owned.map(({ key, label }) => {
          const count = cafe[key] || 0;
          return (
            <div key={key} className="rounded-xl bg-white/[0.04] border border-white/[0.06] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-white">{label}</p>
                  <p className="text-[10px] text-slate-500">{count} station{count !== 1 ? 's' : ''} · prices apply to all</p>
                </div>
                <button
                  onClick={() => savePrices(label, count)}
                  disabled={savingPrices}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
                >
                  {savingPrices ? 'Saving…' : 'Save'}
                </button>
              </div>

              {priceGroups(label).map(({ title, fields }) => (
                <div key={title ?? label}>
                  {title && <p className="text-[10px] text-slate-400 font-semibold mb-2">{title}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    {fields.map(field => (
                      <PriceInput
                        key={field.column}
                        label={field.label}
                        value={prices[label]?.[field.column] ?? ''}
                        onChange={value => setPrice(label, field.column, value)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PriceInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="block text-[10px] text-slate-500 uppercase tracking-widest mb-1">{label}</span>
      <span className="relative block">
        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">₹</span>
        <input
          type="number"
          min={0}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="0"
          className="w-full pl-6 pr-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-blue-500/50"
        />
      </span>
    </label>
  );
}
