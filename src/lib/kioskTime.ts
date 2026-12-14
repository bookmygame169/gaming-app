/**
 * Buying more time from the PC with the wallet: the parts that are plain
 * rules, kept apart from the route so they can be tested.
 */

export type TimePackOption = { minutes: number; label: string; price: number };

/** "1 hour", "2 hours", "30 minutes". */
export function timeLabel(minutes: number): string {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  return `${minutes} minutes`;
}

/** The packs the café sells for this machine, shortest first. */
export function timePackOptions(options: { durationMinutes: number; price: number }[]): TimePackOption[] {
  return options
    .filter((option) => option.durationMinutes > 0 && option.price > 0)
    .sort((a, b) => a.durationMinutes - b.durationMinutes)
    .map((option) => ({ minutes: option.durationMinutes, label: timeLabel(option.durationMinutes), price: option.price }));
}

/**
 * The key a purchase is recorded under, so a retried or double-tapped buy is
 * refused by the wallet's unique index instead of charging twice. Null when
 * what the PC sent is not a plausible one-off id.
 */
export function purchaseKey(requestId: unknown): string | null {
  return typeof requestId === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(requestId) ? `kiosk-time:${requestId}` : null;
}
