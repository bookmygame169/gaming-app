import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readOwnerBalance, readOwnerLedger } from './ledger';

const phone = '9000000000';
const entries = Array.from({ length: 1051 }, (_, i) => ({
  id: String(i).padStart(5, '0'), cafe_id: 'a', customer_phone: phone,
  amount: i === 0 ? 2000 : -1,
}));

// Simulate PostgREST page limits and filters without writing wallet data.
function client(failAfterFirst = false) {
  const ledger = [
    ...entries,
    { ...entries[0], id: '11000', cafe_id: 'b' },
    { ...entries[0], id: '11001', customer_phone: '9000000001' },
  ];
  return {
    from() {
      let rows = ledger;
      let limit = 0;
      let after = '';
      return {
        select() { return this; },
        eq(key: 'cafe_id' | 'customer_phone', value: string) {
          rows = rows.filter(row => row[key] === value);
          return this;
        },
        order() { return this; },
        limit(n: number) { limit = n; return this; },
        gt(_key: string, id: string) { after = id; return this; },
        then(resolve: (result: unknown) => void) {
          if (failAfterFirst && after) resolve({ data: null, error: { message: 'read failed' } });
          else resolve({ data: rows.filter(row => row.id > after).slice(0, limit), error: null });
        },
      };
    },
  } as unknown as SupabaseClient;
}

describe('owner wallet balances', () => {
  it('includes credits beyond the latest 50 transactions and multiple pages', async () => {
    expect(await readOwnerBalance(client(), 'a', phone)).toEqual({ balance: 950, error: null });
  });
  it('keeps customers and cafés separate', async () => {
    const { totals } = await readOwnerLedger(client(), 'a');
    expect(totals?.size).toBe(2);
    expect(totals?.get(phone)).toMatchObject({ toppedUp: 2000, spent: 1050 });
    expect((await readOwnerBalance(client(), 'b', phone)).balance).toBe(2000);
    expect((await readOwnerBalance(client(), 'c', phone)).balance).toBe(0);
  });
  it('does not present a partial balance if a later page fails', async () => {
    expect(await readOwnerBalance(client(true), 'a', phone)).toEqual({ balance: null, error: { message: 'read failed' } });
  });
});
