import { useState } from "react";
import { fetchAuditLogs } from "@/lib/auditLog";
import { downloadCsv } from "@/lib/downloadCsv";
import type { AuditLogRow } from "../types";
import { useAdminData } from "./useAdminData";

export function useAuditLogsTab() {
  const { data: logs, loading } = useAdminData<AuditLogRow[]>({ key: "audit-logs", load: fetchAuditLogs, empty: [] });
  const [action, setAction] = useState("all");
  const [entity, setEntity] = useState("all");

  const filtered = logs.filter(
    (log) => (action === "all" || log.action === action) && (entity === "all" || log.entity_type === entity)
  );

  return {
    logs,
    filtered,
    loading,
    action,
    setAction,
    entity,
    setEntity,
    downloadCsv: () =>
      downloadCsv("audit-logs", [
        ["Timestamp", "Admin", "Action", "Entity Type", "Entity ID", "Details"],
        ...filtered.map((log) => [
          new Date(log.created_at).toLocaleString("en-IN"),
          log.admin_name || log.admin_id,
          log.action,
          log.entity_type,
          log.entity_id || "",
          log.details ? JSON.stringify(log.details) : "",
        ]),
      ]),
  };
}
