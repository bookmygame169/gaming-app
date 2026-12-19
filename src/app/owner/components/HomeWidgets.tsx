'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseBookingStartMinutes } from '@/lib/bookingFilters';
import type { BookingRow } from '../types';
import { getLocalDateString } from '../utils';
import { Chips, Widget, WidgetLink } from './consoleUi';

const DONE = new Set(['cancelled', 'completed', 'no-show', 'no_show', 'expired']);

/** Minutes past midnight in India, whatever the browser's own clock zone. */
function indiaMinutesAt(ms: number): number {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(new Date(ms));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return get('hour') * 60 + get('minute');
}

function itemsLabel(booking: BookingRow): string {
    const items = booking.booking_items ?? [];
    if (items.length === 0) return '';
    return items
        .map((item) => {
            const name = item.game_title || item.title || item.console || '';
            const qty = item.quantity && item.quantity > 1 ? ` ×${item.quantity}` : '';
            return `${name}${qty}`;
        })
        .filter(Boolean)
        .join(', ');
}

/**
 * Bookings still to come, today or tomorrow. What staff look at to know who
 * is about to walk in and which machines to keep free.
 */
export function UpcomingBookings({
    bookings,
    cafeId,
    onViewAll,
}: {
    bookings: BookingRow[];
    cafeId?: string | null;
    onViewAll: () => void;
}) {
    const [day, setDay] = useState<'today' | 'tomorrow'>('today');
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(timer);
    }, []);

    const lists = useMemo(() => {
        const today = getLocalDateString(new Date(now));
        const tomorrow = getLocalDateString(new Date(now + 24 * 3600 * 1000));
        const nowMinutes = indiaMinutesAt(now);
        const pick = (date: string, fromMinutes: number) =>
            bookings
                .filter(
                    (b) =>
                        !b.deleted_at &&
                        b.booking_date === date &&
                        (!cafeId || b.cafe_id === cafeId) &&
                        b.source !== 'walk-in' &&
                        !DONE.has((b.status ?? '').toLowerCase())
                )
                .map((b) => ({ booking: b, start: parseBookingStartMinutes(b.start_time) }))
                .filter((row) => row.start === null || row.start >= fromMinutes)
                .sort((a, b) => (a.start ?? 9999) - (b.start ?? 9999));
        return { today: pick(today, nowMinutes - 15), tomorrow: pick(tomorrow, 0) };
    }, [bookings, cafeId, now]);

    const rows = lists[day];

    return (
        <Widget title="Upcoming bookings" action={<WidgetLink onClick={onViewAll}>All bookings →</WidgetLink>}>
            <div className="px-4 pt-3">
                <Chips
                    items={[
                        { id: 'today', label: 'TODAY', count: lists.today.length },
                        { id: 'tomorrow', label: 'TOMORROW', count: lists.tomorrow.length },
                    ]}
                    active={day}
                    onPick={(id) => setDay(id as 'today' | 'tomorrow')}
                />
            </div>
            {rows.length === 0 ? (
                <p className="px-4 py-6 text-[13px] text-[#f2f0ea]/40">
                    No bookings {day === 'today' ? 'left today' : 'for tomorrow'}.
                </p>
            ) : (
                <ul className="max-h-[300px] overflow-y-auto py-2">
                    {rows.map(({ booking }) => (
                        <li key={booking.id} className="flex items-center gap-3 px-4 py-2 hover:bg-[#17171a]">
                            <span className="w-[62px] shrink-0 font-mono text-[12px] font-semibold text-[#d8ff3c]">
                                {booking.start_time ?? '—'}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-bold text-[#f2f0ea]">
                                    {booking.customer_name || booking.user_name || 'Customer'}
                                </span>
                                <span className="block truncate font-mono text-[10.5px] text-[#f2f0ea]/45">
                                    {[itemsLabel(booking), booking.duration ? `${booking.duration} min` : '']
                                        .filter(Boolean)
                                        .join(' · ')}
                                </span>
                            </span>
                            <span
                                className={`shrink-0 font-mono text-[9.5px] tracking-[0.12em] ${
                                    (booking.status ?? '') === 'confirmed' ? 'text-[#d8ff3c]' : 'text-[#ff5c2b]'
                                }`}
                            >
                                {(booking.status ?? 'pending').toUpperCase()}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </Widget>
    );
}

type FeedEntry = {
    id: string;
    station_name: string;
    action: 'unlock' | 'lock';
    trigger_source: string;
    staff_name?: string | null;
    booking_status: string | null;
    booking_amount: number | null;
    created_at: string;
};

const HOW: Record<string, string> = {
    staff_manual: 'by staff',
    qr: 'by QR ticket',
    'qr-plan': 'with a membership',
    'qr-upi-pending': 'by QR, UPI to check',
    lock_screen_request: 'from the lock screen',
    lock_screen_extend: 'time added on the PC',
    kiosk_wallet_extend: 'time bought from wallet',
    update_restart: 'after an update',
};

function ago(iso: string): string {
    const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

/**
 * The café's latest happenings: every PC unlocked or locked, how and by whom.
 * Read from the unlock log, which nothing can edit.
 */
export function CafeFeed({ cafeId, onViewAll }: { cafeId?: string | null; onViewAll: () => void }) {
    const [entries, setEntries] = useState<FeedEntry[] | null>(null);

    const load = useCallback(async () => {
        if (!cafeId) return;
        try {
            const res = await fetch(`/api/owner/stations/log?cafeId=${encodeURIComponent(cafeId)}&limit=8`, {
                credentials: 'include',
            });
            const data = await res.json().catch(() => ({}));
            setEntries(res.ok && Array.isArray(data.entries) ? data.entries : []);
        } catch {
            setEntries((current) => current ?? []);
        }
    }, [cafeId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch resolves
        void load();
        const timer = setInterval(() => void load(), 60_000);
        return () => clearInterval(timer);
    }, [load]);

    return (
        <Widget title="Café feed" action={<WidgetLink onClick={onViewAll}>Full history →</WidgetLink>}>
            {entries === null ? (
                <p className="px-4 py-6 text-[13px] text-[#f2f0ea]/40">Loading…</p>
            ) : entries.length === 0 ? (
                <p className="px-4 py-6 text-[13px] text-[#f2f0ea]/40">
                    Nothing yet. PCs unlocked and locked show up here.
                </p>
            ) : (
                <ul className="py-2">
                    {entries.map((entry) => {
                        const guest = entry.booking_status === 'guest';
                        const verb = entry.action === 'unlock' ? (guest ? 'Guest session on' : 'Unlocked') : 'Locked';
                        const how = [HOW[entry.trigger_source] ?? '', entry.staff_name ? `· ${entry.staff_name}` : '']
                            .filter(Boolean)
                            .join(' ');
                        return (
                            <li key={entry.id} className="flex items-start gap-3 px-4 py-2">
                                <span
                                    className="mt-[6px] h-1.5 w-1.5 shrink-0"
                                    style={{ background: entry.action === 'unlock' ? '#d8ff3c' : 'rgba(242,240,234,.35)' }}
                                />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] text-[#f2f0ea]">
                                        {verb} <b>{entry.station_name}</b>
                                        {entry.booking_amount ? (
                                            <span className="text-[#f2f0ea]/55"> · ₹{entry.booking_amount}</span>
                                        ) : null}
                                    </span>
                                    <span className="block truncate font-mono text-[10.5px] text-[#f2f0ea]/40">
                                        {[ago(entry.created_at), how].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Widget>
    );
}
