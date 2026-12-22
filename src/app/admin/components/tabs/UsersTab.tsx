"use client";

import { Pager, SortableHeadings } from "../AdminTableHelpers";
import { formatCurrency, formatDate } from "../../format";
import { useUsersTab } from "../../hooks/useUsersTab";
import { ManageUserPanel } from "./ManageUserPanel";

/** Every account, with search and role filters. */
export function UsersTab() {
  const tab = useUsersTab();

  if (tab.managedUser) {
    return (
      <ManageUserPanel
        user={tab.managedUser}
        onBack={() => tab.setManagedUserId(null)}
        onChangeRole={tab.updateRole}
        onDelete={tab.remove}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 p-4 rounded-2xl bg-[#0d0d14] border border-white/[0.08]">
        <input
          type="text"
          placeholder="Search users by name…"
          value={tab.search}
          onChange={(e) => { tab.setSearch(e.target.value); }}
          className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white placeholder-slate-500 outline-none focus:border-blue-500/50"
        />
        <select
          value={tab.role}
          onChange={(e) => { tab.setRole(e.target.value); }}
          className="px-4 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.09] text-sm text-white outline-none"
        >
          <option value="all">All Roles</option>
          <option value="user">Users</option>
          <option value="owner">Owners</option>
          <option value="admin">Admins</option>
        </select>
        <div className="flex items-center px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-500">
          {tab.total} result{tab.total !== 1 ? 's' : ''}
        </div>
      </div>
      <div className="rounded-2xl bg-[#0d0d14] border border-white/[0.08] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-white/[0.04] border-b border-white/[0.08]">
              <tr>
                <SortableHeadings
                  table={tab.table}
                  columns={[
                    { label: 'Name', field: 'name' },
                    { label: 'Phone', field: null },
                    { label: 'Role', field: 'role' },
                    { label: 'Bookings', field: 'total_bookings' },
                    { label: 'Total Spent', field: 'total_spent' },
                    { label: 'Joined', field: 'created_at' },
                    { label: 'Actions', field: null },
                  ]}
                />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {tab.loading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">Loading users…</td></tr>
              ) : tab.table.pageRows.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No users found</td></tr>
              ) : tab.table.pageRows.map(u => (
                <tr key={u.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-4 py-3.5 text-sm font-semibold text-white">{u.name}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400">{u.phone || '—'}</td>
                  <td className="px-4 py-3.5 text-sm">
                    <select
                      value={u.role}
                      onChange={(e) => tab.updateRole(u, e.target.value)}
                      className="px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.09] text-xs text-white outline-none"
                    >
                      <option value="user">User</option>
                      <option value="owner">Owner</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-300">{u.total_bookings}</td>
                  <td className="px-4 py-3.5 text-sm font-semibold text-emerald-400">{formatCurrency(u.total_spent || 0)}</td>
                  <td className="px-4 py-3.5 text-sm text-slate-400">{formatDate(u.created_at)}</td>
                  <td className="px-4 py-3.5 text-sm">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => tab.setManagedUserId(u.id)} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 transition-colors">⚙ Manage</button>
                      <button onClick={() => tab.remove(u)} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Delete</button>
                    </div>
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
