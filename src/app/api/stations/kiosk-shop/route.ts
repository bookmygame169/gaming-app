import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { readStationIdentity, requireKnownStation, requireStationToken } from "@/lib/stationAgentAuth";
import { findLiveBookingForStation } from "@/lib/stationLiveSession";
import { enforceRateLimit } from "@/lib/ratelimit";
import { isSellable, normalizeCart, priceCart, rupees, shopCategoryName, type StockRow } from "@/lib/kioskShop";
import { cleanCoverUrl } from "@/lib/kioskState";
import { checkShopCoupon } from "@/lib/kioskShopCoupon";
import { firstNameOf } from "@/lib/kioskState";
import { orderWalletKey, refundOrderWallet, walletPaidRequestIds } from "@/lib/kioskOrderWallet";
import { getWalletBalance, isMissingWalletTable } from "@/lib/wallet";
import { checkWalletPin } from "@/lib/walletPin";
import { phoneKey } from "@/lib/phone";
import { noStoreJson } from "@/lib/noStoreJson";

export const dynamic = "force-dynamic";

/**
 * POST /api/stations/kiosk-shop - the food and drink shop on a PC's kiosk.
 *
 * Body: { cafeId, stationName, bookingId, action, ... } with the station's own token.
 *   menu   - what is for sale, and this visit's orders.
 *   quote  - { items, couponCode? } the price of a cart, worked out here.
 *   order  - { items, couponCode?, requestId, expectedTotal } asks staff for it.
 *   cancel - { orderId } withdraws an order staff have not accepted yet.
 *
 * An order is only a request: staff accept it in the dashboard, and only then
 * does it reach the bill and come out of stock. Orders belong to the booking
 * live on this PC; with none (a membership-only session, say), the shop
 * shows but sends people to the counter.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const identity = readStationIdentity(body);
    const unauthorized = requireStationToken(request, identity?.cafeId, identity?.stationName);
    if (unauthorized) return unauthorized;
    if (!identity) return noStoreJson({ error: "cafeId and stationName are required" }, 400);

    const supabase = getSupabaseAdmin();
    const unknown = await requireKnownStation(supabase, identity);
    if (unknown) return unknown;

    const action = String(body?.action || "");
    const booking = await findLiveBookingForStation(supabase, identity.cafeId, identity.stationName);

    if (body.bookingId !== (booking?.id ?? null)) {
      return noStoreJson({ error: "Session changed. Reopen the shop after the screen refreshes." }, 409);
    }

    const loadStock = async (): Promise<StockRow[]> => {
      const { data, error } = await supabase
        .from("inventory_items")
        .select("id, name, category, price, stock_quantity, is_available, image_url")
        .eq("cafe_id", identity.cafeId)
        .order("name", { ascending: true });
      if (error) throw new Error(error.message);
      return (data ?? []) as StockRow[];
    };

    const phone = phoneKey(booking?.customerPhone);
    const walletBalance = async () => (booking && phone ? await getWalletBalance(supabase, identity.cafeId, phone) : null);

    if (action === "menu") {
      const stock = await loadStock();
      const rows = booking
        ? (
            await supabase
              .from("kiosk_orders")
              .select("id, items, total, discount, coupon_code, status, created_at, request_id")
              .eq("booking_id", booking.id)
              .order("created_at", { ascending: false })
              .limit(10)
          ).data ?? []
        : [];
      const paid = await walletPaidRequestIds(supabase, identity.cafeId, rows.map((row) => row.request_id as string | null));
      const orders = rows.map(({ request_id, ...order }) => ({ ...order, paidFromWallet: paid.has(request_id as string) }));

      return noStoreJson({
        // Null when there is no wallet to pay from: the order goes on the bill.
        walletBalance: await walletBalance(),
        canOrder: !!booking,
        items: stock.filter(isSellable).map((row) => ({
          id: row.id,
          name: row.name,
          category: shopCategoryName(row.category),
          price: rupees(row.price),
          // Only "a few left" matters to a customer; the exact count is the café's.
          lowStock: Number(row.stock_quantity) <= 3,
          imageUrl: cleanCoverUrl(row.image_url),
        })),
        orders,
      });
    }

    if (action === "quote" || action === "order") {
      if (!booking) {
        return noStoreJson({ error: "Orders from this PC need a booking on it. Please order at the counter." }, 409);
      }

      const cart = normalizeCart(body?.items);
      if (!cart) return noStoreJson({ error: "Your cart is empty." }, 400);

      const priced = priceCart(cart, await loadStock());
      if ("error" in priced) return noStoreJson({ error: priced.error }, 409);

      const couponCode = typeof body?.couponCode === "string" ? body.couponCode.trim() : "";
      let coupon: Awaited<ReturnType<typeof checkShopCoupon>> | null = null;
      if (couponCode) {
        // Codes can be guessed; this keeps a PC from being used to try them all.
        const limited = await enforceRateLimit(request, null, 20, 10 * 60 * 1000);
        if (limited) return limited;
        coupon = await checkShopCoupon(supabase, {
          cafeId: identity.cafeId,
          bookingId: booking.id,
          code: couponCode,
          subtotal: priced.subtotal,
          phone: booking.customerPhone,
        });
      }

      const discount = coupon?.ok ? coupon.discount : 0;
      const quote = {
        lines: priced.lines,
        subtotal: priced.subtotal,
        discount,
        total: priced.subtotal - discount,
        coupon: coupon ? (coupon.ok ? { code: coupon.code, ok: true } : { code: coupon.code, ok: false, message: coupon.message }) : null,
      };

      if (action === "quote") return noStoreJson(quote);

      // Ordering with a code that does not work would surprise the customer
      // with a bigger bill than they meant to agree to.
      if (coupon && !coupon.ok) return noStoreJson({ error: coupon.message, quote }, 409);

      if (body.expectedTotal !== quote.total) {
        return noStoreJson({ error: "Price changed. Review the updated total before paying." }, 409);
      }

      const requestId = String(body?.requestId || "").trim();
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(requestId)) return noStoreJson({ error: "requestId is required" }, 400);

      const { data: existing } = await supabase
        .from("kiosk_orders")
        .select("id, status, total")
        .eq("cafe_id", identity.cafeId)
        .eq("booking_id", booking.id)
        .eq("request_id", requestId)
        .maybeSingle();
      if (existing) {
        const paid = await walletPaidRequestIds(supabase, identity.cafeId, [requestId]);
        return noStoreJson({ order: { ...existing, paidFromWallet: paid.has(requestId) }, walletBalance: await walletBalance() });
      }

      // A cap on orders waiting at once, so a stuck button or a bored player
      // cannot bury the counter in requests.
      const { count: waiting } = await supabase
        .from("kiosk_orders")
        .select("id", { count: "exact", head: true })
        .eq("booking_id", booking.id)
        .eq("status", "pending");
      if ((waiting ?? 0) >= 3) {
        return noStoreJson({ error: "You have 3 orders waiting already. Staff will be with you shortly." }, 429);
      }

      // Paying from the wallet: take it first, keyed by the order, so a
      // double tap or a retry is one payment. The ledger refuses a spend the
      // balance cannot cover.
      const payWithWallet = body?.payWith === "wallet" && quote.total > 0;
      if (payWithWallet) {
        if (!phone) {
          return noStoreJson({ error: "This session has no phone number, so there is no wallet to pay from. Put it on your bill." }, 409);
        }
        const pin = await checkWalletPin(supabase, identity.cafeId, phone, body);
        if (!pin.ok) return noStoreJson({ error: pin.error, pin: pin.pin }, pin.status);
        const { error: spendError } = await supabase.from("wallet_ledger").insert({
          cafe_id: identity.cafeId,
          customer_phone: phone,
          amount: -quote.total,
          reason: "spend",
          booking_id: booking.id,
          idempotency_key: orderWalletKey(requestId),
          payment_mode: "wallet",
          note: `${identity.stationName.toUpperCase()}: food and drinks from the PC`,
        });
        if (spendError) {
          // A matching debit can still be pending or refunded. Never use it
          // as proof of payment for a new order.
          if (spendError.code === "23505") {
            return noStoreJson({ error: "Payment already attempted. Check your orders and wallet or ask staff." }, 409);
          }
          if (spendError.code === "23514" || /balance is only/i.test(spendError.message)) {
            return noStoreJson(
              { error: `Not enough in your wallet for ₹${quote.total}. Put it on your bill instead, or top up first.`, walletBalance: await walletBalance() },
              402
            );
          }
          if (isMissingWalletTable(spendError.message)) return noStoreJson({ error: "Wallet payments are not set up at this café." }, 503);
          console.error("Kiosk order wallet spend failed:", spendError.message);
          return noStoreJson({ error: "Could not take the payment. Nothing was charged." }, 500);
        }
      }

      const { data: order, error } = await supabase
        .from("kiosk_orders")
        .insert({
          cafe_id: identity.cafeId,
          booking_id: booking.id,
          station_name: identity.stationName,
          customer_name: firstNameOf(booking.customerName),
          customer_phone: booking.customerPhone,
          items: priced.lines,
          subtotal: priced.subtotal,
          discount,
          total: quote.total,
          coupon_id: coupon?.ok ? coupon.couponId : null,
          coupon_code: coupon?.ok ? coupon.code : null,
          request_id: requestId,
        })
        .select("id, status, total")
        .single();

      if (error) {
        // Two taps racing on the same requestId: the other one won.
        if (error.code === "23505") {
          return noStoreJson({ error: "Order already submitted. Check your orders before retrying." }, 409);
        }
        console.error("Could not save kiosk order:", error.message);
        const refunded = payWithWallet
          ? await refundOrderWallet(supabase, identity.cafeId, requestId, `${identity.stationName.toUpperCase()}: order could not be sent, refunded`)
          : 0;
        if (payWithWallet && refunded === 0) {
          return noStoreJson(
            { error: `Could not send your order. ₹${quote.total} was taken from your wallet. Please ask staff to give it back.` },
            500
          );
        }
        return noStoreJson(
          {
            error: `Could not send your order. Please ask at the counter.${payWithWallet ? " Your wallet was not charged." : ""}`,
            refunded: payWithWallet,
          },
          500
        );
      }

      return noStoreJson({ order: { ...order, paidFromWallet: payWithWallet }, walletBalance: await walletBalance() });
    }

    if (action === "cancel") {
      if (!booking) return noStoreJson({ error: "No booking on this PC." }, 409);
      const orderId = String(body?.orderId || "");
      const { data, error } = await supabase
        .from("kiosk_orders")
        .update({ status: "cancelled", decided_at: new Date().toISOString() })
        .eq("id", orderId)
        .eq("booking_id", booking.id)
        .eq("station_name", identity.stationName)
        .eq("status", "pending")
        .select("id, status, request_id")
        .maybeSingle();
      if (error) return noStoreJson({ error: "Could not cancel. Please ask at the counter." }, 500);
      if (!data) return noStoreJson({ error: "Staff have already picked this order up." }, 409);
      const refunded = await refundOrderWallet(
        supabase,
        identity.cafeId,
        data.request_id as string | null,
        `${identity.stationName.toUpperCase()}: order cancelled on the PC, refunded`
      );
      return noStoreJson({ order: { id: data.id, status: data.status }, refunded, walletBalance: await walletBalance() });
    }

    return noStoreJson({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("Kiosk shop error:", err);
    return noStoreJson({ error: "Something went wrong. Check your orders and wallet, or ask staff, before trying again." }, 500);
  }
}
