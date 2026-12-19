'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, ChevronLeft, ChevronRight, Download, History, KeyRound, Minus, Plus, Search, Smartphone, Users, Wallet } from 'lucide-react';
import { phoneKey } from '@/lib/phone';
import './wallet.css';
import { ownerApi } from '../ownerApi';

type Holder = {
    phone: string;
    name: string | null;
    balance: number;
    /** Everything ever paid in, and everything ever spent, on this wallet. */
    toppedUp: number;
    spent: number;
    lastAt: string | null;
};

type RecentEntry = {
    id: string;
    phone: string;
    amount: number;
    reason: string;
    paymentMode: string | null;
    createdAt: string;
};

interface OwnerWalletProps {
    cafeId?: string;
}

const REASON_LABELS: Record<string, string> = {
    topup: 'Top-up',
    spend: 'Spent',
    refund: 'Refunded',
    correction: 'Correction',
};

/** Whole days since a ledger entry, for colouring how stale a wallet is. */
const daysSince = (iso: string) =>
    Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);

const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
    });

/**
 * Wallet top-ups and spends.
 *
 * A customer hands over cash or pays by UPI at the counter and the café credits
 * their wallet. There is no gateway, so every credit here is a person saying
 * they were paid — which is why the form asks how, and records who said it.
 */
const money = (value: number) => '₹' + value.toLocaleString('en-IN');
const pageSize = 10;

export function OwnerWallet({ cafeId }: OwnerWalletProps) {
    if (!cafeId) return <p className="p-4 text-white/70">Select a café to view its wallets.</p>;
    return <WalletDesk key={cafeId} cafeId={cafeId} />;
}

