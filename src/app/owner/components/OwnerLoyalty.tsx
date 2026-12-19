'use client';

import { useCallback, useEffect, useState } from 'react';
import { Chips, Field, Panel, PrimaryButton } from './consoleUi';
import { Trophy, Users, Gift, Target, SlidersHorizontal, Search, Download, Sparkles, History } from 'lucide-react';
import { phoneKey } from '@/lib/phone';
import './wallet.css';
import './loyalty.css';
import { LoyaltyRewardsMenu, type Reward } from './LoyaltyRewardsMenu';
import { CafeChallengesEditor } from './CafeChallengesEditor';

type Settings = {
    enabled: boolean;
    minDailySpend: number;
    pointsPerDay: number;
    rupeesPerPoint: number;
    minRedeemPoints: number;
    /** Days a point lasts after being earned. 0 = never. */
    pointsExpiryDays: number;
};

type Member = {
    phone: string;
    name: string | null;
    balance: number;
    earned: number;
    /** Points collected in the last 30 days; redemptions do not reduce it. */
    earned30d: number;
    /** Points already lost to expiry. Zero while expiry is off. */
    expired: number;
    /** When this member's oldest surviving points lapse, if ever. */
    nextExpiryAt: string | null;
    redeemed: number;
    worthRupees: number;
    lastActivity: string;
};

type RecentEntry = {
    id: string;
    phone: string;
    points: number;
    reason: string;
    note: string | null;
    createdAt: string;
};

interface OwnerLoyaltyProps {
    cafeId?: string;
}

const REASON_LABELS: Record<string, string> = {
    booking: 'Session',
    redeemed: 'Used',
    manual: 'Adjusted',
    bonus: 'Bonus',
    expired: 'Expired',
};

const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * Loyalty points for one café: the rules, who is holding points, and the
 * counter tool for spending them.
 *
 * Points are keyed on phone number rather than account, because most customers
 * are walk-ins who never sign in.
 */
export function OwnerLoyalty({ cafeId }: OwnerLoyaltyProps) {
    return cafeId ? <PointsDesk key={cafeId} cafeId={cafeId} /> : <p>Select a café to manage loyalty.</p>;
}

