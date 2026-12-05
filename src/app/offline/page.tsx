'use client';

/**
 * Booking App Offline Page
 *
 * Displays when user is offline and accessing a non-cached page.
 * To remove: Delete this folder and update sw.js fallback
 */
export default function OfflinePage() {
    return (
        <div className="flex min-h-screen items-center bg-[#0b0b0c] px-5 font-display text-[#f2f0ea]">
            <div className="mx-auto w-full max-w-md">
                <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#ff5c2b]">
                    <span className="block h-2 w-2 bg-[#ff5c2b]" />
                    NO CONNECTION
                </div>
                <h1 className="m-0 mt-4 text-[22px] sm:text-[clamp(30px,8.25vw,64px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
                    You&apos;re offline
                </h1>
                <p className="m-0 mt-4 text-[16px] leading-relaxed text-[#f2f0ea]/60">
                    No internet connection. Check your connection and try again.
                </p>

                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="mt-7 w-full bg-[#d8ff3c] px-5 sm:px-6 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                >
                    TRY AGAIN
                </button>

                <div className="mt-6 sm:mt-8 border border-[#f2f0ea]/[0.16] p-3 sm:p-5">
                    <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">STILL WORKS OFFLINE</div>
                    <ul className="m-0 mt-3 list-none space-y-2 p-0 text-[14px] sm:text-[15px] text-[#f2f0ea]/70">
                        <li>— Café pages you&apos;ve already opened</li>
                        <li>— Your saved booking history</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
