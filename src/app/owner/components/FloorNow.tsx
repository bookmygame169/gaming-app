'use client';

import { inMinutes } from '@/lib/floorStatus';
import { useFloorStatus } from '../hooks/useFloorStatus';

const SHOWN = 6;

/**
 * The floor at a glance: which PCs are free right now, which one frees up
 * next, and how many are in use or off. Read from the PCs' own reports, so it
 * only covers PCs running the lock app.
 */
export function FloorNow({ cafeId, onOpenLock }: { cafeId?: string | null; onOpenLock?: () => void }) {
    const { summary, loaded } = useFloorStatus(cafeId);

    if (loaded && summary.total === 0) return null;

    const extra = summary.freeNow.length - SHOWN;

    return (
        <section className="station-telemetry grid gap-px border border-[#f2f0ea]/10 bg-[#f2f0ea]/10 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
            <div className="flex min-w-0 flex-col gap-2 bg-[#111113] px-4 py-3">
                <Label dot="#d8ff3c">LOCKED PCs</Label>
                {!loaded ? (
                    <span className="text-[13px] text-[#f2f0ea]/40">Checking the PCs…</span>
                ) : summary.online === 0 ? (
                    <span className="text-[13px] font-bold text-[#f2f0ea]">No PCs are on</span>
                ) : summary.freeNow.length === 0 ? (
                    <span className="text-[13px] font-bold text-[#f2f0ea]">All online PCs unlocked</span>
                ) : (
                    <div className="flex flex-wrap gap-1.5">
                        {summary.freeNow.slice(0, SHOWN).map((name) => (
                            <span
                                key={name}
                                className="border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.08] px-2 py-1 font-mono text-[11px] font-semibold text-[#d8ff3c]"
                            >
                                {name}
                            </span>
                        ))}
                        {extra > 0 && (
                            <span className="px-1 py-1 font-mono text-[11px] text-[#f2f0ea]/45">+{extra} more</span>
                        )}
                    </div>
                )}
            </div>

            <div className="flex min-w-0 flex-col gap-2 bg-[#111113] px-4 py-3">
                <Label dot="#ff5c2b">NEXT SESSION END · 30 MIN</Label>
                {summary.nextFree ? (
                    <span className="truncate text-[13px] text-[#f2f0ea]">
                        <b>{summary.nextFree.name}</b>{' '}
                        <span className="text-[#f2f0ea]/55">{inMinutes(summary.nextFree.seconds)}</span>
                    </span>
                ) : (
                    <span className="text-[13px] text-[#f2f0ea]/40">
                        {loaded ? 'Nothing ends in the next 30 min' : '—'}
                    </span>
                )}
            </div>

            <div className="grid grid-cols-3 gap-px bg-[#f2f0ea]/10">
                <Count label="UNLOCKED" value={summary.inUse} tone="#f2f0ea" />
                <Count label="LOCKED" value={summary.free} tone="#d8ff3c" />
                <Count
                    label="OFFLINE"
                    value={summary.offline}
                    tone={summary.offline > 0 ? '#ff5c2b' : 'rgba(242,240,234,.4)'}
                    onClick={summary.offline > 0 ? onOpenLock : undefined}
                />
            </div>
        </section>
    );
}

function Label({ children, dot }: { children: string; dot: string }) {
    return (
        <span className="flex items-center gap-2 font-mono text-[9.5px] tracking-[0.18em] text-[#f2f0ea]/45">
            <span className="h-1.5 w-1.5" style={{ background: dot }} />
            {children}
        </span>
    );
}

function Count({
    label,
    value,
    tone,
    onClick,
}: {
    label: string;
    value: number;
    tone: string;
    onClick?: () => void;
}) {
    const body = (
        <>
            <span className="text-[24px] font-black leading-none" style={{ color: tone }}>
                {value}
            </span>
            <span className="font-mono text-[9px] tracking-[0.16em] text-[#f2f0ea]/45">{label}</span>
        </>
    );
    const cls = 'flex min-w-[76px] flex-col items-center justify-center gap-1.5 bg-[#111113] px-3 py-3';
    return onClick ? (
        <button type="button" onClick={onClick} title="View offline PCs" className={`${cls} hover:bg-[#17171a]`}>
            {body}
        </button>
    ) : (
        <div className={cls}>{body}</div>
    );
}
