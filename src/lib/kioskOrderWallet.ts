import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Food ordered from a PC and paid from the wallet.
 *
 * The wallet ledger is the record: a spend keyed by the order's request id
 * means "paid from the wallet", and a refund keyed after it gives it back.
 * The unique key on the ledger makes both safe to repeat: a double tap, a
 * retry, or staff and customer cancelling at once all end in one spend and
 * at most one refund.
 */
export function orderWalletKey(requestId: string): string {
  return `kiosk-order:${requestId}`;
}

/** Of these orders, which were paid from the wallet and not given back. */
export async function walletPaidRequestIds(
  supabase: SupabaseClient,
  cafeId: string,
  requestIds: (string | null | undefined)[]
): Promise<Set<string>> {
  const ids = requestIds.filter((id): id is string => typeof id === "string" && id.length > 0);
  if (ids.length === 0) return new Set();
  const keys = ids.flatMap((id) => [orderWalletKey(id), `${orderWalletKey(id)}:refund`]);
  const { data, error } = await supabase
    .from("wallet_ledger")
    .select("idempotency_key")
    .eq("cafe_id", cafeId)
    .in("idempotency_key", keys);
  if (error || !data) return new Set();
  const seen = new Set(data.map((row) => row.idempotency_key as string));
  return new Set(ids.filter((id) => seen.has(orderWalletKey(id)) && !seen.has(`${orderWalletKey(id)}:refund`)));
}

/**
 * Gives back what an order took from the wallet, if it took anything.
 * Returns the rupees refunded now (0 when there was nothing to give back,
 * or it was already given back).
 */
export async function refundOrderWallet(
  supabase: SupabaseClient,
  cafeId: string,
  requestId: string | null | undefined,
  note: string
): Promise<number> {
  if (!requestId) return 0;
  const key = orderWalletKey(requestId);
  const { data: spend } = await supabase
    .from("wallet_ledger")
    .select("customer_phone, amount, booking_id")
    .eq("cafe_id", cafeId)
    .eq("idempotency_key", key)
    .maybeSingle();
  if (!spend) return 0;
  const amount = Math.abs(Number(spend.amount) || 0);
  if (amount === 0) return 0;
  const { error } = await supabase.from("wallet_ledger").insert({
    cafe_id: cafeId,
    customer_phone: spend.customer_phone,
    amount,
    reason: "refund",
    booking_id: spend.booking_id,
    idempotency_key: `${key}:refund`,
    payment_mode: "wallet",
    note,
  });
  if (error) {
    if (error.code === "23505") return 0;
    console.error(`Kiosk order NOT refunded (${key}):`, error.message);
    return 0;
  }
  return amount;
}
