/** The station name a café-wide setup code carries: any PC of the café. */
export const ANY_PC = "*";

/**
 * The station a PC becomes when it gives its number with a café-wide code:
 * 5 → pc-05. Null for anything but a whole number from 1 to 99.
 */
export function pcStationName(pcNumber: unknown): string | null {
  const n = Number(pcNumber);
  return Number.isInteger(n) && n >= 1 && n <= 99 ? `pc-${String(n).padStart(2, "0")}` : null;
}
