import { NextRequest, NextResponse } from "next/server";
import { requireOwnerCafeAccess, requireOwnerContext } from "@/lib/ownerAuth";
import { adjustInventoryStockBatch } from "@/lib/inventoryStock";
import { spreadDiscount, type PricedLine } from "@/lib/kioskShop";
import { checkShopCoupon } from "@/lib/kioskShopCoupon";
import { refundOrderWallet, walletPaidRequestIds } from "@/lib/kioskOrderWallet";
import { recordWalletOnBill } from "@/lib/walletOnBill";

export const dynamic = "force-dynamic";

type KioskOrderRow = {
  id: string;
  cafe_id: string;
  booking_id: string;
  station_name: string;
  customer_name: string | null;
  customer_phone: string | null;
  items: PricedLine[];
  subtotal: number;
  discount: number;
  total: number;
  coupon_id: string | null;
  coupon_code: string | null;
  status: string;
  request_id: string | null;
  created_at: string;
  decided_at: string | null;
};

const ORDER_COLUMNS =
  "id, cafe_id, booking_id, station_name, customer_name, customer_phone, items, subtotal, discount, total, coupon_id, coupon_code, status, request_id, created_at, decided_at";

/**
 * GET /api/owner/kiosk-orders?cafeId=... - orders from the PCs: everything
 * waiting, and what was decided in the last two hours.
 */
export async function GET(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const cafeId = request.nextUrl.searchParams.get("cafeId") || "";
  if (!cafeId) return NextResponse.json({ error: "cafeId is required" }, { status: 400 });
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, cafeId);
  if (accessError) return accessError;

  const since = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const [pending, recent] = await Promise.all([
    supabase.from("kiosk_orders").select(ORDER_COLUMNS).eq("cafe_id", cafeId).eq("status", "pending").order("created_at"),
    supabase
      .from("kiosk_orders")
      .select(ORDER_COLUMNS)
      .eq("cafe_id", cafeId)
      .neq("status", "pending")
      .gte("decided_at", since)
      .order("decided_at", { ascending: false })
      .limit(10),
  ]);

  if (pending.error) {
    // Before the migration runs, say nothing rather than break the dashboard.
    return NextResponse.json({ pending: [], recent: [], unavailable: true });
  }

  // Which were paid from the wallet on the PC: staff must not charge them again.
  const all = [...(pending.data ?? []), ...(recent.data ?? [])] as KioskOrderRow[];
  const paid = await walletPaidRequestIds(supabase, cafeId, all.map((order) => order.request_id));
  const shape = (rows: KioskOrderRow[] | null) =>
    (rows ?? []).map(({ request_id, ...order }) => ({ ...order, paid_from_wallet: request_id ? paid.has(request_id) : false }));

  return NextResponse.json({
    pending: shape(pending.data as KioskOrderRow[] | null),
    recent: shape(recent.data as KioskOrderRow[] | null),
  });
}

/**
 * POST /api/owner/kiosk-orders  { orderId, decision: "accept" | "reject" }
 *
 * Accepting takes the stock and puts the items on the booking's bill as
 * booking_orders, the same rows staff add by hand, with any coupon discount
 * already taken off their totals.
 */
