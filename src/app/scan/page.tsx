'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';

/**
 * Reads the code on a locked PC, from inside the app.
 *
 * The phone's own camera app can read the same code, and for someone browsing
 * the site normally that works fine. It does not work for the customers this is
 * actually for. An iPhone home-screen app keeps its cookies separately from
 * Safari, so a regular who installed BookMyGame and signed in there scans, gets
 * handed to Safari, and finds themselves signed out — standing at the machine,
 * being asked to log in again. Apple provides no way to hand a link back to an
 * installed web app, so the only fix is to never leave it.
 */
export default function ScanPage() {
    const router = useRouter();
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [status, setStatus] = useState<'starting' | 'scanning' | 'found' | 'error'>('starting');
    const [error, setError] = useState<string | null>(null);

    /**
     * Whether opening the camera is taking longer than it should.
     *
     * getUserMedia does not settle while a permission prompt is on screen, and
     * on some devices it never settles at all. Either way the customer is left
     * reading "Opening the camera" with nothing to do about it. Rather than
     * give up on them - they may simply not have tapped Allow yet - the wait
     * turns into an explanation of what is being waited for.
     */
    const [slow, setSlow] = useState(false);

    // Held in a ref rather than state: the scan loop reads it every frame, and a
    // stale closure would keep reading a hit after we had navigated away.
    const stoppedRef = useRef(false);
    const streamRef = useRef<MediaStream | null>(null);

    /**
     * Pulls the token out of whatever was scanned.
     *
     * The code holds a full URL, but a customer could point the camera at any
     * QR in the world. Anything that is not one of our play links is ignored
     * rather than followed — sending someone to an arbitrary scanned address is
     * how a scanner becomes a way to phish them.
     */
    const tokenFrom = useCallback((raw: string): string | null => {
        const direct = raw.match(/\/play\/([A-Za-z0-9_-]{20,})$/);
        if (!direct) return null;

        try {
            const url = new URL(raw);
            if (url.origin !== window.location.origin) return null;
        } catch {
            return null;
        }

        return direct[1];
    }, []);

    const stop = useCallback(() => {
        stoppedRef.current = true;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
    }, []);

    useEffect(() => {
        let raf = 0;

        const tick = () => {
            if (stoppedRef.current) return;

            const video = videoRef.current;
            const canvas = canvasRef.current;

            if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
                const context = canvas.getContext('2d', { willReadFrequently: true });
                if (context) {
                    // Scaled down before decoding. A full-resolution frame is far
                    // more pixels than a QR needs and turns the loop into a
                    // slideshow on a mid-range phone.
                    const width = 480;
                    const height = Math.round((video.videoHeight / video.videoWidth) * width) || 480;
                    canvas.width = width;
                    canvas.height = height;
                    context.drawImage(video, 0, 0, width, height);

                    const image = context.getImageData(0, 0, width, height);
                    const hit = jsQR(image.data, width, height, { inversionAttempts: 'dontInvert' });

                    if (hit?.data) {
                        const token = tokenFrom(hit.data);
                        if (token) {
                            setStatus('found');
                            stop();
                            router.push(`/play/${token}`);
                            return;
                        }
                    }
                }
            }

            raf = requestAnimationFrame(tick);
        };

        const start = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    // The back camera. Without this a phone opens the selfie one,
                    // and the customer is left turning the handset around.
                    video: { facingMode: { ideal: 'environment' } },
                    audio: false,
                });

                if (stoppedRef.current) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                streamRef.current = stream;

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    // playsInline matters on iOS: without it the video takes over
                    // the whole screen in its own player and there is nothing to
                    // scan against.
                    await videoRef.current.play();
                }

                setStatus('scanning');
                raf = requestAnimationFrame(tick);
            } catch (err) {
                setStatus('error');
                setError(
                    err instanceof DOMException && err.name === 'NotAllowedError'
                        ? 'Camera access was blocked. Allow it in your browser settings, or ask at the counter.'
                        : 'Could not open the camera. Please ask at the counter.'
                );
            }
        };

        start();

        const slowTimer = window.setTimeout(() => setSlow(true), 6000);

        return () => {
            window.clearTimeout(slowTimer);
            cancelAnimationFrame(raf);
            stop();
        };
    }, [router, stop, tokenFrom]);

    // The four corner marks of the frame, drawn as two lime bars each.
    const corners = [
        'left-0 top-0 border-l-[3px] border-t-[3px]',
        'right-0 top-0 border-r-[3px] border-t-[3px]',
        'bottom-0 left-0 border-b-[3px] border-l-[3px]',
        'bottom-0 right-0 border-b-[3px] border-r-[3px]',
    ];

    return (
        <main className="fixed inset-0 z-50 bg-[#0b0b0c] font-display text-[#f2f0ea]">
            <video
                ref={videoRef}
                className="h-full w-full object-cover"
                muted
                playsInline
                autoPlay
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* The frame is only a guide — decoding uses the whole picture, so a
                code slightly outside it still reads. */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative h-64 w-64 shadow-[0_0_0_100vmax_rgba(11,11,12,0.62)]">
                    {corners.map((place) => (
                        <span
                            key={place}
                            className={`absolute h-10 w-10 ${place}`}
                            style={{ borderColor: status === 'error' ? '#ff5c2b' : '#d8ff3c' }}
                        />
                    ))}
                    {status === 'scanning' && (
                        <span className="absolute inset-x-3 top-1/2 h-[2px] bg-[#d8ff3c]/70" />
                    )}
                </div>
            </div>

            <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
                <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">SCAN TO PLAY</div>
                <button
                    type="button"
                    onClick={() => {
                        stop();
                        router.back();
                    }}
                    aria-label="Close"
                    className="flex h-11 w-11 items-center justify-center border-[1.5px] border-[#f2f0ea]/25 bg-[#0b0b0c]/70 font-mono text-sm text-[#f2f0ea] backdrop-blur transition-colors hover:border-[#f2f0ea]"
                >
                    ✕
                </button>
            </div>

            <div className="absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] px-5 text-center">
                {status === 'starting' && (
                    <div className="space-y-3">
                        <p className="m-0 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/70">OPENING THE CAMERA…</p>
                        {slow && (
                            <p className="mx-auto m-0 max-w-xs text-[13px] leading-relaxed text-[#f2f0ea]/60">
                                Waiting for camera permission. If you did not see a prompt,
                                allow the camera in your browser settings — or ask at the counter.
                            </p>
                        )}
                    </div>
                )}

                {status === 'scanning' && (
                    <div>
                        <p className="m-0 text-[14px] sm:text-[22px] font-black uppercase leading-tight tracking-[-0.02em]">
                            Point at the code
                        </p>
                        <p className="m-0 mt-1.5 font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/55">
                            ON THE PC SCREEN
                        </p>
                    </div>
                )}

                {status === 'found' && (
                    <p className="m-0 inline-block bg-[#d8ff3c] px-4 sm:px-6 py-3 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c]">
                        GOT IT — OPENING…
                    </p>
                )}

                {status === 'error' && error && (
                    <div className="mx-auto max-w-sm border border-[#ff5c2b]/50 bg-[#0b0b0c]/85 p-3 sm:p-4 text-left backdrop-blur">
                        <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#ff5c2b]">CAMERA PROBLEM</div>
                        <p className="m-0 mt-2 text-[14px] leading-relaxed text-[#f2f0ea]/80">{error}</p>
                    </div>
                )}
            </div>
        </main>
    );
}
