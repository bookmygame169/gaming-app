'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type PlayRequest = {
    id: string;
    stationName: string;
    customerName: string;
    customerPhone: string;
    requestType: 'hourly' | 'membership' | 'day_pass' | 'extend';
    durationMinutes: number | null;
    amount: number;
    paymentMethod: 'online' | 'counter';
    createdAt: string;
    planName: string | null;
    planHours: number | null;
};

/**
 * How often the queue refreshes.
 *
 * Faster than the dashboard summary's twenty seconds: somebody is sitting at a
 * locked PC waiting, and a request already answered on another device should
 * stop being offered.
 */
const POLL_MS = 8000;

export const PLAY_REQUEST_TYPE_LABEL: Record<PlayRequest['requestType'], string> = {
    hourly: 'By the hour',
    membership: 'Membership',
    day_pass: 'Day pass',
    extend: 'More time',
};

export function waitedFor(iso: string): string {
    const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (seconds < 60) return `${seconds}s`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function whatTheyAskedFor(request: PlayRequest): string {
    if (request.requestType === 'hourly' || request.requestType === 'extend') {
        const minutes = request.durationMinutes || 0;
        return minutes % 60 === 0 ? `${minutes / 60} hour${minutes === 60 ? '' : 's'}` : `${minutes} minutes`;
    }

    return request.planName || PLAY_REQUEST_TYPE_LABEL[request.requestType];
}

/**
 * The customers sitting at a locked PC asking to be let on, and the way to
 * answer them.
 *
 * Shared by the Stations page and the notification bell so both show the same
 * queue and an answer given in one disappears from the other on the next poll.
 */
export function usePlayRequests(cafeId: string | null | undefined, onApproved?: () => void) {
    const [requests, setRequests] = useState<PlayRequest[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [migrationMissing, setMigrationMissing] = useState(false);

    // So "waited 3 min" moves on its own rather than only when the list reloads.
    const [, forceTick] = useState(0);

    const inFlight = useRef(false);
    const approvedRef = useRef(onApproved);
    // Kept current after each render, not during it: writing a ref while
    // rendering is unsafe if React renders and then discards the result.
    useEffect(() => {
        approvedRef.current = onApproved;
    });

    const load = useCallback(async () => {
        if (!cafeId || inFlight.current) return;
        inFlight.current = true;

        try {
            const res = await fetch(`/api/owner/play-requests?cafeId=${encodeURIComponent(cafeId)}`, {
                credentials: 'include',
            });
            const data = await res.json().catch(() => ({}));

            if (res.ok) {
                setRequests(data.requests || []);
                setMigrationMissing(Boolean(data.migrationMissing));
            }
        } catch {
            // Leaves the last known queue on screen. An owner acting on a stale
            // list is told so by the server when they tap.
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

    useEffect(() => {
        const timer = setInterval(() => forceTick((n) => n + 1), 15000);
        return () => clearInterval(timer);
    }, []);

    const answer = useCallback(
        async (request: PlayRequest, action: 'approve' | 'decline'): Promise<boolean> => {
            if (!cafeId) return false;

            // More time for somebody already playing is answered elsewhere: it
            // lengthens the booking they are in rather than starting a new one,
            // and never unlocks anything.
            const endpoint =
                request.requestType === 'extend'
                    ? '/api/owner/play-requests/extend'
                    : '/api/owner/play-requests';

            setBusyId(request.id);
            setError(null);

            try {
                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ cafeId, requestId: request.id, action }),
                });

                const data = await res.json().catch(() => ({}));

                if (!res.ok) {
                    setError(data.error || 'Could not answer that request.');
                    await load();
                    return false;
                }

                // Taken off the list immediately. Approving takes a moment to
                // reach the PC, and a row that stays put reads as a tap that did
                // nothing.
                setRequests((current) => current.filter((row) => row.id !== request.id));

                if (action === 'approve') approvedRef.current?.();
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

    return { requests, busyId, error, migrationMissing, answer, reload: load };
}
