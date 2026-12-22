import { useState } from "react";
import { logAdminAction } from "@/lib/auditLog";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { errorText, orAlert, updateCafe } from "../adminApi";
import type { CafeRow, FormMessage } from "../types";

/** Opening hours are kept as text, e.g. "Mon-Sun: 10:00 AM - 11:00 PM". */
const HOURS = /(\d{1,2}:\d{2}\s*[AP]M)\s*-\s*(\d{1,2}:\d{2}\s*[AP]M)/i;

function formFor(cafe: CafeRow) {
  const [, openingTime = "", closingTime = ""] = cafe.opening_hours?.match(HOURS) ?? [];
  return {
    name: cafe.name || "",
    slug: cafe.slug || "",
    address: cafe.address || "",
    city: cafe.city || "",
    phone: cafe.phone || "",
    email: cafe.email || "",
    description: cafe.description || "",
    opening_time: openingTime.trim(),
    closing_time: closingTime.trim(),
    price_starts_from: cafe.price_starts_from?.toString() || "",
    hourly_price: cafe.hourly_price?.toString() || "",
  };
}

export type CafeInfoField = keyof ReturnType<typeof formFor>;

/** The form for one café's details, and the switches beside it. */
export function useCafeInfo(cafe: CafeRow) {
  const { setCafes, reloadStats } = useAdminDashboard();
  const [form, setForm] = useState(() => formFor(cafe));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<FormMessage>(null);

  const update = async (updates: Partial<CafeRow> & { featured_at?: string | null }) => {
    await updateCafe(cafe.id, updates);
    setCafes((rows) => rows.map((row) => (row.id === cafe.id ? { ...row, ...updates } : row)));
  };

  return {
    form,
    setField: (name: CafeInfoField, value: string) => setForm((current) => ({ ...current, [name]: value })),
    saving,
    message,

    save: async () => {
      setSaving(true);
      setMessage(null);
      try {
        await update({
          name: form.name,
          // An empty address on the web would take the café's page down.
          slug: form.slug || cafe.slug,
          address: form.address,
          city: form.city || null,
          phone: form.phone || null,
          email: form.email || null,
          description: form.description || null,
          opening_hours:
            form.opening_time && form.closing_time ? `Mon-Sun: ${form.opening_time} - ${form.closing_time}` : null,
          price_starts_from: form.price_starts_from ? Number(form.price_starts_from) : null,
          hourly_price: form.hourly_price ? Number(form.hourly_price) : null,
        });
        setMessage({ type: "success", text: "Café info updated successfully" });
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to save") });
      } finally {
        setSaving(false);
      }
    },

    toggleActive: () =>
      orAlert("Failed to update café status", async () => {
        const isActive = !cafe.is_active;
        await update({ is_active: isActive });
        reloadStats();
        await logAdminAction({
          action: isActive ? "activate" : "deactivate",
          entityType: "cafe",
          entityId: cafe.id,
          details: { cafeName: cafe.name, oldStatus: cafe.is_active, newStatus: isActive },
        });
      }),

    toggleFeatured: () =>
      orAlert("Failed to update featured status", async () => {
        const isFeatured = !cafe.is_featured;
        await update({ is_featured: isFeatured, featured_at: isFeatured ? new Date().toISOString() : null });
        await logAdminAction({
          action: isFeatured ? "feature" : "unfeature",
          entityType: "cafe",
          entityId: cafe.id,
          details: { cafeName: cafe.name },
        });
        alert(`Café ${isFeatured ? "featured" : "unfeatured"} successfully`);
      }),
  };
}
