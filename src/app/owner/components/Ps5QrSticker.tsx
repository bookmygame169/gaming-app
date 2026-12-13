'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertCircle, Printer, RefreshCw } from 'lucide-react';

type Sticker = { code: string; url: string; createdAt: string };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * The printed QR for one PS5 station. A customer scans it, signs in, pays (or
 * starts on their plan), and the PS5 helper wakes that PS5.
 *
 * The same sticker works for good. "Replace" retires it - for a sticker that
 * was peeled off, damaged or moved to the wrong station.
 */
export function Ps5QrSticker({
  cafeId,
  stationName,
  displayName,
  cafeName,
}: {
  cafeId: string;
  stationName: string;
  displayName: string;
  cafeName?: string | null;
}) {
  const [sticker, setSticker] = useState<Sticker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (replace: boolean) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/owner/stations/qr-sticker', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cafeId, stationName, replace }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not load the QR sticker');
        setSticker(data as Sticker);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the QR sticker');
      } finally {
        setLoading(false);
      }
    },
    [cafeId, stationName]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response
    void load(false);
  }, [load]);

  const replace = () => {
    if (
      !window.confirm(
        `Make a new QR sticker for ${displayName}? The sticker printed now stops working, so print and stick the new one straight away.`
      )
    ) {
      return;
    }
    void load(true);
  };

  const print = () => {
    const svg = qrRef.current?.querySelector('svg')?.outerHTML;
    if (!svg) return;
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) {
      setError('Allow pop-ups for this site to print the sticker.');
      return;
    }
    const title = escapeHtml(displayName.toUpperCase());
    const cafe = escapeHtml(cafeName || 'BookMyGame');
    win.document.write(`<!DOCTYPE html><html><head><title>${title} QR sticker</title>
<style>
  @page { margin: 10mm; }
  body { font-family: system-ui, sans-serif; display: flex; justify-content: center; margin: 0; }
  .sticker { width: 70mm; border: 1.5mm solid #000; padding: 5mm; text-align: center; }
  .station { font-size: 9mm; font-weight: 900; letter-spacing: -0.02em; margin: 0; }
  .qr svg { width: 56mm; height: 56mm; margin: 4mm 0; }
  .how { font-size: 3.6mm; font-weight: 700; margin: 0; }
  .cafe { font-size: 3mm; color: #444; margin: 2mm 0 0; }
</style></head><body>
<div class="sticker">
  <p class="station">${title}</p>
  <div class="qr">${svg}</div>
  <p class="how">Scan to pay &amp; start this PS5</p>
  <p class="cafe">${cafe} · BookMyGame</p>
</div>
</body></html>`);
    win.document.close();
    // Printed from here rather than by a script in the new page: the site's
    // content security policy would block an inline script there.
    win.focus();
    win.print();
  };

  return (
    <div className="border border-[#f2f0ea]/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#f2f0ea]/40">
          QR sticker for {displayName}
        </p>
        {sticker && (
          <button
            type="button"
            onClick={replace}
            disabled={loading}
            className="flex items-center gap-1 text-[11px] font-semibold text-[#f2f0ea]/50 transition-colors hover:text-[#f2f0ea] disabled:opacity-40"
          >
            <RefreshCw size={11} />
            Replace
          </button>
        )}
      </div>

      {error && (
        <div className="mt-3 flex items-start gap-2 border border-[#ff5c2b]/25 bg-[#ff5c2b]/[0.06] p-3 text-[12px] text-[#ff5c2b]">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!sticker && !error && <p className="mt-3 text-[12px] text-[#f2f0ea]/40">Loading the QR…</p>}

      {sticker && (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div ref={qrRef} className="bg-white p-2">
            <QRCodeSVG value={sticker.url} size={132} level="M" marginSize={0} />
          </div>
          <div className="min-w-0 flex-1 text-[12px] text-[#f2f0ea]/50">
            <p>
              Print it and stick it on {displayName}. Customers scan it, pay, and the PS5 switches on
              for the time they paid for.
            </p>
            <button
              type="button"
              onClick={print}
              className="mt-3 inline-flex items-center gap-1.5 border border-[#d8ff3c]/30 bg-[#d8ff3c]/10 px-3 py-2 text-[12px] font-bold text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c]/20"
            >
              <Printer size={14} />
              Print sticker
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
