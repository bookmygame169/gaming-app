'use client';

import { useCallback, useEffect, useState } from 'react';
import { Gamepad2, Check, Trash2, Plus, AlertTriangle } from 'lucide-react';

type GamePrice = {
    id: string;
    gameName: string;
    consoleType: string;
    halfHourPrice: number;
    hourPrice: number;
    perPlayer: boolean;
    isActive: boolean;
};

type Draft = Omit<GamePrice, 'id'>;

type Props = {
    cafeId: string;
};

const CONSOLE_CHOICES: { id: string; label: string }[] = [
    { id: 'ps5', label: 'PS5' },
    { id: 'ps4', label: 'PS4' },
    { id: 'xbox', label: 'Xbox' },
    { id: 'pc', label: 'PC' },
    { id: 'vr', label: 'VR' },
    { id: 'racing_sim', label: 'Racing Sim' },
];

const EMPTY_DRAFT: Draft = {
    gameName: '',
    consoleType: 'ps5',
    halfHourPrice: 0,
    hourPrice: 0,
    perPlayer: true,
    isActive: true,
};

const INPUT_CLASS =
    'w-full border border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.06] px-3 py-2 text-sm text-[#f2f0ea] outline-none placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c]/50';

/** "Rs 300 for 1 player, Rs 600 for 2" - what the numbers actually mean at the counter. */
function example(draft: Draft): string {
    if (!draft.hourPrice && !draft.halfHourPrice) return '';
    if (!draft.perPlayer) {
        return `Same price however many play: ₹${draft.halfHourPrice} for 30 min, ₹${draft.hourPrice} for 1 hour.`;
    }
    return `1 player: ₹${draft.halfHourPrice} / 30 min, ₹${draft.hourPrice} / hour · 2 players: ₹${
        draft.halfHourPrice * 2
    } / ₹${draft.hourPrice * 2}`;
}

/**
 * Where the owner sets what a special game costs - GTA 6 on PS5 at Playtime.
 *
 * Each game has its own 30-minute and 1-hour price, on one kind of machine,
 * either per player or flat. Saving here is what the café page, the booking
 * page and billing use from then on; past bookings keep the price they were
 * charged.
 */
