export type OwnerBookingItemLike = {
  price?: number | string | null;
};

export type OwnerBookingOrderLike = {
  total_price?: number | string | null;
};

export type OwnerBookingRevenueLike = {
  booking_items?: OwnerBookingItemLike[] | null;
  booking_orders?: OwnerBookingOrderLike[] | null;
  deleted_at?: string | null;
  payment_mode?: string | null;
  source?: string | null;
  status?: string | null;
  total_amount?: number | string | null;
  paid_at?: string | null;
  paid_amount?: number | string | null;
  /** Rupees of it paid from the customer's wallet. */
  wallet_paid?: number | string | null;
};

export const DIGITAL_OWNER_PAYMENT_MODES = new Set([
  "online",
  "upi",
  "paytm",
  "gpay",
  "phonepe",
  "card",
]);

export function toOwnerAmount(value?: number | string | null): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number.parseFloat(value ?? "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

export function hasBookingSessionItems(booking: OwnerBookingRevenueLike): boolean {
  return Boolean(booking.booking_items?.length);
}

export function getBookingSnackTotal(booking: OwnerBookingRevenueLike): number {
  return (booking.booking_orders || []).reduce(
    (sum, order) => sum + toOwnerAmount(order.total_price),
    0
  );
}

export function getBookingItemsTotal(booking: OwnerBookingRevenueLike): number {
  return (booking.booking_items || []).reduce(
    (sum, item) => sum + toOwnerAmount(item.price),
    0
  );
}

export function getBookingGamingTotal(booking: OwnerBookingRevenueLike): number {
  if (!hasBookingSessionItems(booking)) return 0;

  const itemTotal = getBookingItemsTotal(booking);
  if (itemTotal > 0) return itemTotal;

  const totalAmount = toOwnerAmount(booking.total_amount);
  const snackTotal = getBookingSnackTotal(booking);

  return snackTotal > 0 && totalAmount > snackTotal
    ? totalAmount - snackTotal
    : totalAmount;
}

export function getBookingRevenueTotal(booking: OwnerBookingRevenueLike): number {
  const snackTotal = getBookingSnackTotal(booking);
  return hasBookingSessionItems(booking)
    ? getBookingGamingTotal(booking) + snackTotal
    : snackTotal || toOwnerAmount(booking.total_amount);
}

export function isOwnerUseRevenueBooking(booking: OwnerBookingRevenueLike): boolean {
  return (booking.payment_mode || "").toLowerCase().trim() === "owner";
}

export function isBillableRevenueBooking(booking: OwnerBookingRevenueLike): boolean {
  const status = (booking.status || "").toLowerCase().trim();
  return (
    !booking.deleted_at &&
    status !== "cancelled" &&
    status !== "pending" &&
    !isOwnerUseRevenueBooking(booking)
  );
}

export function getOwnerPaymentBucket(mode?: string | null): "cash" | "upi" {
  const normalized = mode?.toLowerCase().trim() || "cash";
  return DIGITAL_OWNER_PAYMENT_MODES.has(normalized) ? "upi" : "cash";
}

/**
 * How a booking's revenue was paid, split three ways. The wallet's part is
 * all of it for a booking paid wholly from the wallet online, otherwise what
 * the wallet paid towards it (from the PC, say); the rest goes by how the
 * booking was settled. Wallet money is neither cash nor UPI taken that day:
 * it came in when the wallet was topped up.
 */
export function getOwnerPaymentSplit(booking: OwnerBookingRevenueLike): { cash: number; upi: number; wallet: number } {
  const total = getBookingRevenueTotal(booking);
  const mode = (booking.payment_mode || "").toLowerCase().trim();
  const wallet = mode === "wallet" ? total : Math.min(total, Math.max(0, toOwnerAmount(booking.wallet_paid)));
  const rest = total - wallet;
  if (rest <= 0) return { cash: 0, upi: 0, wallet };
  return getOwnerPaymentBucket(mode) === "upi" ? { cash: 0, upi: rest, wallet } : { cash: rest, upi: 0, wallet };
}

/**
 * What is still to be collected for a live booking.
 *
 * - not confirmed yet ("pending"): all of it
 * - paid online before arriving (UPI the café confirmed, or the wallet):
 *   nothing - those are settled outside the counter
 * - paid at the counter before playing: whatever was added since (more
 *   time, snacks), never below zero
 * - otherwise (pay at the end): all of it
 */
export function getBookingAmountDue(booking: OwnerBookingRevenueLike): number {
  const total = getBookingRevenueTotal(booking);
  const status = (booking.status || "").toLowerCase().trim();
  if (status === "pending") return total;

  const mode = (booking.payment_mode || "").toLowerCase().trim();
  if (booking.source === "online" && (mode === "upi" || mode === "wallet")) return 0;

  if (booking.paid_at) return Math.max(0, total - toOwnerAmount(booking.paid_amount));
  return total;
}

/** UPI, card or any other payment that did not go through the cash drawer. */
export function isDigitalPaymentMode(mode?: string | null): boolean {
  return DIGITAL_OWNER_PAYMENT_MODES.has(mode?.toLowerCase() || "");
}
