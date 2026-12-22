import { useState } from "react";
import { logAdminAction } from "@/lib/auditLog";
import { downloadCsv } from "@/lib/downloadCsv";
import { useAdminDashboard } from "../context/AdminDashboardContext";
import { adminApi, orAlert, updateCafe } from "../adminApi";
import { formatDate } from "../format";
import type { CafeRow } from "../types";
import { useTable } from "./useTable";

export function useCafesTab() {
  const { cafes, setCafes, reloadStats } = useAdminDashboard();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [bulkSaving, setBulkSaving] = useState(false);
  const [managedCafeId, setManagedCafeId] = useState<string | null>(null);
  const [cafeToDelete, setCafeToDelete] = useState<CafeRow | null>(null);

  const wanted = search.toLowerCase();
  const filtered = cafes.filter((cafe) => {
    if (status !== "all" && cafe.is_active !== (status === "active")) return false;
    return [cafe.name, cafe.address].some((text) => (text || "").toLowerCase().includes(wanted));
  });
  const table = useTable(filtered);

  return {
    total: filtered.length,
    table,
    search,
    status,
    setSearch: (value: string) => { setSearch(value); table.setPage(1); },
    setStatus: (value: string) => { setStatus(value); table.setPage(1); },

    selectedIds,
    selectOnly: (ids: string[]) => setSelectedIds(new Set(ids)),
    toggleSelected: (id: string) =>
      setSelectedIds((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    bulkSaving,
    setSelectedActive: async (isActive: boolean) => {
      setBulkSaving(true);
      await orAlert("Bulk action failed", async () => {
        await Promise.all([...selectedIds].map((id) => updateCafe(id, { is_active: isActive })));
        setCafes((rows) => rows.map((row) => (selectedIds.has(row.id) ? { ...row, is_active: isActive } : row)));
        setSelectedIds(new Set());
        reloadStats();
      });
      setBulkSaving(false);
    },

    managedCafe: cafes.find((cafe) => cafe.id === managedCafeId) ?? null,
    setManagedCafeId,

    cafeToDelete,
    setCafeToDelete,
    deleteCafe: async (cafe: CafeRow) => {
      setCafeToDelete(null);
      await orAlert("Failed to delete café", async () => {
        // One request: the server removes everything that belongs to the café.
        await adminApi("cafes", "DELETE", { cafeId: cafe.id });
        setCafes((rows) => rows.filter((row) => row.id !== cafe.id));
        reloadStats();
        await logAdminAction({
          action: "delete",
          entityType: "cafe",
          entityId: cafe.id,
          details: { cafeName: cafe.name },
        });
        alert("Café and all related data deleted successfully");
      });
    },

    downloadCsv: () =>
      downloadCsv("cafes", [
        ["Name", "Slug", "City", "Address", "Phone", "Email", "Owner", "Status", "Featured", "Bookings", "Revenue (₹)", "Created"],
        ...table.rows.map((c) => [
          c.name, c.slug, c.city || "", c.address, c.phone || "", c.email || "", c.owner_name || "",
          c.is_active ? "Active" : "Inactive",
          c.is_featured ? "Yes" : "No",
          c.total_bookings || 0, c.total_revenue || 0,
          formatDate(c.created_at),
        ]),
      ]),
  };
}
