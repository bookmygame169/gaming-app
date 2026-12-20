'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
    Gauge,
    LogOut,
    UserRound,
    Lock,
    MessageSquare,
    Minus,
    Pencil,
    Plus,
    Power,
    RotateCw,
    ScanSearch,
    Send,
    Trash2,
    Unlock,
    X,
    Zap,
} from 'lucide-react';
import { guestStartedAt, planPcAction, TIME_STEPS, DISPLAY_NAME_MAX, type PcAction } from '@/lib/pcActions';

export type ManagedPc = {
    station_name: string;
    display_name?: string | null;
    status: string;
    session_id: string | null;
    online: boolean;
    agent_version?: string | null;
    last_seen_at?: string | null;
    can_wake?: boolean;
    seconds_left?: number | null;
    specs?: PcSpecs | null;
    launcher_accounts?: { launcher: string | null; account: string | null; name: string | null; current: boolean }[];
    downloads?: { launcher: string | null; appId: string | null; name: string | null; downloadedMb: number | null; totalMb: number | null }[];
    details_at?: string | null;
};

type PcSpecs = {
    cpu: string | null;
    cores: number | null;
    gpu: string | null;
    ramGb: number | null;
    windows: string | null;
    uptimeHours: number | null;
    cpuScore: number | null;
    testedAt: string | null;
    drives: { name: string | null; freeGb: number | null; totalGb: number | null }[];
};

type ChatMessage = { id: string; sender: string; body: string; createdAt: string };

const LIME = '#d8ff3c';
const ORANGE = '#ff5c2b';

/** The owner's name for a PC, else its station name. */
export function pcLabel(pc: { station_name: string; display_name?: string | null }): string {
    return pc.display_name?.trim() || pc.station_name.toUpperCase();
}

/** "Guest · 1h 05m" for a guest session, else null. */
export function guestLabel(sessionId: string | null | undefined, now: number): string | null {
    const started = guestStartedAt(sessionId);
    if (started === null) return null;
    const minutes = Math.max(0, Math.floor((now - started) / 60000));
    const h = Math.floor(minutes / 60);
    return `Guest · ${h > 0 ? `${h}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`}`;
}

