import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { logAdminAction } from "@/lib/auditLog";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, orAlert } from "../adminApi";
import type { AnnouncementRow } from "../types";
import { useAdminData } from "./useAdminData";

const EMPTY_FORM = {
  title: "",
  message: "",
  type: "info" as AnnouncementRow["type"],
  target_audience: "all" as AnnouncementRow["target_audience"],
  expires_at: "",
};

async function loadAnnouncements(): Promise<AnnouncementRow[]> {
  const { data, error } = await supabase
    .from("platform_announcements")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export function useAnnouncementsTab() {
  const { setError } = useAdminDashboard();
  const { data: announcements, loading, setData, reload } = useAdminData<AnnouncementRow[]>({
    key: "announcements",
    load: loadAnnouncements,
    empty: [],
    onError: () => setError("Failed to load announcements data"),
  });
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);

  return {
    announcements,
    loading,
    form,
    setForm,
    showForm,
    setShowForm,

    create: async () => {
      if (!form.title || !form.message) {
        alert("Please fill in title and message");
        return;
      }
      await orAlert("Failed to create announcement", async () => {
        await adminApi("announcements", "POST", {
          announcement: { ...form, expires_at: form.expires_at || null },
        });
        await logAdminAction({
          action: "create",
          entityType: "announcement",
          details: { title: form.title, type: form.type },
        });
        setForm(EMPTY_FORM);
        setShowForm(false);
        reload();
        alert("Announcement created successfully");
      });
    },

    toggle: ({ id, is_active }: AnnouncementRow) =>
      orAlert("Failed to update announcement", async () => {
        await adminApi("announcements", "PUT", { id, updates: { is_active: !is_active } });
        setData((rows) => rows.map((row) => (row.id === id ? { ...row, is_active: !is_active } : row)));
      }),

    remove: async ({ id, title }: AnnouncementRow) => {
      if (!confirm(`Are you sure you want to delete announcement "${title}"?`)) return;
      await orAlert("Failed to delete announcement", async () => {
        await adminApi("announcements", "DELETE", { id });
        setData((rows) => rows.filter((row) => row.id !== id));
        await logAdminAction({ action: "delete", entityType: "announcement", entityId: id, details: { title } });
        alert("Announcement deleted successfully");
      });
    },
  };
}
