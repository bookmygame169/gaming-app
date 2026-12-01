'use client';

import { useEffect, useRef, useState } from 'react';
import { Bell, Check, X, Clock, IndianRupee, ChevronRight } from 'lucide-react';
import {
    PLAY_REQUEST_TYPE_LABEL,
    waitedFor,
    whatTheyAskedFor,
    type usePlayRequests,
} from '../hooks/usePlayRequests';
import type { usePendingPayments } from '../hooks/usePendingPayments';
import { PhoneAlertsToggle } from './PhoneAlertsToggle';

type Props = {
    /**
     * The waiting queue, from usePlayRequests in the layout. Passed in rather
     * than fetched here because the page holds two bells - one in the desktop
     * header, one in the phone header, one of them hidden - and each fetching
     * its own copy doubled the polling.
     */
    queue: ReturnType<typeof usePlayRequests>;
    /** Online UPI bookings waiting for the café to confirm the money came. */
    bookings: ReturnType<typeof usePendingPayments>;
    onOpenPayments: () => void;
    /** For the "alert me on this phone" switch at the bottom of the panel. */
    cafeId?: string | null;
    /** Smaller button for the phone header. */
    compact?: boolean;
};

/**
 * The header bell, and what it opens.
 *
 * It used to go straight to the Payments tab. Now it opens a panel listing
 * every customer waiting at a locked PC, each with Approve and Decline right
 * there - so the owner can answer from whatever page they are on, without
 * finding the request on the dashboard first. Waiting payments stay one tap
 * away at the bottom.
 *
 * Online bookings paid by UPI are listed too, each with Confirm and Decline:
 * confirming turns the booking confirmed, declining cancels it - the same as
 * the Payments tab, which stays one tap away at the bottom.
 *
 * The badge counts both, so it means "something is waiting on you".
 */
