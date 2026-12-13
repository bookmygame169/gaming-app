'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';

/**
 * Where the printed QR sticker on a PS5 station leads.
 *
 * It only swaps the sticker for a fresh single-use code and moves on to the
 * normal /play/<token> page, where the customer picks a length and pays. The
 * code is issued after sign-in, not before, so time spent on the login page
 * cannot expire it.
 */
export default function StickerPage() {
    const params = useParams<{ code: string }>();
    const code = params?.code;
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);

    const open = useCallback(async () => {
        if (!code) return;

        const signIn = () => {
            try {
                sessionStorage.setItem('redirectAfterLogin', `/play/s/${code}`);
            } catch {
                // Private mode: they will have to scan again after signing in.
            }
            router.replace('/login');
        };

        try {
            const { data } = await supabase.auth.getSession();
            const bearer = data?.session?.access_token;
            if (!bearer) {
                signIn();
                return;
            }

            const res = await fetch(`/api/play/sticker/${encodeURIComponent(code)}`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${bearer}` },
            });
            if (res.status === 401) {
                signIn();
                return;
            }

            const body = await res.json().catch(() => ({}));
            if (!res.ok || !body.token) throw new Error(body.error || 'Could not read this QR code');

            router.replace(`/play/${encodeURIComponent(body.token)}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not read this QR code');
        }
    }, [code, router]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once on open; state is only set from the response
        void open();
    }, [open]);

    return (
        <main className="min-h-screen bg-[#0b0b0c] px-4 pb-16 pt-12 font-display text-[#f2f0ea] sm:px-8">
            <div className="mx-auto max-w-md">
                <div className="font-mono text-[11px] tracking-[0.2em] text-[#f2f0ea]/50">BOOKMYGAME</div>
                {error ? (
                    <>
                        <div className="mt-4 border border-[#ff5c2b]/30 bg-[#ff5c2b]/[0.08] p-4 text-[14px] text-[#ff5c2b]">
                            {error}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setError(null);
                                void open();
                            }}
                            className="mt-5 w-full bg-[#d8ff3c] px-5 py-3 text-[13px] font-black tracking-[0.1em] text-[#0b0b0c]"
                        >
                            TRY AGAIN →
                        </button>
                    </>
                ) : (
                    <p className="mt-4 text-[15px] text-[#f2f0ea]/70">Opening this station…</p>
                )}
            </div>
        </main>
    );
}
