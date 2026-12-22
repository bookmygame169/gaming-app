import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, errorText, orAlert } from "../adminApi";
import { fetchAdminCafeMembershipPlans } from "../adminLookup";
import type { FormMessage } from "../types";
import { useAdminData } from "./useAdminData";

const EMPTY_FORM = {
  name: "", price: "", hours: "", validity_days: "30",
  plan_type: "hourly_package", console_type: "ps5", player_count: "single",
};

type Plan = {
  id: string;
  name: string;
  price: number;
  hours: number | null;
  validity_days: number;
  plan_type: string;
  console_type: string;
  player_count: string;
  is_active: boolean;
};

export function useCafeMemberships(cafeId: string) {
  const { setError } = useAdminDashboard();
  const { data: plans, loading, setData, reload } = useAdminData<Plan[]>({
    key: `plans-${cafeId}`,
    load: () => fetchAdminCafeMembershipPlans<Plan>(cafeId),
    empty: [],
    onError: () => setError("Failed to load membership plans"),
  });
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  return {
    plans,
    loading,
    reload,
    form,
    setForm,
    saving,
    message,

    create: async () => {
      setSaving(true);
      setMessage(null);
      try {
        await adminApi("membership-plans", "POST", {
          cafeId,
          plan: {
            ...form,
            cafe_id: cafeId,
            name: form.name.trim(),
            price: Number(form.price),
            hours: form.plan_type !== "day_pass" && form.hours ? Number(form.hours) : null,
            validity_days: Number(form.validity_days) || 30,
            is_active: true,
          },
        });
        setMessage({ type: "success", text: "Plan added" });
        setForm(EMPTY_FORM);
        reload();
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to add plan") });
      } finally {
        setSaving(false);
      }
    },

    toggle: ({ id, is_active }: Plan) =>
      orAlert("Failed to update plan", async () => {
        await adminApi("membership-plans", "PUT", { id, updates: { is_active: !is_active } });
        setData((rows) => rows.map((row) => (row.id === id ? { ...row, is_active: !is_active } : row)));
      }),

    remove: async ({ id }: Plan) => {
      if (!confirm("Delete this membership plan?")) return;
      await orAlert("Failed to delete plan", async () => {
        await adminApi("membership-plans", "DELETE", { id });
        setData((rows) => rows.filter((row) => row.id !== id));
      });
    },
  };
}
