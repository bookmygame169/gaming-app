import type { SupabaseClient } from '@supabase/supabase-js';
import { summariseWalletLedger, type WalletRow } from '@/lib/ledgerTotals';

// A screenful of activity cannot establish a balance. Page by the unique
// ledger key so the API row limit never silently drops older credits.
export async function readOwnerLedger(client: SupabaseClient, cafeId: string, phone?: string) {
  const rows: WalletRow[] = [];
  let after: string | undefined;
  const pageSize = 500;
  for (;;) {
    let query = client.from('wallet_ledger')
      .select('id, customer_phone, amount, created_at')
      .eq('cafe_id', cafeId)
      .order('id')
      .limit(pageSize);
    if (phone) query = query.eq('customer_phone', phone);
    if (after) query = query.gt('id', after);
    const { data, error } = await query;
    if (error) return { error, totals: null };
    rows.push(...data);
    if (data.length < pageSize) break;
    after = data[data.length - 1].id;
  }
  return { error: null, totals: summariseWalletLedger(rows) };
}

export async function readOwnerBalance(client: SupabaseClient, cafeId: string, phone: string) {
  const { error, totals } = await readOwnerLedger(client, cafeId, phone);
  if (error) return { error, balance: null };
  const row = totals.get(phone);
  return { error: null, balance: row ? row.toppedUp - row.spent : 0 };
}