export function formatLeft(seconds: number | null | undefined): string | null {
    if (seconds === null || seconds === undefined) return null;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m left` : `${m}m left`;
}

/**
 * Everything staff can do to one PC, in one place: lock and unlock, power,
 * time, a rescan of its games, a message to whoever is sitting at it, and
 * its name. Each action is greyed out with the reason when it cannot run, so
 * nobody presses Shut down on a PC somebody is playing on and wonders why
 * nothing happened.
 */
export function PcManagePanel({
    cafeId,
    pc,
    busy,
    onClose,
    onLock,
    onUnlock,
    customer,
    embedded = false,
    onChanged,
}: {
    cafeId: string;
    pc: ManagedPc;
    busy: boolean;
    onClose: () => void;
    customer?: string;
    embedded?: boolean;
    onLock?: () => void;
    onUnlock?: () => void;
    onChanged: () => void;
}) {
    const [working, setWorking] = useState<PcAction | 'lock' | 'unlock' | null>(null);
    const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
    const [timeMode, setTimeMode] = useState<'add_time' | 'remove_time' | null>(null);
    const [renaming, setRenaming] = useState(false);
    const [name, setName] = useState(pc.display_name ?? '');
    const [chatOpen, setChatOpen] = useState(false);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    const state = {
        stationName: pc.station_name,
        online: pc.online,
        status: pc.status,
        sessionId: pc.session_id,
        // The page only knows whether the PC has told us its address.
        macAddress: pc.can_wake ? '02:00:00:00:00:01' : null,
    };
    const reason = (action: PcAction) => {
        const plan = planPcAction(action, state, { minutes: 15 });
        return plan.ok ? null : plan.short;
    };

    useEffect(() => {
        if (embedded) return;
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [embedded, onClose]);

    const run = async (action: PcAction | 'lock' | 'unlock', extra: Record<string, unknown> = {}, done?: string) => {
        setWorking(action);
        setNotice(null);
        try {
            const control = action === 'lock' || action === 'unlock';
            const res = await fetch(control ? '/api/owner/stations/control' : '/api/owner/stations/manage', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cafeId, stationName: pc.station_name, action, ...extra }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'That did not work.');
            setNotice({ kind: 'ok', text: done ?? 'Sent.' });
            onChanged();
            return true;
        } catch (err) {
            setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'That did not work.' });
            return false;
        } finally {
            setWorking(null);
        }
    };

    const label = pcLabel(pc);
    const inUse = pc.status === 'unlocked';
    const left = formatLeft(pc.seconds_left);
    const guest = guestLabel(pc.session_id, now);
    const stateText = !pc.online
        ? 'Off or not reporting'
        : inUse
          ? guest ?? `In use${left ? ` · ${left}` : ''}`
          : 'Locked · free';
    const stateColor = !pc.online ? ORANGE : inUse ? LIME : '#9b9a94';

    const controls = (
        <fieldset disabled={working !== null || busy} className="min-w-0">
                {notice && (
                    <p
                        role="status"
                        className="mt-4 border-l-2 px-3 py-2 text-[13px]"
                        style={{
                            borderColor: notice.kind === 'ok' ? LIME : ORANGE,
                            background: notice.kind === 'ok' ? 'rgba(216,255,60,0.07)' : 'rgba(255,92,43,0.08)',
                            color: notice.kind === 'ok' ? '#f2f0ea' : ORANGE,
                        }}
                    >
                        {notice.text}
                    </p>
                )}

                <Group title="Session access">
                    <Tile
                        icon={<Unlock size={20} />}
                        label="Unlock"
                        hint="60 min"
                        primary={pc.online && !inUse}
                        disabledReason={!pc.online ? 'Offline' : inUse ? 'Already in use' : null}
                        busy={busy || working === 'unlock'}
                        onClick={onUnlock ?? (() => run('unlock', { durationMinutes: 60 }, '60-minute unlock sent.'))}
                    />
                    <Tile
                        icon={<Lock size={20} />}
                        label="Lock"
                        hint={inUse ? "Ends the session" : undefined}
                        primary={pc.online && inUse}
                        disabledReason={!pc.online ? 'Offline' : !inUse && pc.status === 'locked' ? 'Already locked' : null}
                        busy={busy || working === 'lock'}
                        onClick={onLock ?? (() => {
                            if (!inUse || window.confirm(`End the session on ${label} and lock this PC?`)) {
                                void run('lock', {}, 'Lock request sent.');
                            }
                        })}
                    />
                    <Tile
                        icon={<UserRound size={20} />}
                        label="Guest session"
                        hint="Pays when they leave"
                        disabledReason={reason('guest')}
                        busy={working === 'guest'}
                        onClick={() => run('guest', {}, 'Guest session started. The clock counts up; lock it when they leave.')}
                    />
                    <Tile
                        icon={<MessageSquare size={20} />}
                        label="Chat"
                        hint="To whoever is at it"
                        active={chatOpen}
                        onClick={() => setChatOpen((open) => !open)}
                    />
                </Group>

                {chatOpen && <PcChat cafeId={cafeId} stationName={pc.station_name} />}

                <Group title="Play time">
                    <Tile
                        icon={<Plus size={20} />}
                        label="Add time"
                        active={timeMode === 'add_time'}
                        disabledReason={reason('add_time')}
                        onClick={() => setTimeMode(timeMode === 'add_time' ? null : 'add_time')}
                    />
                    <Tile
                        icon={<Minus size={20} />}
                        label="Remove time"
                        active={timeMode === 'remove_time'}
                        disabledReason={reason('remove_time')}
                        onClick={() => setTimeMode(timeMode === 'remove_time' ? null : 'remove_time')}
                    />
                </Group>

                {timeMode && (
                    <div className="mt-2 flex flex-wrap gap-2">
                        {TIME_STEPS.map((minutes) => (
                            <button
                                key={minutes}
                                type="button"
                                disabled={working !== null}
                                onClick={async () => {
                                    const ok = await run(
                                        timeMode,
                                        { minutes },
                                        `${timeMode === 'add_time' ? 'Added' : 'Took off'} ${minutes} minutes.`
                                    );
                                    if (ok) setTimeMode(null);
                                }}
                                className="h-11 min-w-[5.5rem] border-2 px-4 text-[14px] font-extrabold text-[#f2f0ea] transition-colors hover:bg-[#d8ff3c] hover:text-[#0b0b0c] disabled:opacity-40"
                                style={{ borderColor: timeMode === 'add_time' ? LIME : ORANGE }}
                            >
                                {timeMode === 'add_time' ? '+' : '−'}
                                {minutes} min
                            </button>
                        ))}
                    </div>
                )}

                <Group title="Power">
                    <Tile
                        icon={<Zap size={20} />}
                        label="Power on"
                        hint="Woken by another PC"
                        primary={!pc.online && !reason('wake')}
                        disabledReason={reason('wake')}
                        busy={working === 'wake'}
                        onClick={() => run('wake', {}, 'Wake signal sent. Give it a minute to start.')}
                    />
                    <Tile
                        icon={<RotateCw size={20} />}
                        label="Restart"
                        disabledReason={reason('reboot')}
                        busy={working === 'reboot'}
                        onClick={() => {
                            if (window.confirm(`Restart ${label}? It comes back locked in about a minute.`)) {
                                void run('reboot', {}, 'Restarting. It comes back locked.');
                            }
                        }}
                    />
                    <Tile
                        icon={<Power size={20} />}
                        label="Shut down"
                        danger
                        disabledReason={reason('shutdown')}
                        busy={working === 'shutdown'}
                        onClick={() => {
                            if (window.confirm(`Shut down ${label}?`)) {
                                void run('shutdown', {}, 'Shutting down.');
                            }
                        }}
                    />
                    <Tile
                        icon={<LogOut size={20} />}
                        label="Sign out"
                        hint="Fresh desktop"
                        disabledReason={reason('logout')}
                        busy={working === 'logout'}
                        onClick={() => {
                            if (
                                window.confirm(
                                    `Sign ${label} out of Windows?\n\nEvery program closes. With auto sign-in set up it comes back on its own, locked.`
                                )
                            ) {
                                void run('logout', {}, 'Signing out.');
                            }
                        }}
                    />
                </Group>

                <Group title="PC tools">
                    <Tile
                        icon={<ScanSearch size={20} />}
                        label="Scan games"
                        hint="Find new installs"
                        disabledReason={reason('scan_apps')}
                        busy={working === 'scan_apps'}
                        onClick={() =>
                            run('scan_apps', {}, 'Scanning. New games show under Games found on PCs in a minute.')
                        }
                    />
                    <Tile
                        icon={<Gauge size={20} />}
                        label="Benchmark"
                        hint="Specs and speed"
                        disabledReason={reason('benchmark')}
                        busy={working === 'benchmark'}
                        onClick={() => run('benchmark', {}, 'Testing. The results show below in about 10 seconds.')}
                    />
                    <Tile
                        icon={<Pencil size={20} />}
                        label="Rename"
                        active={renaming}
                        onClick={() => setRenaming((open) => !open)}
                    />
                    <Tile
                        icon={<Trash2 size={20} />}
                        label="Remove from PC Lock"
                        danger
                        busy={working === 'remove'}
                        onClick={async () => {
                            const sure = window.confirm(
                                `Remove ${label} from the dashboard?\n\n` +
                                    'Its reports are ignored until you restore it. Nothing on the PC itself is deleted.'
                            );
                            if (sure && (await run('remove', {}, 'Removed.'))) onClose();
                        }}
                    />
                </Group>

                {renaming && (
                    <form
                        className="mt-2 flex gap-2"
                        onSubmit={async (event) => {
                            event.preventDefault();
                            if (await run('rename', { displayName: name }, name.trim() ? 'Renamed.' : 'Name cleared.')) {
                                setRenaming(false);
                            }
                        }}
                    >
                        <input
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            maxLength={DISPLAY_NAME_MAX}
                            placeholder={`e.g. Window seat 1 (now ${pc.station_name.toUpperCase()})`}
                            aria-label="New name"
                            autoFocus
                            className="h-11 min-w-0 flex-1 border border-[#2a2a2e] bg-[#111113] px-3 text-[14px] text-[#f2f0ea] outline-none focus:border-[#d8ff3c]"
                        />
                        <button
                            type="submit"
                            disabled={working !== null}
                            className="h-11 bg-[#d8ff3c] px-5 text-[13px] font-extrabold uppercase tracking-[0.08em] text-[#0b0b0c] disabled:opacity-40"
                        >
                            Save
                        </button>
                    </form>
                )}

                <PcDetails pc={pc} />
        </fieldset>
    );

    if (embedded) return <>
        <div className="pc-summary">
            <strong style={{ color: stateColor }}>{stateText}</strong>
            {customer}
            {pc.agent_version && <span>Agent {pc.agent_version}</span>}
            {pc.last_seen_at && <time dateTime={pc.last_seen_at}>
                Last seen {new Date(pc.last_seen_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
            </time>}
        </div>
        {controls}
    </>;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6"
            onClick={onClose}
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Manage ${label}`}
                className="max-h-[92vh] w-full max-w-[40rem] overflow-y-auto border border-[#232327] bg-[#0b0b0c] p-5 sm:p-6"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em]" style={{ color: stateColor }}>
                            {stateText}
                        </p>
                        <h2 className="mt-1.5 truncate text-[1.9rem] font-black uppercase leading-none text-[#f2f0ea]">{label}</h2>
                        {pc.display_name && (
                            <p className="mt-1 text-[12px] text-[#9b9a94]">{pc.station_name.toUpperCase()}</p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#232327] text-[#b5b3ac] hover:text-[#f2f0ea]"
                    >
                        <X size={18} />
                    </button>
                </div>

                {controls}
            </div>
        </div>
    );
}

