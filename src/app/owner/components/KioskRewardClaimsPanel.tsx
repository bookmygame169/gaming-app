'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Gift, X } from 'lucide-react';
import { ownerApi } from '../ownerApi';

type Claim = {
  id: string;
  stationName: string;
  customerName: string | null;
  rewardName: string;
  pointsCost: number;
  instruction: string;
  createdAt: string;
};

/**
 * Loyalty rewards customers claimed from their PC. Accepting spends their
 * points; then staff hand the reward over. Nothing shows when none wait.
 */
export function KioskRewardClaimsPanel({ cafeId }: { cafeId?: string | null }) {
  const [pending, setPending] = useState<Claim[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; good: boolean } | null>(null);

  const load = useCallback(async () => {
    if (!cafeId) return;
    try {
      const res = await fetch(`/api/owner/kiosk-reward-claims?cafeId=${encodeURIComponent(cafeId)}`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { pending?: Claim[] };
      setPending(data.pending ?? []);
    } catch {
      // Try again on the next tick.
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const decide = async (claim: Claim, decision: 'accept' | 'reject') => {
    setBusy(claim.id);
    setNotice(null);
    try {
      await ownerApi('/api/owner/kiosk-reward-claims', {
        method: 'POST',
        body: { claimId: claim.id, decision },
        fallbackMessage: 'Could not update the claim',
      });
      setPending((prev) => prev.filter((c) => c.id !== claim.id));
      if (decision === 'accept') {
        setNotice({ text: `${claim.stationName.toUpperCase()}: ${claim.instruction}`, good: true });
      }
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Could not update the claim', good: false });
      void load();
    } finally {
      setBusy(null);
    }
  };

  if (pending.length === 0 && !notice) return null;

  return (
    <section className="border border-[#f2f0ea]/10 bg-[#111113] p-4" style={{ borderLeft: '2px solid #d8ff3c' }}>
      <div className="mb-3 flex items-center gap-2">
        <Gift size={15} className="text-[#d8ff3c]" />
        <span className="font-mono text-[10.5px] tracking-[0.18em] text-[#d8ff3c]">
          {pending.length > 0 ? `${pending.length} REWARD${pending.length > 1 ? 'S' : ''} CLAIMED ON PCS` : 'REWARDS FROM PCS'}
        </span>
      </div>

      {notice && (
        <div className="mb-3 flex items-start justify-between gap-2 text-[12px]" style={{ color: notice.good ? '#d8ff3c' : '#ff5c2b' }}>
          <span>{notice.good ? `Points taken. Now: ${notice.text}` : notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X size={12} />
          </button>
        </div>
      )}

      <div className="space-y-2">
        {pending.map((claim) => (
          <div key={claim.id} className="border border-[#f2f0ea]/10 bg-black/20 p-3">
            <div className="text-[13px] font-bold text-[#f2f0ea]">
              {claim.stationName.toUpperCase()}
              {claim.customerName ? ` · ${claim.customerName}` : ''}
            </div>
            <div className="mt-1 text-[12px] text-[#f2f0ea]/75">
              {claim.rewardName} <span className="font-mono text-[#f2f0ea]/45">· {claim.pointsCost} pts</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#f2f0ea]/45">{claim.instruction}</div>
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy === claim.id}
                onClick={() => decide(claim, 'reject')}
                className="flex items-center gap-1 border border-[#f2f0ea]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#f2f0ea]/60 hover:text-[#ff5c2b] disabled:opacity-40"
              >
                <X size={12} /> Reject
              </button>
              <button
                type="button"
                disabled={busy === claim.id}
                onClick={() => decide(claim, 'accept')}
                className="flex items-center gap-1 bg-[#d8ff3c] px-3 py-1.5 text-[11px] font-bold text-[#0b0b0c] disabled:opacity-40"
              >
                <Check size={12} /> Accept
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