export async function POST(request: NextRequest) {
  const auth = await requireOwnerContext(request);
  if (auth.response) return auth.response;
  const { ownerId, supabase } = auth.context;

  const body = await request.json().catch(() => ({}));
  const orderId = String(body?.orderId || "");
  const decision = body?.decision === "accept" ? "accept" : body?.decision === "reject" ? "reject" : null;
  if (!orderId || !decision) {
    return NextResponse.json({ error: "orderId and decision are required" }, { status: 400 });
  }

  const { data: found, error: findError } = await supabase
    .from("kiosk_orders")
    .select(ORDER_COLUMNS)
    .eq("id", orderId)
    .maybeSingle();
  if (findError) return NextResponse.json({ error: findError.message }, { status: 500 });
  if (!found) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const order = found as KioskOrderRow;
  const accessError = await requireOwnerCafeAccess(supabase, ownerId, order.cafe_id);
  if (accessError) return accessError;
  if (order.status !== "pending") {
    return NextResponse.json({ error: `This order was already ${order.status}.` }, { status: 409 });
  }

  const now = new Date().toISOString();

  if (decision === "reject") {
    const { data, error } = await supabase
      .from("kiosk_orders")
      .update({ status: "rejected", decided_at: now, decided_by: ownerId })
      .eq("id", orderId)
      .eq("status", "pending")
      .select("id, status")
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Someone else already decided this order." }, { status: 409 });
    const refunded = await refundOrderWallet(
      supabase,
      order.cafe_id,
      order.request_id,
      `${order.station_name.toUpperCase()}: order not accepted by staff, refunded`
    );
    return NextResponse.json({ order: data, refunded });
  }

  // The booking must still be there to bill.
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, deleted_at, status")
    .eq("id", order.booking_id)
    .maybeSingle();
  if (!booking || booking.deleted_at || booking.status === "cancelled") {
    return NextResponse.json({ error: "That booking is gone, so there is no bill to add this to. Reject it." }, { status: 409 });
  }

  if (order.coupon_id && order.coupon_code && order.discount > 0) {
    const check = await checkShopCoupon(supabase, {
      cafeId: order.cafe_id,
      bookingId: order.booking_id,
      code: order.coupon_code,
      subtotal: order.subtotal,
      phone: order.customer_phone,
      excludeOrderId: order.id,
    });
    if (!check.ok) {
      return NextResponse.json(
        { error: `Coupon ${order.coupon_code} no longer works (${check.message}). Reject this, and the customer can order again.` },
        { status: 409 }
      );
    }
  }

  const lines = Array.isArray(order.items) ? order.items : [];
  if (lines.length === 0) return NextResponse.json({ error: "This order has no items." }, { status: 409 });

  // Claim it first, so two people pressing Accept cannot bill it twice.
  const { data: claimed } = await supabase
    .from("kiosk_orders")
    .update({ status: "accepted", decided_at: now, decided_by: ownerId })
    .eq("id", orderId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (!claimed) return NextResponse.json({ error: "Someone else already decided this order." }, { status: 409 });

  const unclaim = () =>
    supabase.from("kiosk_orders").update({ status: "pending", decided_at: null, decided_by: null }).eq("id", orderId);

  // Stock may have gone since the customer ordered.
  const { data: stockRows } = await supabase
    .from("inventory_items")
    .select("id, name, stock_quantity")
    .eq("cafe_id", order.cafe_id)
    .in("id", lines.map((line) => line.inventory_item_id));
  const stockById = new Map((stockRows ?? []).map((row) => [row.id as string, row]));
  for (const line of lines) {
    const left = Math.max(0, Math.floor(Number(stockById.get(line.inventory_item_id)?.stock_quantity) || 0));
    if (line.quantity > left) {
      await unclaim();
      return NextResponse.json(
        { error: `Only ${left} ${line.name} left in stock. Reject this, or update the stock first.` },
        { status: 409 }
      );
    }
  }

  const adjustments = lines.map((line) => ({ inventoryItemId: line.inventory_item_id, quantity: line.quantity }));
  try {
    await adjustInventoryStockBatch(supabase, adjustments, "deduct");
  } catch (error) {
    await unclaim();
    const message = error instanceof Error ? error.message : "Could not update stock";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const totals = spreadDiscount(lines, order.discount);
  const { error: insertError } = await supabase.from("booking_orders").insert(
    lines.map((line, index) => ({
      booking_id: order.booking_id,
      inventory_item_id: line.inventory_item_id,
      item_name: line.name,
      quantity: line.quantity,
      unit_price: line.unit_price,
      total_price: totals[index],
    }))
  );

  if (insertError) {
    await adjustInventoryStockBatch(supabase, adjustments, "restore").catch((e) =>
      console.error("Could not restore stock after a failed kiosk order:", e)
    );
    await unclaim();
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  if (order.coupon_id && order.discount > 0) {
    const { error: couponError } = await supabase.rpc("use_coupon", {
      p_coupon_id: order.coupon_id,
      p_booking_id: order.booking_id,
      p_user_phone: order.customer_phone,
      p_user_email: null,
      p_discount_applied: order.discount,
      p_extra_minutes: 0,
    });
    // The order is on the bill either way; a missed count only affects the
    // coupon's usage limit, so it is logged rather than undone.
    if (couponError) console.error("use_coupon failed for kiosk order", orderId, couponError.message);
  }

  // Paid from the wallet on the PC: on the bill, and already paid.
  const paidFromWallet = (await walletPaidRequestIds(supabase, order.cafe_id, [order.request_id])).size > 0;
  if (paidFromWallet) await recordWalletOnBill(supabase, order.booking_id, order.total);

  return NextResponse.json({ order: { id: orderId, status: "accepted" }, amountAdded: order.total, paidFromWallet });
}
