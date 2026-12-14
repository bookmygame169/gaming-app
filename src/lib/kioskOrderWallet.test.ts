import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { orderWalletKey, refundOrderWallet, walletPaidRequestIds } from "./kioskOrderWallet";

/** Just enough of the Supabase client for the wallet ledger. */
function fakeLedger(rows: { idempotency_key: string; customer_phone?: string; amount?: number; booking_id?: string }[]) {
  const inserted: Record<string, unknown>[] = [];
  const client = {
    from: () => ({
      select: () => {
        const filters: Record<string, unknown> = {};
        const q = {
          eq: (col: string, val: unknown) => ((filters[col] = val), q),
          in: async (_col: string, keys: string[]) => ({ data: rows.filter((r) => keys.includes(r.idempotency_key)), error: null }),
          maybeSingle: async () => ({ data: rows.find((r) => r.idempotency_key === filters.idempotency_key) ?? null, error: null }),
        };
        return q;
      },
      insert: async (row: Record<string, unknown>) => {
        if (rows.some((r) => r.idempotency_key === row.idempotency_key)) return { error: { code: "23505", message: "dup" } };
        rows.push(row as (typeof rows)[number]);
        inserted.push(row);
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;
  return { client, inserted };
}

describe("food paid from the wallet", () => {
  it("knows which orders are paid and not refunded", async () => {
    const { client } = fakeLedger([
      { idempotency_key: orderWalletKey("aaaaaaaa") },
      { idempotency_key: orderWalletKey("bbbbbbbb") },
      { idempotency_key: `${orderWalletKey("bbbbbbbb")}:refund` },
    ]);
    const paid = await walletPaidRequestIds(client, "cafe", ["aaaaaaaa", "bbbbbbbb", "cccccccc", null]);
    expect([...paid]).toEqual(["aaaaaaaa"]);
  });

  it("refunds once, the same amount, and only what was paid", async () => {
    const { client, inserted } = fakeLedger([
      { idempotency_key: orderWalletKey("aaaaaaaa"), customer_phone: "9999999999", amount: -130, booking_id: "b1" },
    ]);
    expect(await refundOrderWallet(client, "cafe", "aaaaaaaa", "cancelled")).toBe(130);
    expect(await refundOrderWallet(client, "cafe", "aaaaaaaa", "cancelled again")).toBe(0);
    expect(await refundOrderWallet(client, "cafe", "nevrpaid", "on the bill")).toBe(0);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ amount: 130, reason: "refund", booking_id: "b1", customer_phone: "9999999999" });
  });
});
