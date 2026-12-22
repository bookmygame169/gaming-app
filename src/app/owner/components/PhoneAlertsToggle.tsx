'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { VAPID_PUBLIC_KEY } from '@/lib/ownerPushKey';

type State = 'checking' | 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on' | 'busy';

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
    const padded = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
}

/** False for a subscription made with an older key, which can no longer get alerts. */
function usesCurrentKey(subscription: PushSubscription): boolean {
    const used = subscription.options.applicationServerKey;
    if (!used) return true;
    const current = keyBytes(VAPID_PUBLIC_KEY);
    const bytes = new Uint8Array(used);
    return bytes.length === current.length && bytes.every((byte, i) => byte === current[i]);
}

function isIphone(): boolean {
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isInstalledApp(): boolean {
    return (
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
}

/**
 * "Phone alerts": new bookings pop up on this phone, even with the dashboard
 * closed.
 *
 * Turning it on asks the browser for permission, subscribes this device with
 * our public key, and saves it for the café (/api/owner/push), which sends a
 * test alert straight away so the owner sees it worked. Each phone is turned
 * on separately.
 *
 * iPhones only allow this for a site added to the Home Screen, so there the
 * switch explains that step instead.
 */
export function PhoneAlertsToggle({ cafeId }: { cafeId: string | null | undefined }) {
    const [state, setState] = useState<State>('checking');
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            const supported =
                'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

            let next: State;
            if (!supported) {
                next = isIphone() && !isInstalledApp() ? 'install-first' : 'unsupported';
            } else if (Notification.permission === 'denied') {
                next = 'blocked';
            } else {
                const registration = await navigator.serviceWorker.getRegistration();
                const existing = await registration?.pushManager.getSubscription();
                next = existing && usesCurrentKey(existing) ? 'on' : 'off';
            }

            if (!cancelled) setState(next);
        })().catch(() => {
            if (!cancelled) setState('unsupported');
        });

        return () => {
            cancelled = true;
        };
    }, []);

    const turnOn = async () => {
        if (!cafeId) return;
        setState('busy');
        setMessage(null);

        try {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                setState(permission === 'denied' ? 'blocked' : 'off');
                return;
            }

            const registration = await navigator.serviceWorker.ready;
            const existing = await registration.pushManager.getSubscription();
            const reusable = existing && usesCurrentKey(existing) ? existing : null;
            if (existing && !reusable) await existing.unsubscribe();
            const subscription =
                reusable ||
                (await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
                }));

            const res = await fetch('/api/owner/push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ cafeId, subscription: subscription.toJSON() }),
            });
            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                setMessage(data.error || 'Could not turn alerts on.');
                setState('off');
                return;
            }

            setState('on');
            setMessage('Done. A test alert is on its way.');
        } catch {
            setMessage('This browser would not turn alerts on. Try Chrome on Android.');
            setState('off');
        }
    };

    const turnOff = async () => {
        if (!cafeId) return;
        setState('busy');
        setMessage(null);

        try {
            const registration = await navigator.serviceWorker.getRegistration();
            const subscription = await registration?.pushManager.getSubscription();
            if (subscription) {
                await fetch('/api/owner/push', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ cafeId, endpoint: subscription.endpoint }),
                }).catch(() => undefined);
                await subscription.unsubscribe();
            }
            setState('off');
        } catch {
            setState('on');
        }
    };

    const sendTest = async () => {
        if (!cafeId) return;
        setMessage(null);
        const res = await fetch('/api/owner/push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ cafeId, action: 'test' }),
        }).catch(() => null);
        setMessage(res?.ok ? 'Test alert sent.' : 'Could not send a test alert.');
    };

    if (state === 'checking') return null;

    return (
        <div className="border-t border-[#f2f0ea]/10 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-semibold text-[#f2f0ea]/75">
                    <BellRing size={14} className={state === 'on' ? 'text-[#d8ff3c]' : 'text-[#f2f0ea]/40'} />
                    {state === 'on' ? 'Phone alerts are on' : 'Alert me on this phone'}
                </span>

                {(state === 'off' || state === 'busy') && (
                    <button
                        type="button"
                        onClick={() => void turnOn()}
                        disabled={state === 'busy' || !cafeId}
                        className="shrink-0 bg-[#d8ff3c] px-3 py-1.5 text-[11px] font-bold text-[#0b0b0c] disabled:opacity-50"
                    >
                        {state === 'busy' ? 'Turning on…' : 'Turn on'}
                    </button>
                )}

                {state === 'on' && (
                    <span className="flex shrink-0 gap-3 text-[11px] font-semibold">
                        <button type="button" onClick={() => void sendTest()} className="text-[#d8ff3c] hover:underline">
                            Test
                        </button>
                        <button
                            type="button"
                            onClick={() => void turnOff()}
                            className="text-[#f2f0ea]/45 hover:text-[#f2f0ea]"
                        >
                            Turn off
                        </button>
                    </span>
                )}
            </div>

            {state === 'install-first' && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#f2f0ea]/50">
                    On iPhone: tap Share, then &quot;Add to Home Screen&quot;. Open BookMyGame from the Home Screen
                    and turn alerts on here.
                </p>
            )}
            {state === 'blocked' && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#f2f0ea]/50">
                    Notifications are blocked for this site. Allow them in the browser&apos;s site settings, then
                    reload.
                </p>
            )}
            {state === 'unsupported' && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#f2f0ea]/50">
                    This browser can&apos;t show alerts. Use Chrome on Android, or Safari on iPhone from the Home
                    Screen.
                </p>
            )}
            {message && <p className="mt-1.5 text-[11px] text-[#f2f0ea]/60">{message}</p>}
        </div>
    );
}
