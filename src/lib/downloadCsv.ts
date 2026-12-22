import { getIndiaDateString } from "@/lib/indiaTime";

type Cell = string | number | boolean | null | undefined;

/** Rows as CSV text, every cell quoted. */
export function toCsv(rows: Cell[][]): string {
  const quote = (cell: Cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`;
  return rows.map((row) => row.map(quote).join(",")).join("\n");
}

/** Saves rows (the first one being the headings) as "<name>-<today>.csv". */
export function downloadCsv(name: string, rows: Cell[][]): void {
  // The mark at the front makes Excel read rupee signs and accents correctly.
  const blob = new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-${getIndiaDateString()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
