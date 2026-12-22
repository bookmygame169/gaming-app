import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, errorText } from "../adminApi";
import type { FormMessage } from "../types";

const EMPTY_FORM = {
  name: "", address: "", phone: "", email: "", owner_email: "",
  price_starts_from: "", hourly_price: "",
  ps5_count: "0", ps4_count: "0", xbox_count: "0", pc_count: "0",
  vr_count: "0", pool_count: "0", snooker_count: "0", arcade_count: "0",
  steering_wheel_count: "0", racing_sim_count: "0",
};

export type CreateCafeField = keyof typeof EMPTY_FORM;

export function useCreateCafe() {
  const { reloadCafes, reloadStats } = useAdminDashboard();
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  return {
    form,
    setField: (name: CreateCafeField, value: string) => setForm((current) => ({ ...current, [name]: value })),
    saving,
    message,
    create: async (event: React.FormEvent) => {
      event.preventDefault();
      setSaving(true);
      setMessage(null);
      try {
        const { cafe } = await adminApi("cafes", "POST", form);
        setMessage({ type: "success", text: `✓ "${cafe.name}" created! Slug: /${cafe.slug} — activate it from the café list.` });
        setForm(EMPTY_FORM);
        reloadCafes();
        reloadStats();
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to create café") });
      } finally {
        setSaving(false);
      }
    },
  };
}
