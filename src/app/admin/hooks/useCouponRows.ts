import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, errorText, orAlert } from "../adminApi";
import type { CouponRow, FormMessage } from "../types";
import { useAdminData } from "./useAdminData";

const EMPTY_FORM = {
  code: "", discount_type: "percentage", discount_value: "", bonus_minutes: "0", max_uses: "", valid_until: "",
};

export type CouponForm = typeof EMPTY_FORM;

/** Free minutes and no money off. The database knows only "percentage" and "flat", so this is a flat coupon worth ₹0. */
export const isMinutesCoupon = (coupon: Pick<CouponRow, "discount_type" | "discount_value" | "bonus_minutes">) =>
  coupon.discount_type !== "percentage" && Number(coupon.discount_value) === 0 && coupon.bonus_minutes > 0;

/** The last moment of that day in India, so a coupon still works on its final day. */
export const endOfIndiaDay = (date: string) => (date ? `${date}T23:59:59+05:30` : null);

export function couponFromForm(form: CouponForm) {
  const value = Number(form.discount_value) || 0;
  const minutesOnly = form.discount_type === "bonus_minutes";
  return {
    code: form.code.trim().toUpperCase(),
    discount_type: minutesOnly ? "flat" : form.discount_type,
    discount_value: minutesOnly ? 0 : value,
    bonus_minutes: minutesOnly ? value : Number(form.bonus_minutes) || 0,
    max_uses: form.max_uses ? Number(form.max_uses) : null,
    valid_from: new Date().toISOString(),
    valid_until: endOfIndiaDay(form.valid_until),
    is_active: true,
  };
}

/** A list of coupons with the form that adds to it: every café's, or one café's. */
export function useCouponRows(key: string, load: () => Promise<CouponRow[]>) {
  const { setError } = useAdminDashboard();
  const { data: coupons, loading, setData, reload } = useAdminData<CouponRow[]>({
    key,
    load,
    empty: [],
    onError: () => setError("Failed to load coupons data"),
  });
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  const update = async (id: string, updates: Partial<CouponRow>) => {
    await adminApi("coupons", "PUT", { id, updates });
    setData((rows) => rows.map((row) => (row.id === id ? { ...row, ...updates } : row)));
  };

  return {
    coupons,
    loading,
    reload,
    form,
    setForm,
    saving,
    message,
    update,

    /** Says whether it worked, so the caller can close its form. */
    create: async (cafeId: string): Promise<boolean> => {
      setSaving(true);
      setMessage(null);
      try {
        await adminApi("coupons", "POST", { cafeId, coupon: couponFromForm(form) });
        setMessage({ type: "success", text: "Coupon created" });
        setForm(EMPTY_FORM);
        reload();
        return true;
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to create coupon") });
        return false;
      } finally {
        setSaving(false);
      }
    },

    toggle: (coupon: CouponRow) =>
      orAlert("Failed to update coupon", () => update(coupon.id, { is_active: !coupon.is_active })),

    remove: async (coupon: CouponRow) => {
      if (!confirm(`Delete coupon "${coupon.code}"?`)) return;
      await orAlert("Failed to delete coupon", async () => {
        await adminApi("coupons", "DELETE", { id: coupon.id });
        setData((rows) => rows.filter((row) => row.id !== coupon.id));
      });
    },
  };
}
