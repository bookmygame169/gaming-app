'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** A customer's UPI booking waiting for the owner to say whether the money came. */
export type PendingPayment = {
    id: string;
    bookingId: string;
    shortId: string;
    amount: number;
    expectedAmount: number;
    amountMatches: boolean;
    reference: string | null;
    createdAt: string;
    customerName: string | null;
    customerPhone: string | null;
    bookingDate: string | null;
    startTime: string | null;
};

/** Same pace as the play requests: a customer is waiting to hear back. */
const POLL_MS = 15000;

/**
 * Online bookings paid by UPI and waiting for the café to check the money
 * arrived, with the way to confirm or decline each.
 *
 * Reads and answers through /api/owner/payments - the same route as the
 * Payments tab - so confirming here does exactly what confirming there does:
 * the booking turns confirmed (and its machine unlocks), or it is cancelled.
 */
export function usePendingPayments(cafeId: string | null | undefined, onConfirmed?: () => void) {
    const [payments, setPayments] = useState<PendingPayment[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const inFlight = useRef(false);
    const confirmedRef = useRef(onConfirmed);
    useEffect(() => {
        confirmedRef.current = onConfirmed;
    });

    const load = useCallback(async () => {
        if (!cafeId || inFlight.current) return;
        inFlight.current = true;

        try {
            const res = await fetch(`/api/owner/payments?cafeId=${encodeURIComponent(cafeId)}`, {
                credentials: 'include',
            });
            const data = await res.json().catch(() => ({}));

            if (res.ok && Array.isArray(data.claims)) {
                setPayments(
                    (data.claims as (PendingPayment & { status: string; amount: number | string })[])
                        .filter((claim) => claim.status === 'claimed')
                        .map((claim) => ({ ...claim, amount: Number(claim.amount) || 0 }))
                );
            }
        } catch {
            // Keeps the last list on screen; the server says so if it is stale.
        } finally {
            inFlight.current = false;
        }
    }, [cafeId]);

    useEffect(() => {
        if (!cafeId) return;

        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
        void load();
        const timer = setInterval(load, POLL_MS);
        return () => clearInterval(timer);
    }, [cafeId, load]);

    const answer = useCallback(
        async (payment: PendingPayment, action: 'verify' | 'reject'): Promise<boolean> => {
            if (!cafeId) return false;

            setBusyId(payment.id);
            setError(null);

            try {
                const res = await fetch('/api/owner/payments', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ cafeId, claimId: payment.id, action }),
                });
                const data = await res.json().catch(() => ({}));

                if (!res.ok) {
                    setError(data.error || 'Could not answer that booking.');
                    await load();
                    return false;
                }

                setPayments((current) => current.filter((row) => row.id !== payment.id));
                // Either way the booking changed, so the dashboard reloads.
                confirmedRef.current?.();
                return true;
            } catch {
                setError('Could not reach the server. Try again.');
                return false;
            } finally {
                setBusyId(null);
            }
        },
        [cafeId, load]
    );

    return { payments, busyId, error, answer, reload: load };
}