function WalletDesk({ cafeId }: { cafeId: string }) {
    const [view, setView] = useState<'wallets' | 'activity'>('wallets');
    const [page, setPage] = useState(0);
    const [inactiveOnly, setInactiveOnly] = useState(false);
    const [lookupVersion, setLookupVersion] = useState(0);
    const [lookupFailed, setLookupFailed] = useState(false);
    const [resetting, setResetting] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const formRef = useRef<HTMLElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);

    const [holders, setHolders] = useState<Holder[]>([]);
    const [recent, setRecent] = useState<RecentEntry[]>([]);
    const [totalHeld, setTotalHeld] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    const [phone, setPhone] = useState('');
    const [amount, setAmount] = useState('');
    const [paymentMode, setPaymentMode] = useState('cash');
    const [reference, setReference] = useState('');
    const [mode, setMode] = useState<'topup' | 'spend'>('topup');
    const [saving, setSaving] = useState(false);
    // Stored with the number and café it is for, and shown only while they
    // still match. Before, switching from one customer's number to another
    // kept showing the first balance until the second lookup came back.
    const [balanceLookup, setBalanceLookup] = useState<{ phone: string; cafeId: string; balance: number; hasPin: boolean } | null>(null);
    const [pinNote, setPinNote] = useState<string | null>(null);
    const lookupDigits = /^(?:\+?91|0)?\d{10}$/.test(phone.replace(/[\s()-]/g, '')) ? phoneKey(phone) || '' : '';
    const lookedUpBalance =
        balanceLookup && cafeId && balanceLookup.cafeId === cafeId && balanceLookup.phone === lookupDigits
            ? balanceLookup.balance
            : null;
    const lookedUpHasPin =
        balanceLookup && balanceLookup.cafeId === cafeId && balanceLookup.phone === lookupDigits ? balanceLookup.hasPin : false;

    // A customer who forgot their wallet PIN: cleared, and they set a new one
    // the next time they pay from their wallet on a PC.
    const resetPin = async () => {
        if (!cafeId || lookupDigits.length < 10) return;
        if (!window.confirm(`Reset the wallet PIN for ${lookupDigits}? They will set a new one the next time they pay on a PC.`)) return;
        setResetting(true);
        try {
            await ownerApi('/api/owner/wallet', {
                method: 'POST',
                body: { cafeId, phone: lookupDigits, action: 'reset-pin' },
                fallbackMessage: 'Could not reset the PIN',
            });
            setBalanceLookup((prev) => (prev ? { ...prev, hasPin: false } : prev));
            setPinNote('PIN reset. They set a new one on their next wallet payment on a PC.');
        } catch (err) {
            setPinNote(err instanceof Error ? err.message : 'Could not reset the PIN');
        } finally {
            setResetting(false);
        }
    };

    const load = useCallback(async () => {
        if (!cafeId) return;

        setLoading(true);
        try {
            const data = await ownerApi<{ holders?: unknown; recent?: unknown; totalHeld?: unknown }>(
                `/api/owner/wallet?cafeId=${encodeURIComponent(cafeId)}`,
                { method: 'GET', fallbackMessage: 'Could not load wallets' }
            );

            setHolders(Array.isArray(data.holders) ? data.holders : []);
            setRecent(Array.isArray(data.recent) ? data.recent : []);
            setTotalHeld(Number(data.totalHeld) || 0);
            setLoadError(null);
        } catch (err) {
            setLoadError(err instanceof Error ? err.message : 'Could not load wallets');
        } finally {
            setLoading(false);
        }
    }, [cafeId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
        load();
    }, [load]);

    // Shows the balance as the number is typed, so staff are not crediting or
    // deducting blind.
    useEffect(() => {
        const digits = lookupDigits;
        if (!cafeId || digits.length < 10) return;

        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(
                    `/api/owner/wallet?cafeId=${encodeURIComponent(cafeId)}&phone=${encodeURIComponent(digits)}`,
                    { credentials: 'include' }
                );
                if (!res.ok) throw new Error('Balance unavailable');
                const data = await res.json();
                if (typeof data.balance !== 'number') throw new Error('Balance unavailable');
                if (!cancelled) setBalanceLookup({ phone: digits, cafeId, balance: Number(data.balance) || 0, hasPin: data.hasPin === true });
            } catch {
                if (!cancelled) setLookupFailed(true);
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [phone, lookupDigits, cafeId, lookupVersion]);

    const submit = async () => {
        if (!canSave) return;

        setSaving(true);
        setError(null);
        setNotice(null);
        try {
            const data = await ownerApi<{ duplicate?: boolean; balance?: number | null }>('/api/owner/wallet', {
                body: {
                    cafeId,
                    phone,
                    amount: Number(amount),
                    reason: mode,
                    paymentMode: mode === 'topup' ? paymentMode : undefined,
                    paymentReference: mode === 'topup' ? reference : undefined,
                    // A tablet on a bad connection retries; the same key makes
                    // the retry land once rather than credit twice.
                    idempotencyKey: `${cafeId}:${phone}:${amount}:${mode}:${Math.floor(Date.now() / 1000)}`,
                },
                fallbackMessage: 'Could not save',
            });

            setNotice(data.duplicate ? 'Already recorded. No second entry was made.' :
                `${money(Number(amount))} ${mode === 'topup' ? 'added to' : 'spent from'} ${lookupDigits}.`);
            setBalanceLookup(null);
            setLookupFailed(false);
            setLookupVersion(version => version + 1);
            setAmount('');
            setReference('');
            setError(null);
            load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save');
        } finally {
            setSaving(false);
        }
    };

    const term = search.trim().toLowerCase();
    const digits = term.replace(/\D/g, '').slice(-10);
    const byPhone = new Map(holders.map(holder => [holder.phone, holder]));
    const matches = (number: string) => !term || (digits && number.includes(digits)) ||
        byPhone.get(number)?.name?.toLowerCase().includes(term);
    const visible = holders.filter(h => matches(h.phone) && (!inactiveOnly || (h.lastAt && daysSince(h.lastAt) > 14)));
    const movements = recent.filter(entry => matches(entry.phone));
    const count = view === 'wallets' ? visible.length : movements.length;
    const currentPage = Math.min(page, Math.max(0, Math.ceil(count / pageSize) - 1));
    const start = currentPage * pageSize;
    const inCredit = holders.filter(h => h.balance > 0);
    const noData = (loading || loadError) && !holders.length;
    const topup = mode === 'topup';
    const value = Number(amount);
    const validAmount = Number.isInteger(value) && value > 0 && value <= 50000;
    const projected = lookedUpBalance !== null && validAmount ? lookedUpBalance + (topup ? value : -value) : null;
    const busy = saving || resetting;
    const canSave = !busy && Boolean(lookupDigits) && validAmount && (lookupFailed || (projected !== null && projected >= 0));
    const selected = byPhone.get(lookupDigits);

    const changePhone = (next: string) => {
        if (next !== phone) {
            setBalanceLookup(null);
            setLookupFailed(false);
            setAmount('');
            setReference('');
        }
        setPhone(next);
        setPinNote(null);
        setError(null);
        setNotice(null);
    };
    const switchMode = (action: 'topup' | 'spend') => {
        setMode(action);
        setAmount('');
        setReference('');
        setError(null);
        setNotice(null);
    };
    const choose = (number: string, action: 'topup' | 'spend') => {
        changePhone(number);
        switchMode(action);
        if (number && phoneKey(number)) {
            formRef.current?.scrollIntoView({block: 'nearest'});
            amountRef.current?.focus({preventScroll: true});
        }
    };

    const exportWalletsCsv = () => {
        const header = ['Customer', 'Phone', 'Balance'];
        const rows = visible.map((h) => [h.name || '', h.phone, String(h.balance)]);
        const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
        const csv = [header, ...rows].map((cols) => cols.map(escape).join(',')).join('\n');
        const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `wallets-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="wallet-desk">
            <section className="wallet-overview" aria-label="Wallet overview">
                <div className="wallet-held">
                    <h3><Wallet size={18} />Customer funds held</h3>
                    <strong>{noData ? '—' : money(totalHeld)}</strong>
                    <small>Prepaid balance across this café</small>
                </div>
                <div>
                    <h3><Users size={17} />Wallets in credit</h3>
                    <strong>{noData ? '—' : inCredit.length}</strong>
                    <small>Customers with a positive balance</small>
                </div>
                <div>
                    <h3><ArrowUpRight size={18} />Highest balance</h3>
                    <strong>{noData ? '—' : money(inCredit[0]?.balance ?? 0)}</strong>
                    <small>{noData ? 'Awaiting balances' : inCredit[0]?.name || inCredit[0]?.phone || 'No funded wallets'}</small>
                </div>
            </section>
            {loadError && <div className="wallet-alert" role="alert">{loadError} <button onClick={load}>Retry</button></div>}
            <div className="wallet-layout">
                <section className="wallet-book">
                    <header>
                        <div className="wallet-switch">
                            <button aria-pressed={view === 'wallets'} onClick={() => { setView('wallets'); setPage(0); }}>
                                <Wallet size={16} /> Wallets <span>{holders.length}</span>
                            </button>
                            <button aria-pressed={view === 'activity'} onClick={() => { setView('activity'); setPage(0); }}>
                                <History size={16} /> Recent activity <span>{recent.length}</span>
                            </button>
                        </div>
                        {view === 'wallets' && <button onClick={exportWalletsCsv} disabled={!visible.length}><Download size={15} /> Export CSV</button>}
                    </header>
                    <div className="wallet-find">
                        <label><Search size={16} /><input aria-label="Find a wallet" type="search" placeholder="Search name or phone"
                            value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} /></label>
                        {view === 'wallets' && <button aria-pressed={inactiveOnly} onClick={() => { setInactiveOnly(!inactiveOnly); setPage(0); }}>Idle over 14 days</button>}
                    </div>
                    {view === 'wallets' ? (
                        <>
                            <div className="wallet-col"><span>Player</span><span>Balance</span><span>Added</span><span>Spent</span><span>Actions</span></div>
                            {visible.slice(start, start + pageSize).map(holder => (
                                <article className="wallet-row" key={holder.phone} data-selected={holder.phone === lookupDigits}>
                                    <div className="wallet-player">
                                        <i>{holder.name ? holder.name.trim().split(/\s+/).slice(0,2).map(part => part[0]).join('').toUpperCase() : <Users size={17} />}</i>
                                        <div><b>{holder.name || 'Unnamed player'}</b><small>{holder.phone}</small></div>
                                    </div>
                                    <div className="wallet-value">
                                        <strong>{money(holder.balance)}</strong>
                                        <small data-stale={holder.lastAt && daysSince(holder.lastAt) > 14}>
                                            {holder.lastAt ? formatWhen(holder.lastAt) : 'No activity'}
                                        </small>
                                    </div>
                                    <span><small>Added </small>{money(holder.toppedUp)}</span>
                                    <span><small>Spent </small>{money(holder.spent)}</span>
                                    <div className="wallet-actions">
                                        <button disabled={busy} onClick={() => choose(holder.phone, 'topup')}><Plus size={13} /> Top up</button>
                                        <button disabled={busy} onClick={() => choose(holder.phone, 'spend')}><Minus size={13} /> Spend</button>
                                    </div>
                                </article>
                            ))}
                        </>
                    ) : movements.slice(start, start + pageSize).map(entry => (
                        <article className="wallet-entry" key={entry.id} data-credit={entry.amount >= 0}>
                            <i>{entry.amount >= 0 ? <ArrowDownLeft size={18}/> : <ArrowUpRight size={18}/>}</i>
                            <div><b>{byPhone.get(entry.phone)?.name || entry.phone}</b>
                                <small>{REASON_LABELS[entry.reason] || entry.reason} {entry.paymentMode && '· ' + entry.paymentMode.toUpperCase()}</small>
                            </div>
                            <time>{formatWhen(entry.createdAt)}</time>
                            <strong>{entry.amount >= 0 ? '+' : '−'}{money(Math.abs(entry.amount))}</strong>
                        </article>
                    ))}
                    {!count && <p className="wallet-empty">{loading ? 'Loading wallets…' : loadError ? 'Wallet data unavailable' :
                        term ? 'No matches. Try another name or phone number.' : view === 'activity' ? 'No recent transactions.' : 'No balances to show. Enter a phone number to add funds.'}</p>}
                    {count > 0 && <footer>
                        <span>{start + 1}–{Math.min(start + pageSize, count)} of {count} {view === 'wallets' ? 'wallets' : 'recent entries'}</span>
                        {count > pageSize && <>
                            <button disabled={!currentPage} aria-label="Previous page" onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button>
                            <button disabled={start + pageSize >= count} aria-label="Next page" onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button>
                        </>}
                    </footer>}
                </section>
                <section className="wallet-counter" ref={formRef} data-spend={!topup}>
                    <header>
                        <h2>Wallet counter</h2>
                        <div className="wallet-switch">
                            <button aria-pressed={topup} disabled={busy} onClick={() => { if (!topup) switchMode('topup'); }}><Plus size={16} /> Top up</button>
                            <button aria-pressed={!topup} disabled={busy} onClick={() => { if (topup) switchMode('spend'); }}><Minus size={16} /> Spend</button>
                        </div>
                    </header>
                    <div className="wallet-fields">
                        <label>Customer phone
                            <input type="tel" placeholder="10-digit mobile number" value={phone} disabled={busy} onChange={e => changePhone(e.target.value)} />
                        </label>
                        {phone && !lookupDigits && <small>Use a 10-digit number, optionally prefixed with +91.</small>}
                        {lookupDigits && <div className="wallet-identity">
                            <b>{selected?.name || lookupDigits}</b>
                            {(lookupFailed || (projected !== null && projected < 0)) && <button disabled={busy} onClick={() => {
                                setLookupFailed(false);
                                setBalanceLookup(null);
                                setLookupVersion(version => version + 1);
                            }}>Refresh balance</button>}
                            {lookedUpHasPin && <button disabled={busy} onClick={resetPin}><KeyRound size={14} />Reset PC PIN</button>}
                        </div>}
                        {pinNote && <p role="status">{pinNote}</p>}
                        <label>Amount in rupees
                            <input ref={amountRef} type="number" inputMode="numeric" min="1" max="50000" step="1" placeholder="₹ 0" value={amount}
                                disabled={busy} onChange={e => { setAmount(e.target.value); setError(null); setNotice(null); }} />
                        </label>
                        <div className="wallet-presets">
                            {[100, 200, 500, 1000].map(n => <button key={n} disabled={busy} aria-pressed={value === n}
                                onClick={() => { setAmount(String(n)); setError(null); setNotice(null); }}>{money(n)}</button>)}
                        </div>
                        {amount && !validAmount && <p className="wallet-alert">Enter a whole amount from ₹1 to ₹50,000.</p>}
                        {topup && <>
                            <div className="wallet-method" role="group" aria-label="Payment received by">
                                <button disabled={busy} aria-pressed={paymentMode === 'cash'} onClick={() => setPaymentMode('cash')}><Banknote size={17} />Cash</button>
                                <button disabled={busy} aria-pressed={paymentMode === 'upi'} onClick={() => setPaymentMode('upi')}><Smartphone size={16} />UPI</button>
                            </div>
                            <label>Payment reference (optional)
                                <input value={reference} placeholder="Receipt or transaction ID" disabled={busy} onChange={e => setReference(e.target.value)} />
                            </label>
                        </>}
                    </div>
                    <div className="wallet-preview" aria-live="polite">
                        <div>Current balance <b>{lookedUpBalance !== null ? money(lookedUpBalance) : !lookupDigits ? '—' : lookupFailed ? 'Unavailable' : 'Checking…'}</b></div>
                        <div>After {topup ? 'top-up' : 'spend'} <strong>{projected === null ? '—' : projected < 0 ? 'Insufficient funds' : money(projected)}</strong></div>
                    </div>
                    <div className="wallet-confirm">
                        {error && <p role="alert" className="wallet-alert">{error}</p>}
                        {notice && <p role="status">{notice}</p>}
                        <button disabled={!canSave} onClick={submit}>
                            {saving ? 'Saving…' : topup ? `Add ${validAmount ? money(value) + ' ' : ''}to wallet` : `Spend ${validAmount ? money(value) + ' ' : ''}from wallet`}
                            <ArrowUpRight size={17} />
                        </button>
                        <small>{topup ? 'Confirm payment at the counter before adding funds.' : 'This deducts the amount from the customer’s wallet.'}</small>
                    </div>
                </section>
            </div>
        </div>
    );
}
