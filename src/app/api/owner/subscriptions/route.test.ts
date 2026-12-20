import { NextRequest } from 'next/server';
import { expect, it, vi } from 'vitest';
import { requireOwnerContext } from '@/lib/ownerAuth';
import { PATCH } from './route';

vi.mock('@/lib/ownerAuth', () => ({
  requireOwnerContext: vi.fn(),
  getOwnedCafeIdForRecord: vi.fn(async () => 'cafe'),
}));

async function patchTimer(active: boolean, matched: boolean) {
  const query = {
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: matched ? { id: 'pass' } : null }),
  };
  vi.mocked(requireOwnerContext).mockResolvedValue({
    context: { ownerId: 'owner', supabase: { from: () => query } },
  } as unknown as Awaited<ReturnType<typeof requireOwnerContext>>);
  const res = await PATCH(new NextRequest('https://example.test/api/owner/subscriptions', {
    method: 'PATCH',
    body: JSON.stringify({ id: 'pass', updates: { timer_active: active } }),
  }));
  return { query, res };
}

it('rejects stale timer starts using an active, unexpired database condition', async () => {
  const { query, res } = await patchTimer(true, false);
  expect(query.eq).toHaveBeenCalledWith('status', 'active');
  expect(query.gt).toHaveBeenCalledWith('expiry_date', expect.any(String));
  expect(res.status).toBe(409);
});

it('allows a valid start and lets the owner stop a timer after expiry', async () => {
  expect((await patchTimer(true, true)).res.status).toBe(200);
  const { res, query } = await patchTimer(false, false);
  expect(query.gt).not.toHaveBeenCalled();
  expect(res.status).toBe(200);
});