export function GamePricesEditor({ cafeId }: Props) {
    const [games, setGames] = useState<GamePrice[]>([]);
    const [edits, setEdits] = useState<Record<string, Draft>>({});
    const [adding, setAdding] = useState<Draft | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
    const [loaded, setLoaded] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/owner/game-pricing?cafeId=${encodeURIComponent(cafeId)}`, {
                credentials: 'include',
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                setGames(data.games || []);
                setEdits({});
            } else {
                setMessage({ tone: 'bad', text: data.error || 'Could not load game prices.' });
            }
        } catch {
            setMessage({ tone: 'bad', text: 'Could not reach the server.' });
        } finally {
            setLoaded(true);
        }
    }, [cafeId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await` (needed with eslint-plugin-react-hooks 7.1+)
        if (cafeId) void load();
    }, [cafeId, load]);

    const current = (game: GamePrice): Draft => edits[game.id] ?? game;
    const changed = (game: GamePrice) => {
        const draft = edits[game.id];
        if (!draft) return false;
        return (Object.keys(EMPTY_DRAFT) as (keyof Draft)[]).some((key) => draft[key] !== game[key]);
    };

    const editField = <K extends keyof Draft>(game: GamePrice, key: K, value: Draft[K]) => {
        setEdits((prev) => ({ ...prev, [game.id]: { ...current(game), [key]: value } }));
        setMessage(null);
    };

    const send = async (method: 'POST' | 'PUT' | 'DELETE', body: Record<string, unknown>, url = '/api/owner/game-pricing') => {
        const res = await fetch(url, {
            method,
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: method === 'DELETE' ? undefined : JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'That did not save.');
        return data;
    };

    const save = async (game: GamePrice) => {
        setBusy(game.id);
        setMessage(null);
        try {
            await send('PUT', { id: game.id, ...current(game) });
            setMessage({ tone: 'ok', text: `${current(game).gameName} saved. New bookings use it straight away.` });
            await load();
        } catch (err) {
            setMessage({ tone: 'bad', text: err instanceof Error ? err.message : 'That did not save.' });
        } finally {
            setBusy(null);
        }
    };

    const remove = async (game: GamePrice) => {
        if (!window.confirm(`Remove ${game.gameName}? Customers will no longer be able to pick it. Past bookings keep their price.`)) {
            return;
        }
        setBusy(game.id);
        setMessage(null);
        try {
            await send('DELETE', {}, `/api/owner/game-pricing?id=${encodeURIComponent(game.id)}`);
            setMessage({ tone: 'ok', text: `${game.gameName} removed.` });
            await load();
        } catch (err) {
            setMessage({ tone: 'bad', text: err instanceof Error ? err.message : 'Could not remove it.' });
        } finally {
            setBusy(null);
        }
    };

    const add = async () => {
        if (!adding) return;
        setBusy('new');
        setMessage(null);
        try {
            await send('POST', { cafeId, ...adding });
            setMessage({ tone: 'ok', text: `${adding.gameName} added.` });
            setAdding(null);
            await load();
        } catch (err) {
            setMessage({ tone: 'bad', text: err instanceof Error ? err.message : 'Could not add it.' });
        } finally {
            setBusy(null);
        }
    };

    // The machine is chosen once, when a game is added, and fixed after that:
    // GTA 6 is a PS5 game, and moving it to a PC by a slip of the dropdown
    // would quietly change what customers can book. To offer a game on another
    // machine, add it again for that machine.
    const fieldsFor = (
        draft: Draft,
        onChange: <K extends keyof Draft>(key: K, value: Draft[K]) => void,
        machineLocked = false
    ) => (
        <>
            <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/40">GAME</span>
                    <input
                        value={draft.gameName}
                        onChange={(e) => onChange('gameName', e.target.value)}
                        placeholder="e.g. GTA 6"
                        maxLength={40}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/40">PLAYED ON</span>
                    {machineLocked ? (
                        <span
                            title="Fixed once a game is added. To offer it on another machine, add it again."
                            className="flex items-center gap-1.5 border border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.03] px-3 py-2 text-sm font-bold text-[#f2f0ea]/80"
                        >
                            {CONSOLE_CHOICES.find((choice) => choice.id === draft.consoleType)?.label ??
                                draft.consoleType.toUpperCase()}
                            <span className="font-mono text-[9px] font-normal tracking-[0.14em] text-[#f2f0ea]/35">
                                ONLY
                            </span>
                        </span>
                    ) : (
                        <select
                            value={draft.consoleType}
                            onChange={(e) => onChange('consoleType', e.target.value)}
                            className={INPUT_CLASS}
                        >
                            {CONSOLE_CHOICES.map((choice) => (
                                <option key={choice.id} value={choice.id} className="bg-[#111113]">
                                    {choice.label}
                                </option>
                            ))}
                        </select>
                    )}
                </label>
                <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/40">30 MIN (₹)</span>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draft.halfHourPrice || ''}
                        onChange={(e) => onChange('halfHourPrice', Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="flex flex-col gap-1">
                    <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/40">1 HOUR (₹)</span>
                    <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draft.hourPrice || ''}
                        onChange={(e) => onChange('hourPrice', Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        className={INPUT_CLASS}
                    />
                </label>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[#f2f0ea]/70">
                <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                        type="checkbox"
                        checked={draft.perPlayer}
                        onChange={(e) => onChange('perPlayer', e.target.checked)}
                        className="accent-[#d8ff3c]"
                    />
                    Price is per player
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                        type="checkbox"
                        checked={draft.isActive}
                        onChange={(e) => onChange('isActive', e.target.checked)}
                        className="accent-[#d8ff3c]"
                    />
                    Offered to customers
                </label>
            </div>

            {example(draft) && (
                <p className="mt-2 font-mono text-[10.5px] text-[#f2f0ea]/40">{example(draft)}</p>
            )}
        </>
    );

    return (
        <div className="border border-[#f2f0ea]/10 bg-[#0d0d14] p-5">
            <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#ff5c2b]/15">
                    <Gamepad2 size={16} className="text-[#ff5c2b]" />
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-[#f2f0ea]">Special game prices</h3>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#f2f0ea]/40">
                        Games that cost more than the normal machine price, like GTA 6 on PS5. Customers pick the
                        game when booking, and billing shows it as a choice. Changes apply to new bookings straight
                        away; past bookings keep the price they paid.
                    </p>
                </div>
            </div>

            {message && (
                <p
                    className="mt-4 flex items-center gap-1.5 text-[11.5px] font-semibold"
                    style={{ color: message.tone === 'ok' ? '#d8ff3c' : '#ff5c2b' }}
                >
                    {message.tone === 'ok' ? <Check size={12} /> : <AlertTriangle size={12} />}
                    {message.text}
                </p>
            )}

            <div className="mt-4 flex flex-col gap-3">
                {loaded && games.length === 0 && !adding && (
                    <p className="text-[12px] text-[#f2f0ea]/40">No special game prices yet.</p>
                )}

                {games.map((game) => (
                    <div key={game.id} className="border border-[#f2f0ea]/10 bg-[#111113] p-4">
                        {fieldsFor(current(game), (key, value) => editField(game, key, value), true)}

                        <div className="mt-3 flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => save(game)}
                                disabled={busy === game.id || !changed(game)}
                                className="inline-flex items-center gap-1.5 bg-[#d8ff3c] px-4 py-2 text-xs font-bold text-[#0b0b0c] transition-opacity hover:opacity-90 disabled:opacity-30"
                            >
                                <Check size={13} />
                                {busy === game.id ? 'Saving…' : 'Save'}
                            </button>
                            {changed(game) && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        setEdits((prev) => {
                                            const next = { ...prev };
                                            delete next[game.id];
                                            return next;
                                        })
                                    }
                                    className="bg-[#f2f0ea]/[0.06] px-4 py-2 text-xs font-bold text-[#f2f0ea]/60 hover:bg-white/[0.09]"
                                >
                                    Undo
                                </button>
                            )}
                            <span className="flex-1" />
                            <button
                                type="button"
                                onClick={() => remove(game)}
                                disabled={busy === game.id}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-[#f2f0ea]/40 transition-colors hover:text-[#ff5c2b] disabled:opacity-30"
                            >
                                <Trash2 size={13} />
                                Remove
                            </button>
                        </div>
                    </div>
                ))}

                {adding ? (
                    <div className="border border-[#d8ff3c]/30 bg-[#111113] p-4">
                        {fieldsFor(adding, (key, value) => setAdding((prev) => (prev ? { ...prev, [key]: value } : prev)))}
                        <div className="mt-3 flex gap-2">
                            <button
                                type="button"
                                onClick={add}
                                disabled={busy === 'new' || !adding.gameName.trim() || !adding.hourPrice}
                                className="inline-flex items-center gap-1.5 bg-[#d8ff3c] px-4 py-2 text-xs font-bold text-[#0b0b0c] disabled:opacity-30"
                            >
                                <Plus size={13} />
                                {busy === 'new' ? 'Adding…' : 'Add game'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setAdding(null)}
                                className="bg-[#f2f0ea]/[0.06] px-4 py-2 text-xs font-bold text-[#f2f0ea]/60 hover:bg-white/[0.09]"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setAdding({ ...EMPTY_DRAFT })}
                        className="inline-flex w-fit items-center gap-1.5 border border-[#f2f0ea]/15 px-4 py-2 text-xs font-bold text-[#f2f0ea]/70 transition-colors hover:border-[#d8ff3c] hover:text-[#d8ff3c]"
                    >
                        <Plus size={13} />
                        Add a game price
                    </button>
                )}
            </div>
        </div>
    );
}
