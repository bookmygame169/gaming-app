'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ShoppingBag, X } from 'lucide-react';
import { ownerApi } from '../ownerApi';

type KioskOrderLine = { inventory_item_id: string; name: string; quantity: number; unit_price: number };

type KioskOrder = {
  id: string;
  station_name: string;
  customer_name: string | null;
  items: KioskOrderLine[];
  subtotal: number;
  discount: number;
  total: number;
  coupon_code: string | null;
  status: string;
  created_at: string;
  decided_at: string | null;
  /** Paid from the wallet on the PC: accepting puts it on the bill as paid. */
  paid_from_wallet?: boolean;
};

function minutesAgo(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  return minutes < 1 ? 'just now' : `${minutes} min ago`;
}

/**
 * Food and drink customers ordered from their PC's kiosk. Nothing reaches a
 * bill until it is accepted here. Renders nothing when no orders are waiting.
 */
export function KioskOrdersPanel({ cafeId, onAccepted }: { cafeId?: string | null; onAccepted?: () => void }) {
  const [pending, setPending] = useState<KioskOrder[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!cafeId) return;
    try {
      const res = await fetch(`/api/owner/kiosk-orders?cafeId=${encodeURIComponent(cafeId)}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { pending?: KioskOrder[] };
      const next = data.pending ?? [];

      // A short beep for an order not seen before, so the counter notices.
      const fresh = next.some((order) => !seen.current.has(order.id));
      if (fresh && seen.current.size > 0) beep();
      next.forEach((order) => seen.current.add(order.id));
      if (seen.current.size === 0) seen.current.add('__loaded__');

      setPending(next);
      setNow(Date.now());
    } catch {
      // Offline for a moment: try again on the next tick.
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const decide = async (order: KioskOrder, decision: 'accept' | 'reject') => {
    setBusy(order.id);
    setError(null);
    try {
      await ownerApi('/api/owner/kiosk-orders', {
        method: 'POST',
        body: { orderId: order.id, decision },
        fallbackMessage: 'Could not update the order',
      });
      setPending((prev) => prev.filter((o) => o.id !== order.id));
      if (decision === 'accept') onAccepted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the order');
      void load();
    } finally {
      setBusy(null);
    }
  };

  if (pending.length === 0) return null;

  return (
    <section className="border border-[#d8ff3c]/30 bg-[#111113] p-4" style={{ borderLeft: '2px solid #d8ff3c' }}>
      <div className="mb-3 flex items-center gap-2">
        <ShoppingBag size={15} className="text-[#d8ff3c]" />
        <span className="font-mono text-[10.5px] tracking-[0.18em] text-[#d8ff3c]">
          {pending.length} ORDER{pending.length > 1 ? 'S' : ''} FROM PCS
        </span>
      </div>

      {error && <p className="mb-3 text-[12px] text-[#ff5c2b]">{error}</p>}

      <div className="space-y-3">
        {pending.map((order) => (
          <div key={order.id} className="border border-[#f2f0ea]/10 bg-black/20 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-bold text-[#f2f0ea]">
                {order.station_name.toUpperCase()}
                {order.customer_name ? ` · ${order.customer_name}` : ''}
              </span>
              <span className="font-mono text-[10px] text-[#f2f0ea]/40">{minutesAgo(order.created_at, now)}</span>
            </div>
            <ul className="mt-2 space-y-0.5 text-[12px] text-[#f2f0ea]/75">
              {order.items.map((line) => (
                <li key={line.inventory_item_id} className="flex justify-between">
                  <span>
                    {line.quantity} × {line.name}
                  </span>
                  <span className="font-mono">₹{line.unit_price * line.quantity}</span>
                </li>
              ))}
            </ul>
            {order.discount > 0 && (
              <div className="mt-1 flex justify-between text-[12px] text-[#d8ff3c]">
                <span>Coupon {order.coupon_code}</span>
                <span className="font-mono">−₹{order.discount}</span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-[#f2f0ea]/10 pt-2">
              {order.paid_from_wallet ? (
                <span className="text-[12px] text-[#d8ff3c]">
                  Paid from wallet <span className="font-mono font-bold">₹{order.total}</span>
                  <span className="block text-[10.5px] text-[#f2f0ea]/45">Nothing to collect. Reject refunds it.</span>
                </span>
              ) : (
                <span className="text-[12px] text-[#f2f0ea]/50">
                  Add to bill <span className="font-mono font-bold text-[#f2f0ea]">₹{order.total}</span>
                </span>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => decide(order, 'reject')}
                  className="flex items-center gap-1 border border-[#f2f0ea]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#f2f0ea]/60 hover:text-[#ff5c2b] disabled:opacity-40"
                >
                  <X size={12} /> Reject
                </button>
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => decide(order, 'accept')}
                  className="flex items-center gap-1 bg-[#d8ff3c] px-3 py-1.5 text-[11px] font-bold text-[#0b0b0c] disabled:opacity-40"
                >
                  <Check size={12} /> Accept
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function beep() {
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    osc.onended = () => void ctx.close();
  } catch {
    // No sound is fine.
  }
}
