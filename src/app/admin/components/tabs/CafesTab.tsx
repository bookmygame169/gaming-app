"use client";

import { useAdminDashboard } from "../../context/AdminDashboardContext";

/** Every café, with search, filters and bulk actions. */
export function CafesTab() {
  const {
  bulkActionLoading, bulkToggleCafeStatus, cafeFilter, cafePage, cafeSearch, cafeSort,
  confirmDeleteCafe, createCafeForm, createCafeLoading, createCafeMsg, deleteConfirm,
  downloadCafesCSV, filteredCafes, formatCurrency, handleCreateCafe, handleSort, itemsPerPage,
  loadingData, openCafeManage, paginatedCafes, selectedCafeIds, setCafeFilter, setCafePage,
  setCafeSearch, setCafeSort, setCreateCafeForm, setCreateCafeMsg, setDeleteConfirm,
  setSelectedCafeIds, setShowCreateCafe, showCreateCafe, totalCafePages,
} = useAdminDashboard();
  return (
    <div className="space-y-4">
              <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
                <input
                  type="text"
                  placeholder="Search cafés by name or address…"
                  value={cafeSearch}
                  onChange={(e) => { setCafeSearch(e.target.value); setCafePage(1); }}
                  className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
                />
                <select
                  value={cafeFilter}
                  onChange={(e) => { setCafeFilter(e.target.value); setCafePage(1); }}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
                >
                  <option value="all">All Cafés</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Inactive Only</option>
                </select>
                <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
                  {filteredCafes.length} result{filteredCafes.length !== 1 ? 's' : ''}
                </div>
                <button
                  onClick={downloadCafesCSV}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] hover:bg-white/[0.09] text-slate-300 transition-colors"
                  title="Export current results as CSV"
                >
                  ↓ Export CSV
                </button>
                <button
                  onClick={() => { setShowCreateCafe(true); setCreateCafeMsg(null); }}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors"
                >
                  + New Café
                </button>
              </div>

              {/* Bulk action bar */}
              {selectedCafeIds.size > 0 && (
                <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/30">
                  <span className="text-xs text-blue-300 font-semibold">{selectedCafeIds.size} selected</span>
                  <button onClick={() => bulkToggleCafeStatus(true)} disabled={bulkActionLoading} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors">Activate All</button>
                  <button onClick={() => bulkToggleCafeStatus(false)} disabled={bulkActionLoading} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 disabled:opacity-50 transition-colors">Deactivate All</button>
                  <button onClick={() => setSelectedCafeIds(new Set())} className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] text-slate-400 hover:bg-white/[0.08] transition-colors">Clear</button>
                </div>
              )}

              {/* ── CREATE CAFÉ MODAL ── */}
              {showCreateCafe && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) setShowCreateCafe(false); }}>
                  <div className="w-full max-w-2xl bg-[#0d0d12] border border-white/[0.09] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                    {/* Modal header */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
                      <div>
                        <h2 className="text-base font-bold text-white">Create New Café</h2>
                        <p className="text-xs text-slate-500 mt-0.5">New café is created inactive — activate it from the list after setup</p>
                      </div>
                      <button onClick={() => setShowCreateCafe(false)} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors">✕</button>
                    </div>

                    {/* Modal body */}
                    <form onSubmit={handleCreateCafe} className="overflow-y-auto p-6 space-y-5">
                      {createCafeMsg && (
                        <div className={`px-4 py-3 rounded-xl text-sm border ${createCafeMsg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                          {createCafeMsg.text}
                        </div>
                      )}

                      {/* Core info */}
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Basic Info</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            { label: 'Café Name *', key: 'name', placeholder: 'e.g. GameZone PS5 Lounge', required: true },
                            { label: 'Address *', key: 'address', placeholder: 'Full address', required: true },
                            { label: 'Phone', key: 'phone', placeholder: '+91 XXXXX XXXXX', required: false },
                            { label: 'Café Email', key: 'email', placeholder: 'cafe@example.com', required: false },
                          ].map(f => (
                            <div key={f.key} className={f.key === 'address' ? 'sm:col-span-2' : ''}>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                              <input
                                type="text"
                                value={createCafeForm[f.key as keyof typeof createCafeForm]}
                                onChange={e => setCreateCafeForm(p => ({ ...p, [f.key]: e.target.value }))}
                                placeholder={f.placeholder}
                                required={f.required}
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/30"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Owner link */}
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-1">Owner Gmail *</h3>
                        <p className="text-[11px] text-slate-600 mb-2">This Gmail will be able to log in to the owner dashboard. A profile is created automatically if the owner hasn't signed up yet.</p>
                        <input
                          type="email"
                          value={createCafeForm.owner_email}
                          onChange={e => setCreateCafeForm(p => ({ ...p, owner_email: e.target.value }))}
                          placeholder="owner@gmail.com"
                          required
                          className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-600 outline-none focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/30"
                        />
                      </div>

                      {/* Pricing */}
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Pricing</h3>
                        <div className="grid grid-cols-2 gap-3">
                          {[
                            { label: 'Starting Price (₹)', key: 'price_starts_from' },
                            { label: 'Hourly Price (₹)', key: 'hourly_price' },
                          ].map(f => (
                            <div key={f.key}>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                              <input
                                type="number"
                                min="0"
                                value={createCafeForm[f.key as keyof typeof createCafeForm]}
                                onChange={e => setCreateCafeForm(p => ({ ...p, [f.key]: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none focus:border-violet-500/60"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Stations */}
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">Station Counts</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                          {[
                            { label: 'PS5', key: 'ps5_count' },
                            { label: 'PS4', key: 'ps4_count' },
                            { label: 'Xbox', key: 'xbox_count' },
                            { label: 'PC', key: 'pc_count' },
                            { label: 'VR', key: 'vr_count' },
                            { label: 'Pool', key: 'pool_count' },
                            { label: 'Snooker', key: 'snooker_count' },
                            { label: 'Arcade', key: 'arcade_count' },
                            { label: 'Steering', key: 'steering_wheel_count' },
                            { label: 'Racing Sim', key: 'racing_sim_count' },
                          ].map(f => (
                            <div key={f.key}>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-widest mb-1">{f.label}</label>
                              <input
                                type="number"
                                min="0"
                                value={createCafeForm[f.key as keyof typeof createCafeForm]}
                                onChange={e => setCreateCafeForm(p => ({ ...p, [f.key]: e.target.value }))}
                                className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white text-center outline-none focus:border-violet-500/60"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Footer buttons */}
                      <div className="flex gap-3 pt-2">
                        <button type="button" onClick={() => setShowCreateCafe(false)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] text-slate-300 hover:bg-white/[0.09] transition-colors">
                          Cancel
                        </button>
                        <button type="submit" disabled={createCafeLoading} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors">
                          {createCafeLoading ? 'Creating…' : 'Create Café'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              {/* Delete confirm modal */}
              {deleteConfirm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                  <div className="w-full max-w-md bg-[#0d0d12] border border-red-500/30 rounded-2xl shadow-2xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-white">Delete Café?</h2>
                    <p className="text-sm text-slate-400">This will permanently delete <span className="text-white font-semibold">&ldquo;{deleteConfirm.name}&rdquo;</span> and all related bookings, pricing, and images. This cannot be undone.</p>
                    <div className="flex gap-3 pt-2">
                      <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white/[0.06] text-slate-300 hover:bg-white/[0.09] transition-colors">Cancel</button>
                      <button onClick={() => confirmDeleteCafe(deleteConfirm.id, deleteConfirm.name)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors">Yes, Delete</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/[0.04] border-b border-white/[0.08]">
                      <tr>
                        <th className="px-4 py-3 w-10">
                          <input
                            type="checkbox"
                            checked={selectedCafeIds.size === paginatedCafes.length && paginatedCafes.length > 0}
                            onChange={e => {
                              if (e.target.checked) setSelectedCafeIds(new Set(paginatedCafes.map(c => c.id)));
                              else setSelectedCafeIds(new Set());
                            }}
                            className="rounded"
                          />
                        </th>
                        {[
                          { label: 'Café', field: 'name' },
                          { label: 'Owner', field: 'owner_name' },
                          { label: 'Location', field: null },
                          { label: 'Consoles', field: null },
                          { label: 'Bookings', field: 'total_bookings' },
                          { label: 'Revenue', field: 'total_revenue' },
                          { label: 'Status', field: null },
                          { label: 'Actions', field: null },
                        ].map(col => (
                          <th
                            key={col.label}
                            onClick={col.field ? () => handleSort(cafeSort, setCafeSort, col.field!) : undefined}
                            className={`px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest ${col.field ? 'cursor-pointer hover:text-white select-none' : ''}`}
                          >
                            {col.label}{col.field && cafeSort.field === col.field ? (cafeSort.order === 'asc' ? ' ↑' : ' ↓') : ''}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {loadingData ? (
                        <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">Loading cafés…</td></tr>
                      ) : paginatedCafes.length === 0 ? (
                        <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No cafés found</td></tr>
                      ) : paginatedCafes.map(cafe => (
                        <tr key={cafe.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-3.5 w-10">
                            <input
                              type="checkbox"
                              checked={selectedCafeIds.has(cafe.id)}
                              onChange={e => {
                                const next = new Set(selectedCafeIds);
                                if (e.target.checked) next.add(cafe.id); else next.delete(cafe.id);
                                setSelectedCafeIds(next);
                              }}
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
                            <button onClick={() => openCafeManage(cafe)} className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors">
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {totalCafePages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06]">
                    <span className="text-xs text-slate-500">{((cafePage-1)*itemsPerPage)+1}–{Math.min(cafePage*itemsPerPage, filteredCafes.length)} of {filteredCafes.length}</span>
                    <div className="flex gap-1">
                      <button onClick={() => setCafePage(p=>Math.max(1,p-1))} disabled={cafePage===1} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-slate-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">Prev</button>
                      {Array.from({length:Math.min(5,totalCafePages)},(_,i)=>{const n=totalCafePages<=5?i+1:cafePage<=3?i+1:cafePage>=totalCafePages-2?totalCafePages-4+i:cafePage-2+i;return <button key={n} onClick={()=>setCafePage(n)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${cafePage===n?'bg-blue-500 text-white':'bg-white/[0.06] text-slate-300 hover:bg-white/[0.08]'}`}>{n}</button>;})}
                      <button onClick={() => setCafePage(p=>Math.min(totalCafePages,p+1))} disabled={cafePage===totalCafePages} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-slate-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">Next</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
  );
}
