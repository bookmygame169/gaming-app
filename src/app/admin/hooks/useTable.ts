import { useState } from "react";

const ROWS_PER_PAGE = 10;

export type TableSort = { field: string; order: "asc" | "desc" };

export function sortRows<T extends object>(rows: T[], { field, order }: TableSort): T[] {
  const value = (row: T) => (row as Record<string, unknown>)[field] as string | number | null | undefined;
  const direction = order === "asc" ? 1 : -1;

  return [...rows].sort((a, b) => {
    const left = value(a);
    const right = value(b);
    // Rows with nothing in this column go last, whichever way it is sorted.
    if (left == null || right == null) return left == null ? (right == null ? 0 : 1) : -1;
    if (typeof left === "string" && typeof right === "string") return left.localeCompare(right) * direction;
    return left === right ? 0 : (left > right ? 1 : -1) * direction;
  });
}

/** Sorting and pages for a table: newest first, ten rows at a time. */
export function useTable<T extends object>(rows: T[]) {
  const [sort, setSort] = useState<TableSort>({ field: "created_at", order: "desc" });
  const [wantedPage, setPage] = useState(1);

  const sorted = sortRows(rows, sort);
  const totalPages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE));
  // Deleting the last row of the last page must not leave an empty page up.
  const page = Math.min(wantedPage, totalPages);
  const start = (page - 1) * ROWS_PER_PAGE;

  return {
    sort,
    toggleSort: (field: string) =>
      setSort((current) => ({
        field,
        order: current.field === field && current.order === "asc" ? "desc" : "asc",
      })),
    rows: sorted,
    pageRows: sorted.slice(start, start + ROWS_PER_PAGE),
    page,
    setPage,
    totalPages,
    firstRow: start + 1,
    lastRow: Math.min(start + ROWS_PER_PAGE, rows.length),
  };
}

export type Table = Omit<ReturnType<typeof useTable>, "rows" | "pageRows">;