function PointsDesk({ cafeId }: { cafeId: string }) {
    const [view, setView] = useState('Members');
    const [activity, setActivity] = useState(false);
    const [draft, setDraft] = useState<Settings | null>(null);
    const [settings, setSettings] = useState<Settings>({
        enabled: false,
        minDailySpend: 300,
        pointsPerDay: 5,
        rupeesPerPoint: 1,
        minRedeemPoints: 50,
        pointsExpiryDays: 0,
    });
    const [members, setMembers] = useState<Member[]>([]);
    const [recent, setRecent] = useState<RecentEntry[]>([]);
    const [outstandingPoints, setOutstandingPoints] = useState(0);
    const [outstandingRupees, setOutstandingRupees] = useState(0);
    const [memberCount, setMemberCount] = useState(0);

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const [search, setSearch] = useState('');

    const [rewards, setRewards] = useState<Reward[]>([]);
    const [chosenRewardId, setChosenRewardId] = useState('');
    const [redeemPhone, setRedeemPhone] = useState('');
    const [redeemPoints, setRedeemPoints] = useState('');
    const [redeemMode, setRedeemMode] = useState<'redeemed' | 'bonus'>('redeemed');
    const [redeeming, setRedeeming] = useState(false);
    const showRules = view === 'Rules';

    const load = useCallback(async () => {
        if (!cafeId) return;

        setLoading(true);
        try {
            const res = await fetch(`/api/owner/loyalty?cafeId=${encodeURIComponent(cafeId)}`, {
                credentials: 'include',
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not load points');

            setSettings(data.settings);
            setMembers(Array.isArray(data.members) ? data.members : []);
            setRecent(Array.isArray(data.recent) ? data.recent : []);
            setOutstandingPoints(Number(data.outstandingPoints) || 0);
            setOutstandingRupees(Number(data.outstandingRupees) || 0);
            setMemberCount(Number(data.memberCount) || 0);
            setError(null);

            // The counter needs the menu to hand anything over, so it is loaded
            // with the rest rather than only when the menu section is opened.
            const rewardsRes = await fetch(
                `/api/owner/loyalty/rewards?cafeId=${encodeURIComponent(cafeId)}`,
                { credentials: 'include' }
            );
            if (rewardsRes.ok) {
                const rewardsData = await rewardsRes.json();
                setRewards(
                    (Array.isArray(rewardsData.rewards) ? rewardsData.rewards : []).filter(
                        (reward: Reward) => reward.isActive
                    )
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load points');
        } finally {
            setLoading(false);
        }
    }, [cafeId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
        load();
    }, [load]);

    const saveSettings = async () => {
        if (!draft) return;

        setSaving(true);
        setNotice(null);
        try {
            const res = await fetch('/api/owner/loyalty', {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cafeId, ...draft }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not save');

            setSettings(data.settings); setDraft(null); setNotice('Rules saved.');
            setError(null);
            load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save');
        } finally {
            setSaving(false);
        }
    };

    const submitPoints = async () => {
        if (!cafeId) return;

        setRedeeming(true);
        setNotice(null);
        try {
            const res = await fetch('/api/owner/loyalty', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cafeId,
                    phone: redeemPhone,
                    // A reward carries its own price; only the free-form modes
                    // send a number.
                    ...(redeemMode === 'redeemed' && chosenRewardId
                        ? { rewardId: chosenRewardId }
                        : { points: Number(redeemPoints), reason: redeemMode }),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not apply points');

            setNotice(
                data.reward
                    ? `Redeemed. Give the player ${data.reward}.`
                    : redeemMode === 'redeemed'
                      ? `Done — give ₹${data.rupeesOff} off this session.`
                      : `Added ${redeemPoints} points.`
            );
            setRedeemPhone('');
            setRedeemPoints('');
            setChosenRewardId('');
            setError(null);
            load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not apply points');
        } finally {
            setRedeeming(false);
        }
    };

    const term = search.trim().toLowerCase();
    const digits = term.replace(/\D/g, '').slice(-10);
    const names = new Map(members.map(m => [m.phone, m.name]));
    const matches = (number: string) => !term || (digits && number.includes(digits)) || names.get(number)?.toLowerCase().includes(term);
    const visibleMembers = members.filter(m => matches(m.phone));
    const entries = recent.filter(e => matches(e.phone));
    const bonus = redeemMode === 'bonus';
    const reward = !bonus && rewards.find(r => r.id === chosenRewardId);
    const cost = reward ? reward.pointsCost : Number(redeemPoints);
    const member = members.find(m => m.phone === phoneKey(redeemPhone));
    const minimum = settings.minRedeemPoints || 50;
    const warning = cost > 0 && !bonus && !reward && cost < minimum ? `Minimum discount redemption is ${minimum} points.`
        : member && !bonus && cost > member.balance ? 'Insufficient points.' : '';
    const choose = (number: string, action: 'bonus' | 'redeemed') => {
        setRedeemPhone(number);
        setRedeemMode(action);
        setChosenRewardId('');
        setRedeemPoints('');
        setNotice(null);
    };
    const rules = draft ?? settings;

    // The rule is easy to misread as "per visit", so it is spelled out with the
    // owner's own numbers rather than left abstract.
    const cheapestReward = rewards.length
        ? Math.min(...rewards.map((reward) => reward.pointsCost))
        : 0;
    const daysToCheapest =
        cheapestReward > 0 && settings.pointsPerDay > 0
            ? Math.ceil(cheapestReward / settings.pointsPerDay)
            : 0;

    const exportLoyaltyCsv = () => {
        const header = ['Member', 'Phone', 'Balance', 'Worth', 'Earned', 'Earned 30d', 'Redeemed', 'Last seen'];
        const rows = visibleMembers.map((m) => [
            m.name || '', m.phone, String(m.balance), String(m.worthRupees),
            String(m.earned), String(m.earned30d), String(m.redeemed), m.lastActivity || '',
        ]);
        const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
        const csv = [header, ...rows].map((cols) => cols.map(escape).join(',')).join('\n');
        const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `loyalty-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="loyalty">
            <nav aria-label="Loyalty sections">
                {[{title:'Members', Icon:Users},{title:'Rewards', Icon:Gift},{title:'Challenges', Icon:Target},{title:'Rules', Icon:SlidersHorizontal}].map(({title,Icon}) =>
                    <button key={title} aria-pressed={view === title} disabled={saving || redeeming}
                        onClick={() => {setView(title); setNotice(null);}}>
                        <Icon size={17}/>{title}
                    </button>)}
            </nav>
            {error && <p role="alert">{error}</p>}
            {notice && showRules && <p role="status">{notice}</p>}
            {view === 'Members' && <div className="wallet-desk">
                <section className="wallet-overview">
                    <div className="wallet-held"><h3><Trophy size={18}/>Points outstanding</h3>
                        <strong>{outstandingPoints.toLocaleString('en-IN')}</strong><small>₹{outstandingRupees.toLocaleString('en-IN')} in future discounts</small></div>
                    <div><h3><Sparkles size={17}/>Daily earning</h3><strong>{settings.enabled ? '+' + settings.pointsPerDay + ' pts' : 'Off'}</strong>
                        <small>Once per day on {settings.minDailySpend ? '₹' + settings.minDailySpend + ' or more' : 'any spend'}</small></div>
                    <div><h3><Gift size={17}/>First reward</h3><strong>{cheapestReward ? cheapestReward + ' pts' : '—'}</strong>
                        <small>{daysToCheapest ? daysToCheapest + ' qualifying days at this rate' : 'Set up rewards and daily points'}</small></div>
                </section>
                <div className="wallet-layout">
                    <section className="wallet-book">
                        <header>
                            <div className="wallet-switch">
                                <button aria-pressed={!activity} onClick={() => setActivity(false)}><Users size={16}/>Members <span>{members.length}</span></button>
                                <button aria-pressed={activity} onClick={() => setActivity(true)}><History size={16}/>Activity</button>
                            </div>
                            {!activity && <button disabled={!visibleMembers.length} onClick={exportLoyaltyCsv}><Download size={15}/>Export CSV</button>}
                        </header>
                        <div className="wallet-find"><label><Search size={16}/><input type="search" aria-label="Find a member" placeholder="Search name or phone" value={search} onChange={e => setSearch(e.target.value)}/></label></div>
                        {activity ? entries.map(e => <article key={e.id} className="wallet-entry" data-credit={e.points >= 0}>
                            <i><Sparkles size={16}/></i><div><b>{names.get(e.phone) || e.phone}</b><small>{REASON_LABELS[e.reason] || e.reason} {e.note}</small></div>
                            <time>{formatDate(e.createdAt)}</time><strong>{e.points > 0 && '+'}{e.points} pts</strong>
                        </article>) : visibleMembers.map(m =>
                            <article key={m.phone} className="loy-row" data-selected={m === member}>
                                <div className="wallet-player"><i>{m.name?.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase() || 'P'}</i>
                                    <div><b>{m.name || 'Player'}</b><small>{m.phone}</small></div></div>
                                <div><b>{m.balance} pts · ₹{m.worthRupees}</b><small>{m.earned} earned · {m.redeemed} used</small></div>
                                <div><b>+{m.earned30d} in 30d</b><small title={m.expired + ' expired'}>{m.nextExpiryAt ? 'Expires ' + formatDate(m.nextExpiryAt) : 'No expiry'}</small></div>
                                <div className="wallet-actions">{(['redeemed','bonus'] as const).map(action =>
                                    <button key={action} disabled={redeeming} onClick={() => {
                                        choose(m.phone,action);
                                        document.getElementById('points-counter')?.scrollIntoView({block:'nearest'});
                                    }}>{action === 'bonus' ? '+ Give' : 'Redeem'}</button>)}</div>
                            </article>)}
                        {!(activity ? entries.length : visibleMembers.length) && <p className="wallet-empty">{loading ? 'Loading…' : term ? 'No matching records.' : 'No points activity yet.'}</p>}
                        <footer>{activity ? 'Latest ' + recent.length + ' entries' : memberCount + ' members with points available'}</footer>
                    </section>
                    <section className="wallet-counter" id="points-counter">
                        <header><h2>Points counter</h2><div className="wallet-switch">
                            <button disabled={redeeming} aria-pressed={!bonus} onClick={()=>choose(redeemPhone,'redeemed')}>Redeem</button>
                            <button disabled={redeeming} aria-pressed={bonus} onClick={()=>choose(redeemPhone,'bonus')}>Give points</button>
                        </div></header>
                        <fieldset disabled={redeeming} className="wallet-fields">
                            <label>Member phone<input type="tel" placeholder="10-digit mobile number" value={redeemPhone} onChange={e=>choose(e.target.value, redeemMode)}/></label>
                            {member && <div className="wallet-identity"><b>{member.name || member.phone}</b><span>{member.balance} pts available</span></div>}
                            {!bonus && <label>Redeem for<select value={chosenRewardId} onChange={e=>{setChosenRewardId(e.target.value);setRedeemPoints('');}}>
                                <option value="">Bill discount</option>
                                {rewards.map(r=><option key={r.id} value={r.id}>{r.name} · {r.pointsCost} pts</option>)}
                            </select></label>}
                            {!reward && <label>Points<input type="number" min="1" placeholder={bonus ? 'Enter points' : 'Minimum ' + minimum} value={redeemPoints} onChange={e=>setRedeemPoints(e.target.value)}/></label>}
                        </fieldset>
                        <div className="wallet-preview" aria-live="polite">
                            <div>{bonus ? 'Bonus' : reward ? reward.name : 'Bill discount'}<b>{bonus || reward ? cost + ' pts' : '₹' + Math.floor(cost * settings.rupeesPerPoint)}</b></div>
                            <div>Balance after<strong>{member && !warning ? member.balance + (bonus ? cost : -cost) + ' pts' : '—'}</strong></div>
                            {warning && <p className="wallet-alert">{warning}</p>}
                        </div>
                        <div className="wallet-confirm">
                            {notice && <p role="status">{notice}</p>}
                            <button disabled={loading || redeeming || !phoneKey(redeemPhone) || !Number.isSafeInteger(cost) || cost <= 0 || !!warning || (!!chosenRewardId && !reward)} onClick={submitPoints}>
                                {redeeming ? 'Saving…' : (bonus ? 'Give' : 'Redeem') + (cost > 0 ? ' ' + cost : '') + ' points'}
                            </button>
                            <small>1 point = ₹{settings.rupeesPerPoint} · {settings.pointsExpiryDays ? settings.pointsExpiryDays + ' days to expiry' : 'No expiry'}</small>
                        </div>
                    </section>
                </div>
            </div>}
            {view === 'Rewards' && <LoyaltyRewardsMenu cafeId={cafeId} onChanged={load}/>}
            {view === 'Challenges' && <CafeChallengesEditor cafeId={cafeId}/>}
            {showRules && (
                <Panel className="loy-rules flex flex-col gap-4 px-4 py-4">
                    <h2>How players earn and spend points</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {[
                            { label: 'POINTS PER DAY', key: 'pointsPerDay' as const },
                            { label: 'MIN DAILY SPEND', key: 'minDailySpend' as const },
                            { label: 'A POINT IS WORTH ₹', key: 'rupeesPerPoint' as const },
                            { label: 'MIN POINTS TO REDEEM', key: 'minRedeemPoints' as const },
                            { label: 'POINTS EXPIRE AFTER (DAYS)', key: 'pointsExpiryDays' as const },
                        ].map((entry) => (
                            <div key={entry.key} className="flex flex-col gap-1.5">
                                <span className="font-mono text-[9.5px] tracking-[0.16em] text-[#f2f0ea]/[0.42]">
                                    {entry.label}
                                </span>
                                <Field
                                    type="number"
                                    value={String(rules[entry.key])}
                                    onChange={(value) =>
                                        setDraft({ ...rules, [entry.key]: Number(value) || 0 })
                                    }
                                />
                            </div>
                        ))}
                    </div>

                    <span className="font-mono text-[10.5px] leading-relaxed text-[#f2f0ea]/45">
                        {rules.pointsExpiryDays > 0 ? (
                            <>
                                <span className="text-[#ff5c2b]">Points expire.</span>{' '}
                                A point is lost {rules.pointsExpiryDays} days after it is earned,
                                including points collected before you set this. Redeeming spends the
                                oldest points first. Set it back to 0 and they come back — nothing is
                                deleted from the ledger.
                            </>
                        ) : (
                            <>Points never expire. Set a number of days above to change that.</>
                        )}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                        <Chips
                            items={[
                                { id: 'on', label: 'SCHEME ON' },
                                { id: 'off', label: 'SCHEME OFF' },
                            ]}
                            active={rules.enabled ? 'on' : 'off'}
                            onPick={(id) => setDraft({ ...rules, enabled: id === 'on' })}
                        />
                        <span className="min-w-[10px] flex-1" />
                        {draft && <button disabled={saving} onClick={() => setDraft(null)}>Discard changes</button>}
                        <PrimaryButton onClick={saveSettings} disabled={saving || loading || !draft}>
                            {saving ? 'SAVING…' : 'SAVE RULES'}
                        </PrimaryButton>
                    </div>
                </Panel>
            )}

        </div>
    );
}
