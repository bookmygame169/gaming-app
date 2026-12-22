import { useState } from "react";
import { logAdminAction } from "@/lib/auditLog";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, orAlert } from "../adminApi";
import { fetchAdminProfiles, fetchUserRollup } from "../adminLookup";
import { fullName } from "../format";
import type { UserRow } from "../types";
import { useAdminData } from "./useAdminData";
import { useTable } from "./useTable";

async function loadUsers(): Promise<UserRow[]> {
  const [profiles, rollup] = await Promise.all([fetchAdminProfiles(), fetchUserRollup()]);
  return profiles.map((profile) => ({
    id: profile.id,
    name: fullName(profile) || "Unknown User",
    email: null, // Email is in auth.users, not in profiles.
    phone: profile.phone,
    role: profile.role || "user",
    created_at: profile.created_at,
    total_bookings: rollup[profile.id]?.bookings ?? 0,
    total_spent: rollup[profile.id]?.revenue ?? 0,
    last_booking: rollup[profile.id]?.lastBookingAt ?? undefined,
  }));
}

export function useUsersTab() {
  const { setError } = useAdminDashboard();
  const { data: users, loading, setData: setUsers } = useAdminData<UserRow[]>({
    key: "users",
    load: loadUsers,
    empty: [],
    onError: () => setError("Failed to load users data"),
  });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [managedUserId, setManagedUserId] = useState<string | null>(null);

  const filtered = users.filter(
    (user) =>
      (role === "all" || user.role === role) &&
      user.name.toLowerCase().includes(search.toLowerCase())
  );
  const table = useTable(filtered);

  return {
    loading,
    total: filtered.length,
    table,
    search,
    role,
    setSearch: (value: string) => { setSearch(value); table.setPage(1); },
    setRole: (value: string) => { setRole(value); table.setPage(1); },
    managedUser: users.find((user) => user.id === managedUserId) ?? null,
    setManagedUserId,

    updateRole: (user: UserRow, newRole: string) =>
      orAlert("Failed to update user role", async () => {
        await adminApi("users", "PUT", { userId: user.id, role: newRole });
        setUsers((rows) => rows.map((row) => (row.id === user.id ? { ...row, role: newRole } : row)));
        await logAdminAction({
          action: "change_role",
          entityType: "user",
          entityId: user.id,
          details: { userName: user.name, oldRole: user.role, newRole },
        });
      }),

    remove: async (user: UserRow) => {
      if (!confirm(`Are you sure you want to delete user "${user.name}"? This action cannot be undone.`)) return;
      await orAlert("Failed to delete user", async () => {
        await adminApi("users", "DELETE", { userId: user.id });
        setUsers((rows) => rows.filter((row) => row.id !== user.id));
        await logAdminAction({
          action: "delete",
          entityType: "user",
          entityId: user.id,
          details: { userName: user.name },
        });
        alert("User deleted successfully");
      });
    },
  };
}
