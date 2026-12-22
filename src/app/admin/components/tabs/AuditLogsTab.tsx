"use client";

import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Who changed what, and when. */
export function AuditLogsTab() {
  const {
  auditActionFilter, auditEntityFilter, auditLogs, downloadAuditCSV, filteredAuditLogs,
  loadingData, setAuditActionFilter, setAuditEntityFilter,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
              <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
                <select value={auditActionFilter} onChange={e => setAuditActionFilter(e.target.value)} className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  <option value="all">All Actions</option>
                  {Array.from(new Set(auditLogs.map(l => l.action))).sort().map(a => <option key={a} value={a}>{a}</option>)}
                </select>
                <select value={auditEntityFilter} onChange={e => setAuditEntityFilter(e.target.value)} className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none">
                  <option value="all">All Entities</option>
                  {Array.from(new Set(auditLogs.map(l => l.entity_type))).sort().map(e => <option key={e} value={e}>{e}</option>)}
                </select>
                <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
                  {filteredAuditLogs.length} of {auditLogs.length} log{auditLogs.length !== 1 ? 's' : ''}
                </div>
                <button onClick={downloadAuditCSV} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors">
                  ↓ Export CSV
                </button>
              </div>
              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/[0.04] border-b border-white/[0.08]">
                      <tr>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Timestamp</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Admin</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Action</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Entity</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Entity ID</th>
                        <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {loadingData ? (
                        <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">Loading audit logs…</td></tr>
                      ) : filteredAuditLogs.length === 0 ? (
                        <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">No audit logs found</td></tr>
                      ) : filteredAuditLogs.map(log => (
                        <tr key={log.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-3.5 text-xs text-slate-400 whitespace-nowrap">{new Date(log.created_at).toLocaleString('en-IN')}</td>
                          {/* The column this table was missing. A log of what
                              was done that does not say who did it answers the
                              easier half of the question. */}
                          <td className="px-4 py-3.5 text-sm font-medium text-slate-200 whitespace-nowrap">{log.admin_name || '—'}</td>
                          <td className="px-4 py-3.5 text-sm">
                            {['delete','deactivate','disable_maintenance'].includes(log.action)
                              ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-400">{log.action}</span>
                              : ['create','activate','enable_maintenance'].includes(log.action)
                              ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400">{log.action}</span>
                              : ['update','change_role','feature','unfeature'].includes(log.action)
                              ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400">{log.action}</span>
                              : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/[0.06] text-slate-400">{log.action}</span>}
                          </td>
                          <td className="px-4 py-3.5 text-sm font-medium text-slate-200">{log.entity_type}</td>
                          <td className="px-4 py-3.5 text-xs font-mono text-slate-500">{log.entity_id ? log.entity_id.substring(0,8)+'…' : '—'}</td>
                          <td className="px-4 py-3.5 text-xs text-slate-400 max-w-[320px]">
                            {log.details
                              ? <span title={JSON.stringify(log.details, null, 2)} className="cursor-help">{JSON.stringify(log.details).substring(0, 100)}{JSON.stringify(log.details).length > 100 ? '…' : ''}</span>
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
  );
}
