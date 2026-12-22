"use client";

import { useState } from "react";
import { useAdminDashboard } from "../../context/AdminDashboardContext";
import { fetchAdminCoupons } from "../../adminLookup";
import { useCouponRows } from "../../hooks/useCouponRows";
import type { CouponRow } from "../../types";
import { CouponFields } from "../CouponFields";
import { CouponTable } from "../CouponTable";
import { Field, FormNotice, inputCls } from "../FormHelpers";

/** Every café's coupons. */
export function CouponsTab() {
  const { cafes, cafeName } = useAdminDashboard();
  const { coupons, loading, form, setForm, saving, message, create, toggle, remove } =
    useCouponRows("coupons", () => fetchAdminCoupons<CouponRow>());
  const [showForm, setShowForm] = useState(false);
  const [cafeId, setCafeId] = useState("");

  const save = async () => {
    if (!(await create(cafeId))) return;
    setCafeId("");
    setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-xs text-slate-500">{coupons.length} coupon{coupons.length !== 1 ? 's' : ''} across all cafés</div>
        <button onClick={() => setShowForm(open => !open)} className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-500 hover:bg-blue-400 text-white transition-colors">
          {showForm ? '✕ Cancel' : '+ New Coupon'}
        </button>
      </div>

      {showForm && (
        <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] p-5 space-y-4">
          <h4 className="text-sm font-semibold text-white">Create New Coupon</h4>
          <FormNotice message={message} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Field label="Café">
              <select value={cafeId} onChange={e => setCafeId(e.target.value)} className={inputCls}>
                <option value="">— Select Café —</option>
                {cafes.map(cafe => <option key={cafe.id} value={cafe.id}>{cafe.name}</option>)}
              </select>
            </Field>
            <CouponFields form={form} setForm={setForm} />
          </div>
          <button onClick={save} disabled={saving || !form.code || !cafeId} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-white transition-colors disabled:opacity-50">
            {saving ? 'Saving…' : '+ Create Coupon'}
          </button>
        </div>
      )}

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <CouponTable
          coupons={coupons}
          loading={loading}
          emptyText="No coupons found across any café"
          cafeName={cafeName}
          onToggle={toggle}
          onRemove={remove}
        />
      </div>
    </div>
  );
}
