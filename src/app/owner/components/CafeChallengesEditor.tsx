'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Target, X } from 'lucide-react';
import { ownerApi } from '../ownerApi';

type Challenge = {
    id: string;
    title: string;
    description: string | null;
    kind: 'minutes' | 'visits';
    target: number;
    startsOn: string;
    endsOn: string;
    rewardPoints: number;
    isActive: boolean;
    claims: number;
};

/** YYYY-MM-DD in the browser's own day, which for a café owner is India. */
function localDate(offsetDays = 0): string {
    const date = new Date();
    date.setDate(date.getDate() + offsetDays);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The coming Saturday and Sunday. */
function nextWeekend(): { startsOn: string; endsOn: string } {
    const toSaturday = (6 - new Date().getDay() + 7) % 7;
    return { startsOn: localDate(toSaturday), endsOn: localDate(toSaturday + 1) };
}

const TEMPLATES = [
    { title: 'Weekend grind', description: 'Play 2 hours this weekend', kind: 'minutes' as const, target: 120, rewardPoints: 30, ...nextWeekend() },
    { title: 'Three visits this week', description: 'Come in on 3 different days', kind: 'visits' as const, target: 3, rewardPoints: 40, startsOn: localDate(0), endsOn: localDate(6) },
    { title: 'Monthly marathon', description: 'Play 10 hours this month', kind: 'minutes' as const, target: 600, rewardPoints: 100, startsOn: localDate(0), endsOn: localDate(29) },
];

const emptyForm = { title: '', description: '', kind: 'minutes' as 'minutes' | 'visits', target: '', rewardPoints: '', startsOn: '', endsOn: '' };

function goalText(c: { kind: 'minutes' | 'visits'; target: number }): string {
    if (c.kind === 'visits') return `${c.target} visit${c.target === 1 ? '' : 's'}`;
    return c.target % 60 === 0 ? `${c.target / 60} h played` : `${c.target} min played`;
}

/**
 * Challenges shown on the PCs' Awards screen. Progress comes from completed
 * bookings; a customer who finishes one claims its points from their PC.
 */
export function CafeChallengesEditor({ cafeId }: { cafeId?: string }) {
    const [challenges, setChallenges] = useState<Challenge[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [showForm, setShowForm] = useState(false);
    const [saving, setSaving] = useState(false);
    const [today] = useState(() => localDate(0));

    const load = useCallback(async () => {
        if (!cafeId) return;
        try {
            const res = await fetch(`/api/owner/challenges?cafeId=${encodeURIComponent(cafeId)}`, { credentials: 'include', cache: 'no-store' });
            const data = (await res.json().catch(() => ({}))) as { challenges?: Challenge[]; error?: string };
            if (!res.ok) throw new Error(data.error || 'Could not load challenges');
            setChallenges(data.challenges ?? []);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not load challenges');
        } finally {
            setLoading(false);
        }
    }, [cafeId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once per café; state is set from the response
        void load();
    }, [load]);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await ownerApi('/api/owner/challenges', {
                method: 'POST',
                body: {
                    cafeId,
                    title: form.title,
                    description: form.description,
                    kind: form.kind,
                    // Typed in hours for minutes challenges: that is how people think about play time.
                    target: form.kind === 'minutes' ? Math.round(Number(form.target) * 60) : Number(form.target),
                    rewardPoints: Number(form.rewardPoints),
                    startsOn: form.startsOn,
                    endsOn: form.endsOn,
                },
                fallbackMessage: 'Could not save the challenge',
            });
            setShowForm(false);
            setForm(emptyForm);
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save the challenge');
        } finally {
            setSaving(false);
        }
    };

    const toggle = async (challenge: Challenge) => {
        try {
            await ownerApi('/api/owner/challenges', {
                method: 'POST',
                body: { cafeId, id: challenge.id, isActive: !challenge.isActive },
                fallbackMessage: 'Could not update the challenge',
            });
            await load();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update the challenge');
        }
    };

    const applyTemplate = (t: (typeof TEMPLATES)[number]) => {
        setForm({
            title: t.title,
            description: t.description,
            kind: t.kind,
            target: String(t.kind === 'minutes' ? t.target / 60 : t.target),
            rewardPoints: String(t.rewardPoints),
            startsOn: t.startsOn,
            endsOn: t.endsOn,
        });
        setShowForm(true);
    };

    const input = 'w-full border border-[#f2f0ea]/10 bg-black/30 px-3 py-2 text-[13px] text-[#f2f0ea] outline-none focus:border-[#ff5c2b]/50';

    return (
        <section className="border border-[#f2f0ea]/10 bg-[#111113] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center bg-[#ff5c2b]/15">
                        <Target size={15} className="text-[#ff5c2b]" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-[#f2f0ea]">Challenges on the PCs</h3>
                        <p className="text-[11px] text-[#f2f0ea]/40">
                            A goal with a date on it gets people in on a slow day. Finishers claim the points from their PC.
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        setForm({ ...emptyForm, startsOn: today, endsOn: localDate(6) });
                        setShowForm(true);
                    }}
                    disabled={!cafeId}
                    className="flex items-center gap-1.5 bg-[#ff5c2b] px-3 py-2 text-[12px] font-bold text-black disabled:opacity-40"
                >
                    <Plus size={13} />
                    Add challenge
                </button>
            </div>

            {error && <div className="mb-4 border border-[#ff5c2b]/25 bg-[#ff5c2b]/[0.06] p-3 text-[12px] text-[#ff5c2b]">{error}</div>}

            {showForm && (
                <div className="mb-4 space-y-3 border border-[#f2f0ea]/10 bg-black/20 p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#f2f0ea]">New challenge</span>
                        <button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="text-[#f2f0ea]/50">
                            <X size={14} />
                        </button>
                    </div>
                    <input className={input} placeholder="Name, e.g. Weekend grind" value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    <input className={input} placeholder="What to do, e.g. Play 2 hours this weekend" value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <label className="text-[11px] text-[#f2f0ea]/50">
                            Goal
                            <select className={`${input} mt-1`} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as 'minutes' | 'visits' })}>
                                <option value="minutes">Hours played</option>
                                <option value="visits">Days visited</option>
                            </select>
                        </label>
                        <label className="text-[11px] text-[#f2f0ea]/50">
                            {form.kind === 'minutes' ? 'Hours' : 'Days'}
                            <input className={`${input} mt-1`} inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
                        </label>
                        <label className="text-[11px] text-[#f2f0ea]/50">
                            Points paid
                            <input className={`${input} mt-1`} inputMode="numeric" value={form.rewardPoints} onChange={(e) => setForm({ ...form, rewardPoints: e.target.value })} />
                        </label>
                        <label className="text-[11px] text-[#f2f0ea]/50">
                            From
                            <input type="date" className={`${input} mt-1`} value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} />
                        </label>
                        <label className="text-[11px] text-[#f2f0ea]/50">
                            Until (inclusive)
                            <input type="date" className={`${input} mt-1`} value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} />
                        </label>
                    </div>
                    <p className="text-[11px] text-[#f2f0ea]/40">
                        Only completed bookings count, matched by the customer&apos;s phone number. Points need loyalty switched on above.
                    </p>
                    <button type="button" onClick={save} disabled={saving} className="flex items-center gap-1.5 bg-[#ff5c2b] px-4 py-2 text-[12px] font-bold text-black disabled:opacity-40">
                        {saving && <Loader2 size={12} className="animate-spin" />}
                        Save challenge
                    </button>
                </div>
            )}

            {loading ? (
                <div className="flex items-center gap-2 py-6 text-[12px] text-[#f2f0ea]/40">
                    <Loader2 size={14} className="animate-spin" /> Loading…
                </div>
            ) : challenges.length === 0 && !showForm ? (
                <div className="py-4">
                    <p className="mb-3 text-center text-[12px] text-[#f2f0ea]/40">No challenges yet. Start with one of these:</p>
                    <div className="flex flex-wrap justify-center gap-2">
                        {TEMPLATES.map((t) => (
                            <button
                                key={t.title}
                                type="button"
                                onClick={() => applyTemplate(t)}
                                className="border border-[#f2f0ea]/10 px-3 py-2 text-[12px] text-[#f2f0ea]/70 hover:border-[#ff5c2b]/40 hover:text-[#f2f0ea]"
                            >
                                {t.title}
                                <span className="ml-1.5 text-[11px] text-[#f2f0ea]/40">{t.rewardPoints} pts</span>
                            </button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-2">
                    {challenges.map((c) => {
                        const state = !c.isActive ? 'Off' : c.endsOn < today ? 'Finished' : c.startsOn > today ? 'Starts soon' : 'Running';
                        return (
                            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border border-[#f2f0ea]/10 p-3" style={{ opacity: c.isActive ? 1 : 0.5 }}>
                                <div className="min-w-0">
                                    <div className="text-[13px] font-bold text-[#f2f0ea]">{c.title}</div>
                                    <div className="text-[11px] text-[#f2f0ea]/50">
                                        {goalText(c)} · {c.startsOn} to {c.endsOn} · {c.rewardPoints} pts · {c.claims} claimed
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#f2f0ea]/45">{state}</span>
                                    <button type="button" onClick={() => toggle(c)} className="border border-[#f2f0ea]/15 px-2.5 py-1 text-[11px] text-[#f2f0ea]/70 hover:text-[#f2f0ea]">
                                        {c.isActive ? 'Switch off' : 'Switch on'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