/** What the PC reported about itself: hardware, launcher accounts, downloads. */
function PcDetails({ pc }: { pc: ManagedPc }) {
    const specs = pc.specs;
    const accounts = pc.launcher_accounts ?? [];
    const downloads = pc.downloads ?? [];
    const empty = !specs && accounts.length === 0 && downloads.length === 0;

    return (
        <section className="mt-6 border-t border-[#232327] pt-4">
            <h3 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#9b9a94]">Details</h3>
            {empty ? (
                <p className="text-[13px] text-[#9b9a94]">
                    Nothing reported yet. Press Benchmark on a locked PC with the new lock app.
                </p>
            ) : (
                <div className="space-y-4 text-[13px] text-[#f2f0ea]">
                    {specs && (
                        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5">
                            <Row label="Graphics" value={specs.gpu} />
                            <Row label="Processor" value={specs.cpu && `${specs.cpu}${specs.cores ? ` · ${specs.cores} threads` : ''}`} />
                            <Row label="Memory" value={specs.ramGb ? `${specs.ramGb} GB` : null} />
                            <Row
                                label="Free space"
                                value={specs.drives
                                    .filter((d) => d.name)
                                    .map((d) => `${d.name} ${d.freeGb ?? '?'} of ${d.totalGb ?? '?'} GB`)
                                    .join(' · ')}
                                warn={specs.drives.some((d) => (d.freeGb ?? 999) < 30)}
                            />
                            <Row label="Windows" value={specs.windows} />
                            <Row
                                label="CPU score"
                                value={specs.cpuScore ? `${specs.cpuScore.toLocaleString('en-IN')}${specs.testedAt ? ` · tested ${new Date(specs.testedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}` : null}
                            />
                        </dl>
                    )}

                    {accounts.length > 0 && (
                        <div>
                            <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#9b9a94]">Launcher accounts</p>
                            <ul className="space-y-1">
                                {accounts.map((a) => (
                                    <li key={`${a.launcher}-${a.account}`} className="flex items-center gap-2">
                                        <span className="text-[#9b9a94]">{a.launcher}</span>
                                        <span className="font-bold">{a.account}</span>
                                        {a.name && a.name !== a.account && <span className="text-[#9b9a94]">({a.name})</span>}
                                        {a.current && (
                                            <span className="bg-[#d8ff3c] px-1.5 text-[10px] font-extrabold uppercase text-[#0b0b0c]">Signed in</span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div>
                        <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#9b9a94]">Downloads</p>
                        {downloads.length === 0 ? (
                            <p className="text-[#9b9a94]">Nothing downloading.</p>
                        ) : (
                            <ul className="space-y-2">
                                {downloads.map((d) => {
                                    const pct = d.totalMb ? Math.min(100, Math.round(((d.downloadedMb ?? 0) / d.totalMb) * 100)) : 0;
                                    return (
                                        <li key={`${d.launcher}-${d.appId}`}>
                                            <div className="flex justify-between gap-3">
                                                <span className="truncate font-bold">{d.name ?? `App ${d.appId}`}</span>
                                                <span className="shrink-0 text-[#9b9a94]">
                                                    {pct}% · {formatSize(d.downloadedMb)} of {formatSize(d.totalMb)}
                                                </span>
                                            </div>
                                            <div className="mt-1 h-1.5 bg-[#232327]">
                                                <div className="h-1.5 bg-[#d8ff3c]" style={{ width: `${pct}%` }} />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    {pc.details_at && (
                        <p className="text-[11px] text-[#9b9a94]">
                            Updated {new Date(pc.details_at).toLocaleTimeString('en-IN', { timeStyle: 'short' })}
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}

function Row({ label, value, warn = false }: { label: string; value: string | null | undefined; warn?: boolean }) {
    if (!value) return null;
    return (
        <>
            <dt className="text-[#9b9a94]">{label}</dt>
            <dd className={warn ? 'text-[#ff8a66]' : undefined}>{value}</dd>
        </>
    );
}

function formatSize(mb: number | null | undefined): string {
    if (!mb) return '0 MB';
    return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="pc-group mt-5">
            <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#9b9a94]">{title}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>
        </section>
    );
}

function Tile({
    icon,
    label,
    hint,
    onClick,
    disabledReason = null,
    busy = false,
    primary = false,
    active = false,
    danger = false,
}: {
    icon: ReactNode;
    label: string;
    hint?: string;
    onClick: () => void;
    disabledReason?: string | null;
    busy?: boolean;
    primary?: boolean;
    active?: boolean;
    danger?: boolean;
}) {
    const disabled = !!disabledReason || busy;
    const colors = primary
        ? 'bg-[#d8ff3c] text-[#0b0b0c] border-[#d8ff3c]'
        : active
          ? 'border-[#d8ff3c] bg-[#d8ff3c]/[0.07] text-[#f2f0ea]'
          : danger
            ? 'border-[#2a2a2e] bg-[#111113] text-[#ff8a66] hover:border-[#ff5c2b]'
            : 'border-[#2a2a2e] bg-[#111113] text-[#f2f0ea] hover:border-[#f2f0ea]/40';

    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            title={disabledReason ?? undefined}
            aria-pressed={active || undefined}
            className={`flex min-h-[5.5rem] flex-col items-start justify-between gap-2 border-2 p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${colors}`}
        >
            <span className="flex w-full items-center justify-between">
                {icon}
                {busy && <span className="h-2 w-2 animate-pulse bg-current" aria-hidden />}
            </span>
            <span>
                <span className="block text-[14px] font-extrabold leading-tight">{busy ? 'Sending…' : label}</span>
                {(disabledReason || hint) && (
                    <span className={`mt-0.5 block text-[11px] leading-snug ${primary ? 'text-[#0b0b0c]/70' : 'text-[#9b9a94]'}`}>
                        {disabledReason ?? hint}
                    </span>
                )}
            </span>
        </button>
    );
}

/** The conversation with this PC, and a box to write to it. */
function PcChat({ cafeId, stationName }: { cafeId: string; stationName: string }) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [draft, setDraft] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/owner/kiosk-messages?cafeId=${encodeURIComponent(cafeId)}`, {
                credentials: 'include',
                cache: 'no-store',
            });
            if (!res.ok) return;
            const data = (await res.json()) as { threads?: { stationName: string; messages: ChatMessage[] }[] };
            const thread = data.threads?.find((t) => t.stationName === stationName);
            setMessages(thread?.messages.slice(-6) ?? []);
        } catch {
            // Try again on the next tick.
        }
    }, [cafeId, stationName]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
        void load();
        const timer = window.setInterval(() => void load(), 8000);
        return () => window.clearInterval(timer);
    }, [load]);

    const send = async () => {
        const text = draft.trim();
        if (!text) return;
        setSending(true);
        setError(null);
        try {
            const res = await fetch('/api/owner/kiosk-messages', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cafeId, stationName, body: text }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not send');
            setDraft('');
            void load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not send');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="mt-2 border border-[#232327] bg-[#111113] p-3">
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {messages.length === 0 ? (
                    <p className="text-[12px] text-[#9b9a94]">No messages yet. It shows on the PC&apos;s screen.</p>
                ) : (
                    messages.map((m) => (
                        <p key={m.id} className={`text-[13px] ${m.sender === 'staff' ? 'text-[#d8ff3c]' : 'text-[#f2f0ea]'}`}>
                            <span className="mr-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#9b9a94]">
                                {m.sender === 'staff' ? 'You' : 'PC'}
                            </span>
                            {m.body}
                        </p>
                    ))
                )}
            </div>
            <form
                className="mt-2 flex gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    void send();
                }}
            >
                <input
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={500}
                    placeholder="Write a message…"
                    aria-label="Chat"
                    className="h-10 min-w-0 flex-1 border border-[#2a2a2e] bg-[#0b0b0c] px-3 text-[13px] text-[#f2f0ea] outline-none focus:border-[#d8ff3c]"
                />
                <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Send"
                    className="flex h-10 w-10 items-center justify-center bg-[#d8ff3c] text-[#0b0b0c] disabled:opacity-40"
                >
                    <Send size={16} />
                </button>
            </form>
            {error && <p className="mt-1.5 text-[12px] text-[#ff5c2b]">{error}</p>}
        </div>
    );
}
