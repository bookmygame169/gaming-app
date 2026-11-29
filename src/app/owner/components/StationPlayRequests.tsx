'use client';

import { MonitorPlay, Check, X, Clock, Phone, IndianRupee, AlertTriangle } from 'lucide-react';
import {
    PLAY_REQUEST_TYPE_LABEL as TYPE_LABEL,
    usePlayRequests,
    waitedFor,
    whatTheyAskedFor,
    type PlayRequest,
} from '../hooks/usePlayRequests';

type Props = {
    cafeId: string;
    onApproved?: () => void;
};

/**
 * The queue of customers sitting at a locked PC asking to be let on.
 *
 * Nothing here is a payment and nothing here has unlocked anything. Each row is
 * a person who typed their name into a lock screen; approving is what creates
 * the booking, starts their clock and opens the machine — which is why the row
 * shows what they will be charged and how they say they are paying, rather than
 * just their name and a tick.
 */
export function StationPlayRequests({ cafeId, onApproved }: Props) {
    const { requests, busyId, error, migrationMissing, answer: send } = usePlayRequests(cafeId, onApproved);

    const answer = async (request: PlayRequest, action: 'approve' | 'decline') => {
        if (action === 'decline') {
            const sure = window.confirm(
                `Turn down ${request.customerName} at ${request.stationName.toUpperCase()}?\n\n` +
                    'Their screen will say the request was not approved.'
            );
            if (!sure) return;
        }

        await send(request, action);
    };

    // A café with nobody waiting sees nothing at all. A permanent empty panel
    // above the station grid would be in the way every hour of every day for
    // the sake of the few minutes a month it has something in it.
    if (!migrationMissing && requests.length === 0) return null;

    if (migrationMissing) {
        return (
            <div className="flex items-start gap-2 border border-[#ff5c2b]/20 bg-[#ff5c2b]/10 p-4">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-[#ff5c2b]" />
                <p className="text-[11px] leading-relaxed text-[#ff5c2b]/90">
                    Customers cannot pay from a locked PC yet — run migration{' '}
                    <span className="font-mono">20260820000000_station_play_requests.sql</span> in Supabase.
                </p>
            </div>
        );
    }

    return (
        <div className="border border-[#ff5c2b]/25 bg-[#ff5c2b]/[0.05] p-5">
            <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center bg-[#ff5c2b]/15">
                    <MonitorPlay size={15} className="text-[#ff5c2b]" />
                </div>
                <div>
                    <h3 className="text-sm font-bold text-[#f2f0ea]">
                        {requests.length} waiting at a PC
                    </h3>
                    <p className="text-[11px] text-[#f2f0ea]/40">
                        {requests.every((row) => row.requestType === 'extend')
                            ? 'Approving adds the time to the session they are already in.'
                            : 'Approving unlocks the machine and starts their time from now.'}
                    </p>
                </div>
            </div>

            {error && (
                <p className="mt-3 border border-[#ff5c2b]/25 bg-[#ff5c2b]/10 px-3 py-2 text-[11px] font-semibold text-[#ff5c2b]">
                    {error}
                </p>
            )}

            <div className="mt-4 space-y-2.5">
                {requests.map((request) => (
                    <div
                        key={request.id}
                        className="border border-[#f2f0ea]/10 bg-[#0d0d14] p-4"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="bg-[#ff5c2b]/15 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#ff5c2b]">
                                        {request.stationName}
                                    </span>
                                    <span className="text-sm font-bold text-[#f2f0ea]">
                                        {request.customerName}
                                    </span>
                                </div>

                                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#f2f0ea]/50">
                                    <span className="inline-flex items-center gap-1">
                                        <Phone size={11} className="text-[#f2f0ea]/40" />
                                        {request.customerPhone}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <IndianRupee size={11} className="text-[#f2f0ea]/40" />
                                        {request.amount.toLocaleString('en-IN')}
                                        <span className="text-[#f2f0ea]/30">
                                            · {request.paymentMethod === 'online' ? 'paying online' : 'paying at counter'}
                                        </span>
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Clock size={11} className="text-[#f2f0ea]/40" />
                                        waited {waitedFor(request.createdAt)}
                                    </span>
                                </div>

                                <p className="mt-1.5 text-[11px] font-semibold text-[#f2f0ea]/70">
                                    {TYPE_LABEL[request.requestType]} — {whatTheyAskedFor(request)}
                                    {request.requestType === 'extend' && (
                                        <span className="font-normal text-[#f2f0ea]/40">
                                            {' '}· already playing, adds to their clock
                                        </span>
                                    )}
                                    {request.requestType !== 'hourly' && request.requestType !== 'extend' && (
                                        <span className="font-normal text-[#f2f0ea]/40">
                                            {' '}· plays until they end the session
                                        </span>
                                    )}
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => answer(request, 'decline')}
                                    disabled={busyId === request.id}
                                    className="inline-flex items-center gap-1.5 bg-[#f2f0ea]/[0.06] px-3 py-2 text-xs font-bold text-[#f2f0ea]/50 transition-colors hover:bg-white/[0.09] disabled:opacity-40"
                                >
                                    <X size={13} />
                                    Turn down
                                </button>
                                <button
                                    type="button"
                                    onClick={() => answer(request, 'approve')}
                                    disabled={busyId === request.id}
                                    className="inline-flex items-center gap-1.5 bg-[#d8ff3c]/15 px-4 py-2 text-xs font-bold text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c]/25 disabled:opacity-40"
                                >
                                    <Check size={13} />
                                    {request.requestType === 'extend'
                                        ? busyId === request.id
                                            ? 'Adding…'
                                            : 'Approve & add time'
                                        : busyId === request.id
                                            ? 'Unlocking…'
                                            : 'Approve & unlock'}
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
