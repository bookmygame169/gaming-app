import type { Table } from "../hooks/useTable";

export const thCls = "px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-widest";
export const tdCls = "px-4 py-3.5 text-sm text-slate-300";

/** Table headings; the ones with a field can be clicked to sort by it. */
export function SortableHeadings({ table, columns }: {
  table: Table;
  columns: { label: string; field: string | null }[];
}) {
  const { sort, toggleSort } = table;
  return columns.map(({ label, field }) => (
    <th
      key={label}
      onClick={field ? () => toggleSort(field) : undefined}
      className={`${thCls} ${field ? 'cursor-pointer hover:text-white select-none' : ''}`}
    >
      {label}{field && sort.field === field ? (sort.order === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  ));
}

const stepCls = "px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] text-slate-300 hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed transition-colors";

/** "11–20 of 34" and the page buttons, up to five of them around the current page. */
export function Pager({ table, total }: { table: Table; total: number }) {
  const { page, setPage, totalPages, firstRow, lastRow } = table;
  if (totalPages <= 1) return null;

  const firstButton = Math.max(1, Math.min(page - 2, totalPages - 4));
  const buttons = Array.from({ length: Math.min(5, totalPages) }, (_, i) => firstButton + i);

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06]">
      <span className="text-xs text-slate-500">{firstRow}–{lastRow} of {total}</span>
      <div className="flex gap-1">
        <button onClick={() => setPage(page - 1)} disabled={page === 1} className={stepCls}>Prev</button>
        {buttons.map((n) => (
          <button
            key={n}
            onClick={() => setPage(n)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${page === n ? 'bg-blue-500 text-white' : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.08]'}`}
          >
            {n}
          </button>
        ))}
        <button onClick={() => setPage(page + 1)} disabled={page === totalPages} className={stepCls}>Next</button>
      </div>
    </div>
  );
}
