import { useState } from "react";
import { logAdminAction } from "@/lib/auditLog";
import { adminApi, errorText } from "../adminApi";
import type { FormMessage } from "../types";

const EMPTY_FORM = { currentPassword: "", newUsername: "", newPassword: "", confirmPassword: "" };

export function useSettingsTab() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState<FormMessage>(null);
  const [saving, setSaving] = useState(false);

  return {
    form,
    setField: (name: keyof typeof EMPTY_FORM, value: string) =>
      setForm((current) => ({ ...current, [name]: value })),
    message,
    saving,

    save: async () => {
      const { currentPassword, newUsername, newPassword, confirmPassword } = form;
      if (newPassword && newPassword !== confirmPassword) {
        setMessage({ type: "error", text: "The two new passwords do not match" });
        return;
      }

      setMessage(null);
      setSaving(true);
      try {
        // The password is checked on the server; it never comes to the browser.
        await adminApi("settings", "PUT", {
          currentPassword,
          newUsername: newUsername || undefined,
          newPassword: newPassword || undefined,
        });
        await logAdminAction({
          action: "update",
          entityType: "settings",
          details: { username_changed: !!newUsername, password_changed: !!newPassword },
        });
        setMessage({ type: "success", text: "Admin credentials updated successfully!" });
        setForm(EMPTY_FORM);
      } catch (err) {
        setMessage({ type: "error", text: errorText(err, "Failed to update credentials") });
      } finally {
        setSaving(false);
      }
    },
  };
}
