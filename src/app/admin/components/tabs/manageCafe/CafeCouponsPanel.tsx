"use client";

import { useState } from "react";
import { fetchAdminCafeCoupons } from "../../../adminLookup";
import { errorText } from "../../../adminApi";
import { endOfIndiaDay, isMinutesCoupon, useCouponRows } from "../../../hooks/useCouponRows";
import type { CouponRow, FormMessage } from "../../../types";
import { CouponFields } from "../../CouponFields";
import { CouponTable } from "../../CouponTable";
import { Field, FormNotice, inputCls } from "../../FormHelpers";

/** The café's own coupons. */
export function CafeCouponsPanel({ cafeId }: { cafeId: string }) {
  const { coupons, loading, reload, form, setForm, saving, message, update, create, toggle, remove } =
    useCouponRows(`coupons-${cafeId}`, () => fetchAdminCafeCoupons<CouponRow>(cafeId));
  const [editing, setEditing] = useState<CouponRow | null>(null);

  return (
    <div className="space-y-4">
      {editing && <EditCoupon coupon={editing} onSave={update} onClose={() => setEditing(null)} />}

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-white">Create Coupon</h3>
        <FormNotice message={message} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <CouponFields form={form} setForm={setForm} />
        </div>
        <button onClick={() => create(cafeId)} disabled={saving || !form.code} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-white transition-colors disabled:opacity-50">
          {saving ? 'Saving…' : '+ Create Coupon'}
        </button>
      </div>

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Existing Coupons</h3>
          <button onClick={reload} className="text-xs text-slate-500 hover:text-white transition-colors">↻ Refresh</button>
        </div>
        <CouponTable
          coupons={coupons}
          loading={loading}
          emptyText="No coupons for this café yet."
          onEdit={setEditing}
          onToggle={toggle}
          onRemove={remove}
        />
      </div>
    </div>
  );
}

function EditCoupon({ coupon, onSave, onClose }: {
  coupon: CouponRow;
  onSave: (id: string, updates: Partial<CouponRow>) => Promise<void>;
  onClose: () => void;
}) {
  // A free-minutes coupon keeps its value in another column.
  const valueColumn = isMinutesCoupon(coupon) ? 'bonus_minutes' : 'discount_value';
  const [value, setValue] = useState(String(coupon[valueColumn]));
  const [maxUses, setMaxUses] = useState(coupon.max_uses?.toString() || '');
  const [validUntil, setValidUntil] = useState(coupon.valid_until?.slice(0, 10) || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  const save = async () => {
    setSaving(true);
    try {
      await onSave(coupon.id, {
        [valueColumn]: Number(value) || 0,
        max_uses: maxUses ? Number(maxUses) : null,
        valid_until: endOfIndiaDay(validUntil),
      });
      onClose();
    } catch (err) {
      setMessage({ type: 'error', text: errorText(err, 'Failed to save coupon') });
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#0d0d12] border border-white/[0.09] rounded-2xl shadow-2xl p-6 space-y-4">
        <h2 className="text-sm font-bold text-white">Edit Coupon {coupon.code}</h2>
        <FormNotice message={message} />
        <Field label={valueColumn === 'bonus_minutes' ? 'Free Minutes' : 'Discount Value'}>
          <input type="number" value={value} onChange={e => setValue(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Max Uses (blank = ∞)">
          <input type="number" value={maxUses} onChange={e => setMaxUses(e.target.value)} className={inputCls} placeholder="∞" />
        </Field>
        <Field label="Valid Until">
          <input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} className={inputCls} />
        </Field>
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2 rounded-xl text-sm font-semibold bg-white/[0.06] text-slate-300 hover:bg-white/[0.09] transition-colors">Cancel</button>
          <button onClick={save} disabled={saving} className="flex-1 py-2 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}
