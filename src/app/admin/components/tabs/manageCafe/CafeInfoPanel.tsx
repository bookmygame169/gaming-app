"use client";

import { formatCurrency } from "../../../format";
import type { CafeInfoField, useCafeInfo } from "../../../hooks/useCafeInfo";
import type { CafeRow } from "../../../types";
import { Field, FormNotice, inputCls } from "../../FormHelpers";

const FIELDS: { label: string; name: CafeInfoField; type?: string; hint?: string; half?: boolean }[] = [
  { label: 'Café Name', name: 'name' },
  { label: 'URL Slug', name: 'slug', hint: 'e.g. gamezon-bandra' },
  { label: 'Address', name: 'address' },
  { label: 'City', name: 'city' },
  { label: 'Phone', name: 'phone' },
  { label: 'Email', name: 'email' },
  { label: 'Starting Price (₹)', name: 'price_starts_from', type: 'number' },
  { label: 'Hourly Price (₹)', name: 'hourly_price', type: 'number' },
  { label: 'Opens At', name: 'opening_time', hint: '10:00 AM', half: true },
  { label: 'Closes At', name: 'closing_time', hint: '11:00 PM', half: true },
];

const switchCls = "w-full py-2 rounded-xl text-xs font-semibold transition-colors";

/** The café's own details: name, address, contact and price. */
export function CafeInfoPanel({ cafe, info, onDelete }: {
  cafe: CafeRow;
  info: ReturnType<typeof useCafeInfo>;
  onDelete: () => void;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white">Basic Info</h3>
        <FormNotice message={info.message} />
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          {FIELDS.map(({ label, name, type = 'text', hint, half }) => (
            <Field key={name} label={label} className={half ? '' : 'col-span-2'}>
              <input type={type} value={info.form[name]} onChange={e => info.setField(name, e.target.value)} placeholder={hint} className={inputCls} />
            </Field>
          ))}
          <Field label="Description" className="col-span-2">
            <textarea
              value={info.form.description}
              onChange={e => info.setField('description', e.target.value)}
              rows={3}
              className={`${inputCls} resize-none`}
              placeholder="About this café…"
            />
          </Field>
        </div>
        <button
          onClick={info.save}
          disabled={info.saving}
          className="w-full py-2.5 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors disabled:opacity-50"
        >
          {info.saving ? 'Saving…' : 'Save Info'}
        </button>
      </div>

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-white">Café Overview</h3>
        {[
          { label: 'Total Bookings', value: cafe.total_bookings || 0 },
          { label: 'Total Revenue', value: formatCurrency(cafe.total_revenue || 0) },
          { label: 'Owner', value: cafe.owner_name || '—' },
          { label: 'Owner Phone', value: cafe.owner_phone || '—' },
          { label: 'City', value: cafe.city || '—' },
          { label: 'Opening Hours', value: cafe.opening_hours || '—' },
        ].map(row => (
          <div key={row.label} className="flex justify-between items-center py-2 border-b border-white/[0.06]">
            <span className="text-xs text-slate-500">{row.label}</span>
            <span className="text-xs font-semibold text-white max-w-[55%] text-right truncate">{row.value}</span>
          </div>
        ))}
        <div className="pt-2 space-y-2">
          <button onClick={info.toggleActive} className={`${switchCls} ${cafe.is_active ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25' : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'}`}>
            {cafe.is_active ? 'Deactivate Café' : 'Activate Café'}
          </button>
          <button onClick={info.toggleFeatured} className={`${switchCls} ${cafe.is_featured ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25' : 'bg-white/[0.06] text-slate-400 hover:bg-white/[0.08]'}`}>
            {cafe.is_featured ? '⭐ Remove Featured' : '☆ Mark as Featured'}
          </button>
          <button onClick={onDelete} className={`${switchCls} bg-red-500/10 text-red-400 hover:bg-red-500/20`}>
            Delete Café
          </button>
        </div>
      </div>
    </div>
  );
}
