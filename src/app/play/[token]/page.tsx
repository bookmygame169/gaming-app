'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { UpiAppGrid, UpiManualPay } from '@/components/UpiPayPanel';
import type { UpiAppOption } from '@/lib/upi';

type PlayOption = { durationMinutes: number; price: number };

type PendingUpi = {
    bookingId: string;
    station: string;
    durationMinutes: number;
    amount: number;
    upi: {
        payeeName: string;
        payeeUpiId: string;
        url: string;
        chooserUrl: string;
        apps: UpiAppOption[];
    };
};

type PlayInfo = {
    station: string;
    cafeName: string;
    online: boolean;
    alreadyUnlocked: boolean;
    walletBalance: number;
    planHours: number;
    planUnlimited: boolean;
    options: PlayOption[];
};

/** "PS5" for a ps5-* station, otherwise "PC". */
function machineWord(station: string | undefined): string {
    return /^ps5[-_]/i.test(station || '') ? 'PS5' : 'PC';
}

/**
 * What a customer sees after scanning the code on a locked PC, or the printed
 * sticker on a PS5 (via /play/s/<code>).
 *
 * Written for someone standing up, holding a phone, wanting to sit down. The
 * whole screen is which machine, what it costs, and one tap — anything else
 * belongs on a page they visit deliberately rather than one they arrive at by
 * pointing a camera at a monitor.
 */
