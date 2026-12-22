import { useState } from "react";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, errorText, orAlert } from "../adminApi";
import type { FormMessage } from "../types";
import { useAdminData } from "./useAdminData";

type OwnerEmail = { id: string; email: string; cafe_id: string; active: boolean; cafes?: { name?: string } | null };

export function useOwnerAccessTab() {
  const { setError } = useAdminDashboard();
  const { data: emails, loading, setData, reload } = useAdminData<OwnerEmail[]>({
    key: "owner-emails",
    load: async () => (await adminApi("owner-emails", "GET")).emails || [],
    empty: [],
    onError: () => setError("Failed to load owner emails"),
  });
  const [email, setEmail] = useState("");
  const [cafeId, setCafeId] = useState("");
  const [message, setMessage] = useState<FormMessage>(null);

  return {
    emails,
    loading,
    email,
    setEmail,
    cafeId,
    setCafeId,
    message,

    add: async (event: React.FormEvent) => {
      event.preventDefault();
      if (!email || !cafeId) return;
      setMessage(null);
      try {
        await adminApi("owner-emails", "POST", { email, cafe_id: cafeId });
        setEmail("");
        setCafeId("");
        setMessage({ type: "success", text: "Email added successfully" });
        reload();
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to add email") });
      }
    },

    remove: async (id: string) => {
      if (!confirm("Remove this email from the allowed list?")) return;
      await orAlert("Failed to remove email", async () => {
        await adminApi(`owner-emails?id=${id}`, "DELETE");
        setData((rows) => rows.filter((row) => row.id !== id));
      });
    },
  };
}
