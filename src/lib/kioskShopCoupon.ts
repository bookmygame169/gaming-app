import type { SupabaseClient } from "@supabase/supabase-js";
import { couponDiscount } from "./kioskShop";

export type CouponCheck =
  | { ok: true; couponId: string; code: string; discount: number }
  | { ok: false; code: string; message: string };

/**
 * Checks a coupon for a shop order on a booking, with the café's own rules
 * (validate_coupon), plus two of the shop's: it must take money off (a code
 * that only gives game time is for the counter), and this booking must not
 * have spent it already - use_coupon records one use per booking.
 */
export async function checkShopCoupon(
  supabase: SupabaseClient,
  args: {
    cafeId: string;
    bookingId: string;
    code: string;
    subtotal: number;
    phone: string | null;
    /** The order being accepted, so it does not count as another one waiting. */
    excludeOrderId?: string;
  }
): Promise<CouponCheck> {
  const code = args.code.trim().toUpperCase().slice(0, 50);
  if (!code) return { ok: false, code, message: "Enter a code." };

  const { data, error } = await supabase.rpc("validate_coupon", {
    p_code: code,
    p_cafe_id: args.cafeId,
    p_order_amount: args.subtotal,
    p_user_phone: args.phone?.trim() || undefined,
  });

  if (error) {
    console.error("validate_coupon failed:", error.message);
    return { ok: false, code, message: "Could not check that code right now." };
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | {
        is_valid: boolean;
        coupon_id: string | null;
        discount_type: string | null;
        discount_value: number | null;
        max_discount_amount: number | null;
        error_message: string | null;
      }
    | undefined;

  if (!row?.is_valid || !row.coupon_id) {
    return { ok: false, code, message: row?.error_message || "That code doesn't work." };
  }

  const discount = couponDiscount(args.subtotal, row);
  if (discount <= 0) {
    return { ok: false, code, message: "This code is for game time. Ask at the counter." };
  }

  const { count } = await supabase
    .from("coupon_usage")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", row.coupon_id)
    .eq("booking_id", args.bookingId);
  if ((count ?? 0) > 0) {
    return { ok: false, code, message: "This code was already used on this visit." };
  }

  // Waiting orders on this visit with the same code count too, or two orders
  // placed a minute apart could both take it before staff accept either.
  let pendingQuery = supabase
    .from("kiosk_orders")
    .select("id", { count: "exact", head: true })
    .eq("coupon_id", row.coupon_id)
    .eq("booking_id", args.bookingId)
    .eq("status", "pending");
  if (args.excludeOrderId) pendingQuery = pendingQuery.neq("id", args.excludeOrderId);
  const { count: pending } = await pendingQuery;
  if ((pending ?? 0) > 0) {
    return { ok: false, code, message: "This code is already on an order waiting for staff." };
  }

  return { ok: true, couponId: row.coupon_id, code, discount };
}