export default function PlayPage() {
    const params = useParams<{ token: string }>();
    const router = useRouter();
    const token = params?.token;

    const [info, setInfo] = useState<PlayInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [starting, setStarting] = useState<number | null>(null);
    const [done, setDone] = useState<{ minutes: number; station: string } | null>(null);
    const [onPlan, setOnPlan] = useState<{
        station: string;
        hoursOnPlan: number;
        unlimited: boolean;
    } | null>(null);

    // The UPI half. Once a session is pending the page stops being a price list
    // and becomes one thing: get this payment confirmed.
    // Choosing how long and choosing how to pay are two questions, asked one at
    // a time. Two buttons on every price row made the customer answer both at
    // once, off a grid of six.
    const [chosen, setChosen] = useState<PlayOption | null>(null);

    const [pending, setPending] = useState<PendingUpi | null>(null);
    const [claimed, setClaimed] = useState(false);
    const [handedOff, setHandedOff] = useState(false);

    // True when the session on screen was already waiting before this scan.
    // Worth saying out loud - otherwise resuming looks like the tap did nothing.
    const [resumed, setResumed] = useState(false);
    const [rejected, setRejected] = useState<string | null>(null);
    const [givenUp, setGivenUp] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    /**
     * The signed-in customer's access token.
     *
     * Sent as a bearer header, not as a cookie. The browser client keeps its
     * session in localStorage, so `credentials: "include"` sends nothing the
     * server can identify anyone by - which is why every scan came back
     * unauthorised and bounced to the login page. It is stated at the top of
     * lib/userAuth.ts; I did not read it.
     */
    const accessToken = useCallback(async () => {
        const { data } = await supabase.auth.getSession();
        return data?.session?.access_token ?? null;
    }, []);

    /**
     * Sends the customer to sign in, and arranges for them to come back here.
     *
     * Through sessionStorage rather than a query parameter: the login page
     * ignores ?redirect and the auth callback reads "redirectAfterLogin", which
     * until now nothing ever wrote - so every sign-in landed on the home page.
     * Someone standing at a machine would have had to find their own way back.
     */
    const signIn = useCallback(() => {
        try {
            sessionStorage.setItem('redirectAfterLogin', `/play/${token}`);
        } catch {
            // Private mode, or storage full. Losing the return trip is worth
            // less than blocking the sign-in.
        }

        router.replace('/login');
    }, [router, token]);

    const load = useCallback(async () => {
        if (!token) return;

        try {
            const bearer = await accessToken();

            if (!bearer) {
                signIn();
                return;
            }

            const res = await fetch(`/api/play/${encodeURIComponent(token)}`, {
                headers: { Authorization: `Bearer ${bearer}` },
            });

            if (res.status === 401) {
                signIn();
                return;
            }

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not read that code');

            setInfo(data as PlayInfo);
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not read that code');
        } finally {
            setLoading(false);
        }
    }, [token, accessToken, signIn]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
        load();
    }, [load]);

    const start = async (option: PlayOption, method: 'wallet' | 'upi') => {
        if (!token || starting !== null) return;

        setStarting(option.durationMinutes);
        setError(null);

        try {
            const bearer = await accessToken();

            if (!bearer) {
                signIn();
                return;
            }

            const res = await fetch(`/api/play/${encodeURIComponent(token)}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${bearer}`,
                },
                body: JSON.stringify({ durationMinutes: option.durationMinutes, method }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not start the session');

            if (data.pending) {
                setPending(data as PendingUpi);
                setResumed(Boolean(data.resumed));
                // A resumed session has already been told to the café, so it
                // goes straight to waiting rather than asking them to pay twice.
                setClaimed(Boolean(data.resumed));
                return;
            }

            setDone({ minutes: option.durationMinutes, station: data.station });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not start the session');
        } finally {
            setStarting(null);
        }
    };

    /**
     * Start on hours the member already owns.
     *
     * Deliberately asks for no length. A member who picks "1 hour" and leaves
     * after twenty minutes used to lose the other forty - the hours came off
     * the moment they started. Nothing is deducted now: the plan's timer runs,
     * and only the minutes actually played are settled when they press End
     * session on the PC.
     */
    const startOnPlan = async () => {
        if (!token || starting !== null) return;

        setStarting(-1);
        setError(null);

        try {
            const bearer = await accessToken();
            if (!bearer) {
                signIn();
                return;
            }

            const res = await fetch(`/api/play/${encodeURIComponent(token)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
                body: JSON.stringify({ method: 'plan' }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Could not start the session');

            setOnPlan({
                station: data.station,
                hoursOnPlan: data.hoursOnPlan,
                unlimited: data.unlimited === true,
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not start the session');
        } finally {
            setStarting(null);
        }
    };

    const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

    /**
     * Opens the UPI app the customer tapped.
     *
     * Never a generic upi:// link: that goes to whichever app they once set as
     * default, which on a lot of phones is WhatsApp, with no chance to pick
     * Paytm or FamPay. Each button uses that app's own address.
     */
    const openNamedApp = useCallback((app: UpiAppOption) => {
        setHandedOff(true);
        window.location.href = isAndroid ? app.androidHref : app.href;
    }, [isAndroid]);

    /**
     * Tells the café a payment is on its way.
     *
     * The reference is the short booking id, which the customer never has to
     * read or type: it is already in the note attached to the payment, so the
     * owner sees the same string in their bank app and on the claim. Asking
     * someone standing at a locked PC to copy a twelve digit UTR across from
     * another app was a step that could only go wrong.
     */
    const raiseClaim = useCallback(async (session: PendingUpi) => {
        setSubmitting(true);

        try {
            const bearer = await accessToken();
            if (!bearer) {
                setError('Please sign in again, then tap I have paid.');
                return;
            }

            const res = await fetch(`/api/bookings/${session.bookingId}/payment-claim`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${bearer}`,
                },
                body: JSON.stringify({
                    reference: session.bookingId.slice(0, 8).toUpperCase(),
                }),
            });

            const data = await res.json().catch(() => ({}));

            // Already claimed is not a failure. Coming back to the app twice is
            // an ordinary thing to do.
            if (res.ok || res.status === 409) {
                setClaimed(true);
                setError(null);
                return;
            }

            setError(typeof data.error === 'string' ? data.error : 'Could not tell the café you paid. Try again.');
        } catch {
            setError('Could not tell the café you paid. Check your connection and try again.');
        } finally {
            setSubmitting(false);
        }
    }, [accessToken]);

    const abandon = async () => {
        if (!pending || submitting) return;

        setSubmitting(true);

        try {
            const bearer = await accessToken();
            if (!bearer) return;

            await fetch(`/api/play/session/${pending.bookingId}/cancel`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${bearer}` },
            });

            setPending(null);
            setClaimed(false);
            setResumed(false);
            setChosen(null);
            load();
        } catch {
            setError('Could not cancel that. Please ask at the counter.');
        } finally {
            setSubmitting(false);
        }
    };

    /**
     * Notices the customer coming back from their payment app.
     *
     * Leaving for another app hides this page; returning shows it again. That
     * is the only signal available that they went to pay, and it is enough -
     * whether money actually arrived is the owner's call either way.
     */
    useEffect(() => {
        if (!pending || !handedOff || claimed) return;

        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                raiseClaim(pending);
            }
        };

        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [pending, handedOff, claimed, raiseClaim]);

    /**
     * Watches for the café confirming the payment.
     *
     * Polled rather than pushed: this runs for a few minutes at most, on one
     * phone at a time, and a socket held open for that would be more moving
     * parts than the problem deserves.
     */
    useEffect(() => {
        if (!pending || done || rejected) return;

        let cancelled = false;

        const check = async () => {
            const bearer = await accessToken();
            if (!bearer || cancelled) return;

            try {
                const res = await fetch(`/api/play/session/${pending.bookingId}`, {
                    headers: { Authorization: `Bearer ${bearer}` },
                });
                const data = await res.json().catch(() => ({}));
                if (cancelled || !res.ok) return;

                if (data.state === 'started') {
                    setDone({ minutes: pending.durationMinutes, station: pending.station });
                } else if (data.state === 'rejected') {
                    setRejected(data.note || null);
                } else {
                    setGivenUp(Boolean(data.givenUp));
                }
            } catch {
                // A dropped poll is not worth showing anyone. The next one is
                // four seconds away.
            }
        };

        check();
        const timer = setInterval(check, 4000);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [pending, done, rejected, accessToken]);

    if (loading) {
        return (
            <Shell>
                <p className="m-0 py-20 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">READING THE CODE…</p>
            </Shell>
        );
    }

    if (onPlan) {
        return (
            <Shell label="YOU'RE IN">
                <Unlocked station={onPlan.station} line="Playing on your plan. Nothing has come off it yet." />
                <div className="mt-4 border border-[#f2f0ea]/[0.16] p-3 sm:p-5">
                    <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">WHEN YOU FINISH</div>
                    <p className="m-0 mt-2 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/70">
                        {machineWord(onPlan.station) === 'PS5' ? (
                            <>
                                Put the PS5 in <span className="font-bold text-[#f2f0ea]">rest mode</span> (hold the PS
                                button → Power → Enter Rest Mode)
                            </>
                        ) : (
                            <>
                                Press <span className="font-bold text-[#f2f0ea]">End session</span> on the PC
                            </>
                        )}
                        {onPlan.unlimited ? (
                            <>
                                {' '}so the next person can use it. Your membership is{' '}
                                <span className="font-bold text-[#d8ff3c]">unlimited</span> — playing costs you nothing.
                            </>
                        ) : (
                            <>
                                . Only the time you actually played comes off your{' '}
                                <span className="font-bold text-[#d8ff3c]">{onPlan.hoursOnPlan}h</span> — the rest stays for next time.
                            </>
                        )}
                    </p>
                </div>
            </Shell>
        );
    }

    if (done) {
        return (
            <Shell label="YOU'RE IN">
                <Unlocked
                    station={done.station}
                    line={
                        machineWord(done.station) === 'PS5'
                            ? `${done.minutes} minutes, starting now. The PS5 is switching on — pick up the controller. Leaving it in rest mode for 3 minutes ends your session.`
                            : `${done.minutes} minutes, starting now. Sit down and pick a game.`
                    }
                />
            </Shell>
        );
    }

    if (rejected) {
        return (
            <Shell label="PAYMENT">
                <div className="border border-[#ff5c2b]/50 bg-[#ff5c2b]/[0.08] p-3 sm:p-6">
                    <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#ff5c2b]">NOT CONFIRMED</div>
                    <h1 className="m-0 mt-3 text-[17px] sm:text-[32px] font-black uppercase leading-[0.95] tracking-[-0.03em]">
                        Payment not found
                    </h1>
                    <p className="m-0 mt-3 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/70">
                        {rejected || 'The café could not find that payment.'}
                    </p>
                    <p className="m-0 mt-4 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">
                        Show the payment at the counter — they can start your session there.
                    </p>
                </div>
            </Shell>
        );
    }

    if (pending) {
        return (
            <Shell label="PAY TO START">
                <div className="border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.05] p-3 sm:p-5">
                    <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">
                        {pending.station.toUpperCase()} · {pending.durationMinutes} MIN
                    </div>
                    <div className="mt-3 text-[31px] sm:text-[56px] font-black leading-none tracking-[-0.04em]">₹{pending.amount}</div>
                    <div className="mt-3 text-[14px] sm:text-[15px] font-bold">{pending.upi.payeeName}</div>
                    <div className="mt-0.5 truncate font-mono text-xs text-[#f2f0ea]/45">{pending.upi.payeeUpiId}</div>
                </div>

                {error && <div className="mt-4"><Problem message={error} /></div>}

                {!claimed ? (
                    <div className="mt-7">
                        <div className="mb-3 flex items-baseline justify-between gap-3">
                            <h2 className="m-0 text-[15px] sm:text-[20px] font-black uppercase tracking-[-0.01em]">Choose your UPI app</h2>
                            <span className="font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">OPENS THAT APP ONLY</span>
                        </div>

                        <UpiAppGrid apps={pending.upi.apps} isAndroid={isAndroid} onOpen={openNamedApp} />

                        <div className="mt-4">
                            <UpiManualPay
                                payeeUpiId={pending.upi.payeeUpiId}
                                amount={pending.amount}
                                paymentUrl={pending.upi.url}
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => raiseClaim(pending)}
                            disabled={submitting}
                            className="mt-5 w-full bg-[#d8ff3c] px-5 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 disabled:opacity-40"
                        >
                            {submitting ? 'TELLING THE CAFÉ…' : 'I HAVE PAID →'}
                        </button>
                        <p className="m-0 mt-2.5 text-center font-mono text-[11px] tracking-[0.08em] text-[#f2f0ea]/45">
                            Pay first, then tap this. The {machineWord(pending.station)} unlocks when the café confirms.
                        </p>
                    </div>
                ) : (
                    <div className="mt-6 border border-[#facc15]/40 bg-[#facc15]/[0.06] p-3 sm:p-6">
                        <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#facc15]">
                            <span className="block h-2 w-2 animate-pulse bg-[#facc15]" />
                            WAITING FOR THE CAFÉ
                        </div>
                        <p className="m-0 mt-3 text-[14px] sm:text-[24px] font-black uppercase leading-tight tracking-[-0.02em]">
                            Keep this screen open
                        </p>
                        <p className="m-0 mt-2 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/65">
                            {pending.station.toUpperCase()} unlocks by itself the moment they confirm.
                        </p>
                        <div className="mt-5 h-1.5 overflow-hidden bg-[#f2f0ea]/10">
                            <div className="h-full w-1/2 animate-[pulse_1.4s_ease-in-out_infinite] bg-[#facc15]" />
                        </div>

                        {resumed && (
                            <p className="m-0 mt-5 text-[13px] text-[#f2f0ea]/55">
                                You already had a payment waiting for this {machineWord(pending.station)} — you have not been charged twice.
                            </p>
                        )}

                        {givenUp && (
                            <div className="mt-5">
                                <Problem message="This is taking longer than usual. Please ask at the counter — your payment is safe and they can start your session." />
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={abandon}
                            disabled={submitting}
                            className="mt-6 border-[1.5px] border-[#f2f0ea]/25 px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea] disabled:opacity-40"
                        >
                            {submitting ? 'CANCELLING…' : 'CANCEL AND START AGAIN'}
                        </button>
                    </div>
                )}
            </Shell>
        );
    }

    if (!info) {
        return (
            <Shell>
                <Problem message={error || 'Could not read that code'} />
                <p className="m-0 mt-4 font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/45">
                    CODES LAST A COUPLE OF MINUTES.
                </p>
                <button
                    type="button"
                    onClick={() => router.replace('/scan')}
                    className="mt-5 w-full bg-[#d8ff3c] px-5 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                >
                    SCAN AGAIN →
                </button>
            </Shell>
        );
    }

    const canPlay = info.online && !info.alreadyUnlocked;

    // A plan worth starting on, whether it is hours or a month of them. These
    // used to be two comparisons against planHours, which is zero on an
    // unlimited plan by design - so the member with the best plan we sell was
    // the one person the scan refused to offer it to.
    const hasPlan = info.planUnlimited || info.planHours > 0;

    const durationTile =
        'flex flex-col gap-2 border-b border-r border-[#f2f0ea]/10 p-4 text-left transition-colors hover:bg-[#d8ff3c]/[0.06]';

    return (
        <Shell label={info.cafeName.toUpperCase()}>
            <h1 className="m-0 text-[22px] sm:text-[clamp(33px,9vw,64px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
                {info.station.toUpperCase()}
            </h1>

            <div className="mt-5 grid grid-cols-2 border-l border-t border-[#f2f0ea]/10">
                <div className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-4 py-3">
                    <div className="font-mono text-[10.5px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">WALLET</div>
                    <div className="mt-1 text-[14px] sm:text-[22px] font-black">₹{info.walletBalance}</div>
                </div>
                <div className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-4 py-3">
                    <div className="font-mono text-[10.5px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">PLAN</div>
                    <div className="mt-1 text-[14px] sm:text-[22px] font-black" style={{ color: hasPlan ? '#d8ff3c' : 'rgba(242,240,234,0.4)' }}>
                        {info.planUnlimited ? 'Unlimited' : hasPlan ? `${info.planHours}h left` : 'None'}
                    </div>
                </div>
            </div>

            {error && <div className="mt-4"><Problem message={error} /></div>}

            {!info.online && (
                <div className="mt-4">
                    <Problem message={`That ${machineWord(info.station)} is not responding. Please ask at the counter.`} />
                </div>
            )}

            {info.online && info.alreadyUnlocked && (
                <div className="mt-4">
                    <Problem message={`That ${machineWord(info.station)} is already unlocked and in use.`} />
                </div>
            )}

            {/* A member starts here and is asked nothing else. Picking a length
                is what used to cost them the part they did not sit through, so
                for somebody with hours in hand it is not a question worth
                asking - they play, then press End session. Buying time stays
                below, for topping up or for a longer stretch than they hold. */}
            {canPlay && !chosen && hasPlan && (
                <>
                    <Heading>{info.planUnlimited ? 'Your membership covers this' : 'You have hours on your plan'}</Heading>
                    <button
                        type="button"
                        onClick={startOnPlan}
                        disabled={starting !== null}
                        className="flex w-full items-center justify-between gap-3 bg-[#d8ff3c] px-5 py-4 text-left text-[#0b0b0c] transition-[filter] hover:brightness-110 disabled:opacity-50"
                    >
                        <span>
                            <span className="block text-[14px] sm:text-[17px] font-black uppercase tracking-[0.02em]">
                                {starting === -1 ? 'Starting…' : 'Start playing →'}
                            </span>
                            <span className="mt-0.5 block text-[13px] font-semibold opacity-75">
                                {info.planUnlimited
                                    ? 'Play as long as you like — nothing comes off'
                                    : 'Play as long as you like — only what you use comes off'}
                            </span>
                        </span>
                        <span className="shrink-0 text-right text-[14px] sm:text-[24px] font-black leading-none">
                            {info.planUnlimited ? '∞' : `${info.planHours}h`}
                        </span>
                    </button>

                    <Heading>Or buy time</Heading>
                    <div className="grid grid-cols-2 border-l border-t border-[#f2f0ea]/10">
                        {info.options.map((option) => (
                            <button
                                key={option.durationMinutes}
                                type="button"
                                onClick={() => setChosen(option)}
                                className={durationTile}
                            >
                                <span className="text-[16px] sm:text-[26px] font-black leading-none">
                                    {option.durationMinutes}
                                    <span className="ml-1 font-mono text-xs font-normal text-[#f2f0ea]/45">MIN</span>
                                </span>
                                <span className="text-[15px] sm:text-[16px] font-black text-[#d8ff3c]">₹{option.price}</span>
                            </button>
                        ))}
                    </div>
                </>
            )}

            {canPlay && !chosen && !hasPlan && (
                <>
                    <Heading>How long?</Heading>
                    <div className="grid grid-cols-2 border-l border-t border-[#f2f0ea]/10">
                        {info.options.map((option) => {
                            const hoursWanted = option.durationMinutes / 60;
                            const fromPlan = Math.min(info.planHours, hoursWanted);
                            const cash = Math.round(option.price * ((hoursWanted - fromPlan) / hoursWanted));
                            const coveredByPlan = cash === 0;

                            return (
                                <button
                                    key={option.durationMinutes}
                                    type="button"
                                    onClick={() => setChosen(option)}
                                    className={durationTile}
                                >
                                    <span className="text-[16px] sm:text-[26px] font-black leading-none">
                                        {option.durationMinutes}
                                        <span className="ml-1 font-mono text-xs font-normal text-[#f2f0ea]/45">MIN</span>
                                    </span>
                                    {coveredByPlan ? (
                                        <span className="font-mono text-[11px] tracking-[0.12em] text-[#d8ff3c]">ON YOUR PLAN</span>
                                    ) : (
                                        <span className="text-[15px] sm:text-[16px] font-black text-[#d8ff3c]">₹{option.price}</span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </>
            )}

            {canPlay && chosen && (() => {
                const hoursWanted = chosen.durationMinutes / 60;
                const fromPlan = Math.min(info.planHours, hoursWanted);
                const cash = Math.round(chosen.price * ((hoursWanted - fromPlan) / hoursWanted));
                const coveredByPlan = cash === 0;
                const affordable = cash <= info.walletBalance;
                const busy = starting !== null;

                const lime = 'bg-[#d8ff3c] text-[#0b0b0c] hover:brightness-110';
                const outline = 'border-[1.5px] border-[#f2f0ea]/25 text-[#f2f0ea] hover:border-[#f2f0ea]';

                return (
                    <>
                        <button
                            type="button"
                            onClick={() => setChosen(null)}
                            className="mt-7 border-[1.5px] border-[#f2f0ea]/25 px-4 py-2.5 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
                        >
                            ← {chosen.durationMinutes} MIN · CHANGE
                        </button>

                        <Heading>Pay and start</Heading>

                        <div className="space-y-3">
                            <button
                                type="button"
                                onClick={() => start(chosen, 'wallet')}
                                disabled={busy || !affordable}
                                className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-[filter,border-color] disabled:opacity-50 ${
                                    affordable ? lime : outline
                                }`}
                            >
                                <span>
                                    <span className="block text-[14px] sm:text-[17px] font-black uppercase tracking-[0.02em]">
                                        {coveredByPlan ? 'Start on my plan' : 'Wallet'}
                                    </span>
                                    <span className="mt-0.5 block text-[13px] font-semibold opacity-75">
                                        {coveredByPlan
                                            ? 'Unlocks immediately'
                                            : affordable
                                                ? `₹${cash} of ₹${info.walletBalance} · unlocks immediately`
                                                : `Need ₹${cash} · you have ₹${info.walletBalance}`}
                                    </span>
                                </span>
                                <span className="text-[14px] sm:text-[22px] font-black">{coveredByPlan ? '' : `₹${cash}`}</span>
                            </button>

                            {!coveredByPlan && (
                                <button
                                    type="button"
                                    onClick={() => start(chosen, 'upi')}
                                    disabled={busy}
                                    className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-[filter,border-color] disabled:opacity-40 ${
                                        affordable ? outline : lime
                                    }`}
                                >
                                    <span>
                                        <span className="block text-[14px] sm:text-[17px] font-black uppercase tracking-[0.02em]">UPI</span>
                                        <span className="mt-0.5 block text-[13px] font-semibold opacity-75">
                                            Pick Paytm, GPay, FamPay and more
                                        </span>
                                    </span>
                                    <span className="text-[14px] sm:text-[22px] font-black">₹{chosen.price}</span>
                                </button>
                            )}
                        </div>

                        {busy && (
                            <p className="m-0 mt-4 text-center font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/50">
                                SETTING UP…
                            </p>
                        )}
                    </>
                );
            })()}
        </Shell>
    );
}

function Shell({ children, label }: { children: React.ReactNode; label?: string }) {
    return (
        <main className="min-h-screen bg-[#0b0b0c] px-4 pb-16 pt-4 font-display text-[#f2f0ea] sm:px-8 sm:pt-12">
            <div className="mx-auto w-full max-w-md">
                <div className="mb-4 flex items-center justify-between gap-3 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em]">
                    <span className="flex items-center gap-2 text-[#f2f0ea]/50">
                        <span className="block h-2 w-2 bg-[#d8ff3c]" />
                        START A SESSION
                    </span>
                    {label && <span className="truncate text-[#d8ff3c]">{label}</span>}
                </div>
                {children}
            </div>
        </main>
    );
}

function Heading({ children }: { children: React.ReactNode }) {
    return (
        <h2 className="mb-3 mt-6 sm:mt-8 border-t border-[#f2f0ea]/10 pt-5 text-[15px] sm:text-[20px] font-black uppercase leading-none tracking-[-0.01em]">
            {children}
        </h2>
    );
}

function Unlocked({ station, line }: { station: string; line: string }) {
    return (
        <div className="border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.06] p-3 sm:p-6">
            <div className="flex h-14 w-14 items-center justify-center bg-[#d8ff3c] text-[16px] sm:text-[28px] font-black text-[#0b0b0c]">✓</div>
            <h1 className="m-0 mt-5 text-[18px] sm:text-[clamp(27px,7.5vw,52px)] font-black uppercase leading-[0.92] tracking-[-0.04em]">
                {station.toUpperCase()}
                <br />
                <span className="text-[#d8ff3c]">unlocked</span>
            </h1>
            <p className="m-0 mt-3 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/70">{line}</p>
        </div>
    );
}

function Problem({ message }: { message: string }) {
    return (
        <div className="border border-[#ff5c2b]/50 bg-[#ff5c2b]/[0.08] px-4 py-3 text-[14px] font-semibold leading-relaxed text-[#ff5c2b]">
            {message}
        </div>
    );
}
