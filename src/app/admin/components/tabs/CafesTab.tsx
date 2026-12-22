"use client";

import { useState } from "react";
import { useAdminDashboard } from "../../context/AdminDashboardContext";
import { formatCurrency } from "../../format";
import { useCafesTab } from "../../hooks/useCafesTab";
import { Pager, SortableHeadings } from "../AdminTableHelpers";
import { CreateCafeModal } from "./CreateCafeModal";
import { ManageCafePanel } from "./ManageCafePanel";

/** Every café, with search, filters and bulk actions. */
export function CafesTab() {
  const { loadingCafes } = useAdminDashboard();
  const tab = useCafesTab();
  const [showCreate, setShowCreate] = useState(false);
  const cafes = tab.table.pageRows;

  const deleteDialog = tab.cafeToDelete && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0d0d12] border border-red-500/30 rounded-2xl shadow-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-white">Delete Café?</h2>
        <p className="text-sm text-slate-400">This will permanently delete <span className="text-white font-semibold">&ldquo;{tab.cafeToDelete.name}&rdquo;</span> and all related bookings, pricing, and images. This cannot be undone.</p>
        <div className="flex gap-3 pt-2">
          <button onClick={() => tab.setCafeToDelete(null)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] text-slate-300 hover:bg-white/[0.09] transition-colors">Cancel</button>
          <button onClick={() => tab.deleteCafe(tab.cafeToDelete!)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors">Yes, Delete</button>
        </div>
      </div>
    </div>
  );

  if (tab.managedCafe) {
    return (
      <>
        <ManageCafePanel
          key={tab.managedCafe.id}
          cafe={tab.managedCafe}
          onBack={() => tab.setManagedCafeId(null)}
          onDelete={() => tab.setCafeToDelete(tab.managedCafe)}
        />
        {deleteDialog}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {deleteDialog}
      <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
        <input
          type="text"
          placeholder="Search cafés by name or address…"
          value={tab.search}
          onChange={(e) => { tab.setSearch(e.target.value); }}
          className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
        />
        <select
          value={tab.status}
          onChange={(e) => { tab.setStatus(e.target.value); }}
          className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
        >
          <option value="all">All Cafés</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
        <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
          {tab.total} result{tab.total !== 1 ? 's' : ''}
        </div>
        <button
          onClick={tab.downloadCsv}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors"
          title="Export current results as CSV"
        >
          ↓ Export CSV
        </button>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
        >
          + New Café
        </button>
      </div>

      {/* Bulk action bar */}
      {tab.selectedIds.size > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/30">
          <span className="text-xs text-blue-300 font-semibold">{tab.selectedIds.size} selected</span>
          <button onClick={() => tab.setSelectedActive(true)} disabled={tab.bulkSaving} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors">Activate All</button>
          <button onClick={() => tab.setSelectedActive(false)} disabled={tab.bulkSaving} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 disabled:opacity-50 transition-colors">Deactivate All</button>
          <button onClick={() => tab.selectOnly([])} className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] text-slate-400 hover:bg-white/[0.08] transition-colors">Clear</button>
        </div>
      )}

      {showCreate && <CreateCafeModal onClose={() => setShowCreate(false)} />}

      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-white/[0.04] border-b border-white/[0.08]">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={tab.selectedIds.size === cafes.length && cafes.length > 0}
                    onChange={e => tab.selectOnly(e.target.checked ? cafes.map(c => c.id) : [])}
                    className="rounded"
                  />
                </th>
                <SortableHeadings
                  table={tab.table}
                  columns={[
                    { label: 'Café', field: 'name' },
                    { label: 'Owner', field: 'owner_name' },
                    { label: 'Location', field: null },
                    { label: 'Consoles', field: null },
                    { label: 'Bookings', field: 'total_bookings' },
                    { label: 'Revenue', field: 'total_revenue' },
                    { label: 'Status', field: null },
                    { label: 'Actions', field: null },
                  ]}
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {loadingCafes ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">Loading cafés…</td></tr>
              ) : cafes.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-slate-500">No cafés found</td></tr>
              ) : cafes.map(cafe => (
                <tr key={cafe.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-4 py-3.5 w-10">
                    <input
                      type="checkbox"
                      checked={tab.selectedIds.has(cafe.id)}
                      onChange={() => tab.toggleSelected(cafe.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-4 py-3.5 text-sm font-semibold text-white">{cafe.name}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-300">{cafe.owner_name}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400 max-w-[160px] truncate">{cafe.address}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400 whitespace-nowrap">
                    {[cafe.ps5_count && `PS5×${cafe.ps5_count}`, cafe.ps4_count && `PS4×${cafe.ps4_count}`, cafe.xbox_count && `Xbox×${cafe.xbox_count}`, cafe.pc_count && `PC×${cafe.pc_count}`].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-300 font-medium">{cafe.total_bookings}</td>
                  <td className="px-4 py-3.5 text-sm font-semibold text-emerald-400">{formatCurrency(cafe.total_revenue || 0)}</td>
                  <td className="px-4 py-3.5 text-sm">
                    {cafe.is_active
                      ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400">Active</span>
                      : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-400">Inactive</span>}
                  </td>
                  <td className="px-4 py-3.5">
                    <button onClick={() => tab.setManagedCafeId(cafe.id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors">
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager table={tab.table} total={tab.total} />
      </div>
            </div>
  );
}