export function NotificationBell({ queue, bookings, onOpenPayments, cafeId, compact }: Props) {
    const { requests, busyId, error, answer } = queue;
    const payments = bookings.payments;
    const seenKeys = [...requests.map((request) => request.id), ...payments.map((payment) => payment.id)];
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);

    // A request the owner has not looked at yet keeps the badge pulsing.
    // Everything on screen counts as seen once the panel is opened or closed.
    const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
    const fresh = !open && seenKeys.some((key) => !seen.has(key));

    const toggle = (next: boolean) => {
        setSeen(new Set([...seen, ...seenKeys]));
        setOpen(next);
    };

    useEffect(() => {
        if (!open) return;

        const onPointer = (event: MouseEvent) => {
            if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };

        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const count = requests.length + payments.length;
    const size = compact ? 'h-9 w-9' : 'h-[38px] w-[38px]';

    return (
        <div ref={root} className="relative">
            <button
                type="button"
                onClick={() => toggle(!open)}
                title="Notifications"
                aria-label={count > 0 ? `${count} waiting` : 'Notifications'}
                aria-expanded={open}
                className={`relative flex ${size} items-center justify-center border border-[#f2f0ea]/[0.14] text-[#f2f0ea]/50 transition-colors hover:border-[#f2f0ea]/35 hover:text-[#f2f0ea] ${
                    open ? 'border-[#f2f0ea]/35 text-[#f2f0ea]' : ''
                }`}
            >
                <Bell size={compact ? 15 : 17} />
                {count > 0 && (
                    <span
                        className={`absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center bg-[#ff5c2b] px-1 font-mono text-[9.5px] font-semibold text-[#0b0b0c] ${
                            fresh ? 'animate-pulse' : ''
                        }`}
                    >
                        {count}
                    </span>
                )}
            </button>

            {open && (
                <div
                    className="fixed inset-x-3 top-[64px] z-50 border border-[#f2f0ea]/[0.14] bg-[#111113] shadow-[0_24px_60px_rgba(0,0,0,.55)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[400px]"
                    role="dialog"
                    aria-label="Notifications"
                >
                    <div className="flex items-center justify-between border-b border-[#f2f0ea]/10 px-4 py-3">
                        <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#f2f0ea]/60">
                            WAITING ON YOU
                        </span>
                        <button
                            type="button"
                            onClick={() => toggle(false)}
                            aria-label="Close"
                            className="text-[#f2f0ea]/40 transition-colors hover:text-[#f2f0ea]"
                        >
                            <X size={15} />
                        </button>
                    </div>

                    {(error || bookings.error) && (
                        <p className="border-b border-[#ff5c2b]/20 bg-[#ff5c2b]/10 px-4 py-2 text-[11px] font-semibold text-[#ff5c2b]">
                            {error || bookings.error}
                        </p>
                    )}

                    <div className="max-h-[65vh] overflow-y-auto">
                        {count === 0 && (
                            <p className="px-4 py-6 text-center text-[12px] text-[#f2f0ea]/40">
                                Nothing waiting. New bookings and PC requests show up here.
                            </p>
                        )}

                        {payments.length > 0 && (
                            <p className="bg-[#f2f0ea]/[0.03] px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#f2f0ea]/45">
                                NEW BOOKINGS · CHECK THE UPI PAYMENT
                            </p>
                        )}

                        {payments.map((payment) => {
                            const busy = bookings.busyId === payment.id;

                            return (
                                <div key={payment.id} className="border-b border-[#f2f0ea]/[0.07] px-4 py-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="min-w-0 truncate text-sm font-bold text-[#f2f0ea]">
                                            {payment.customerName || 'Customer'}
                                        </span>
                                        <span className="shrink-0 text-base font-black text-[#f2f0ea]">
                                            ₹{payment.amount.toLocaleString('en-IN')}
                                        </span>
                                    </div>

                                    <p className="mt-1 text-[11.5px] font-semibold text-[#f2f0ea]/70">
                                        {bookingWhen(payment.bookingDate, payment.startTime)}
                                        <span className="font-mono text-[#f2f0ea]/40"> · REF {payment.shortId}</span>
                                    </p>

                                    <p className="mt-1 text-[11px] text-[#f2f0ea]/45">
                                        {payment.customerPhone ? `${payment.customerPhone} · ` : ''}
                                        waited {waitedFor(payment.createdAt)}
                                    </p>

                                    {!payment.amountMatches && payment.expectedAmount > 0 && (
                                        <p className="mt-1 text-[11px] font-semibold text-[#ff5c2b]">
                                            Booking total is ₹{payment.expectedAmount.toLocaleString('en-IN')} - check the amount.
                                        </p>
                                    )}

                                    <p className="mt-1.5 text-[11px] text-[#f2f0ea]/40">
                                        Check your UPI app for ₹{payment.amount.toLocaleString('en-IN')} first.
                                    </p>

                                    <div className="mt-3 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (window.confirm(`Decline ${payment.customerName || 'this'} booking? It will be cancelled.`)) {
                                                    void bookings.answer(payment, 'reject');
                                                }
                                            }}
                                            disabled={busy}
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 bg-[#f2f0ea]/[0.06] px-3 py-2 text-xs font-bold text-[#f2f0ea]/60 transition-colors hover:bg-[#ff5c2b]/15 hover:text-[#ff5c2b] disabled:opacity-40"
                                        >
                                            <X size={13} />
                                            Not paid · decline
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void bookings.answer(payment, 'verify')}
                                            disabled={busy}
                                            className="inline-flex flex-[1.3] items-center justify-center gap-1.5 bg-[#d8ff3c] px-3 py-2 text-xs font-bold text-[#0b0b0c] transition-opacity hover:opacity-90 disabled:opacity-40"
                                        >
                                            <Check size={13} />
                                            {busy ? 'Saving…' : 'Paid · confirm'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {requests.length > 0 && (
                            <p className="bg-[#f2f0ea]/[0.03] px-4 py-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#f2f0ea]/45">
                                WAITING AT A PC
                            </p>
                        )}

                        {requests.map((request) => {
                            const busy = busyId === request.id;
                            const isExtend = request.requestType === 'extend';

                            return (
                                <div key={request.id} className="border-b border-[#f2f0ea]/[0.07] px-4 py-3.5">
                                    <div className="flex items-center gap-2">
                                        <span className="bg-[#ff5c2b]/15 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#ff5c2b]">
                                            {request.stationName}
                                        </span>
                                        <span className="min-w-0 truncate text-sm font-bold text-[#f2f0ea]">
                                            {request.customerName}
                                        </span>
                                    </div>

                                    <p className="mt-1.5 text-[11.5px] font-semibold text-[#f2f0ea]/75">
                                        {PLAY_REQUEST_TYPE_LABEL[request.requestType]} — {whatTheyAskedFor(request)}
                                    </p>

                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#f2f0ea]/45">
                                        <span className="inline-flex items-center gap-1">
                                            <IndianRupee size={11} />
                                            {request.amount.toLocaleString('en-IN')}
                                            <span className="text-[#f2f0ea]/30">
                                                · {request.paymentMethod === 'online' ? 'online' : 'at counter'}
                                            </span>
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <Clock size={11} />
                                            waited {waitedFor(request.createdAt)}
                                        </span>
                                    </div>

                                    <div className="mt-3 flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => void answer(request, 'decline')}
                                            disabled={busy}
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 bg-[#f2f0ea]/[0.06] px-3 py-2 text-xs font-bold text-[#f2f0ea]/60 transition-colors hover:bg-white/[0.1] hover:text-[#f2f0ea] disabled:opacity-40"
                                        >
                                            <X size={13} />
                                            Decline
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void answer(request, 'approve')}
                                            disabled={busy}
                                            className="inline-flex flex-[1.4] items-center justify-center gap-1.5 bg-[#d8ff3c] px-3 py-2 text-xs font-bold text-[#0b0b0c] transition-opacity hover:opacity-90 disabled:opacity-40"
                                        >
                                            <Check size={13} />
                                            {busy
                                                ? isExtend
                                                    ? 'Adding…'
                                                    : 'Unlocking…'
                                                : isExtend
                                                    ? 'Approve & add time'
                                                    : 'Approve & unlock'}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {payments.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                toggle(false);
                                onOpenPayments();
                            }}
                            className="flex w-full items-center justify-between px-4 py-3 text-left text-[12px] font-semibold text-[#f2f0ea]/70 transition-colors hover:bg-[#f2f0ea]/[0.04] hover:text-[#f2f0ea]"
                        >
                            Open the Payments tab
                            <ChevronRight size={14} />
                        </button>
                    )}

                    <PhoneAlertsToggle cafeId={cafeId} />
                </div>
            )}
        </div>
    );
}

/** "Today 4:00 PM", "Tomorrow 1:30 PM" or "Thu 4 Dec 6:00 PM". */
function bookingWhen(date: string | null, time: string | null): string {
    if (!date) return time || '';
    const key = (offset: number) => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
    };
    const day =
        date === key(0)
            ? 'Today'
            : date === key(1)
                ? 'Tomorrow'
                : new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                  });
    return time ? `${day} ${time}` : day;
}
