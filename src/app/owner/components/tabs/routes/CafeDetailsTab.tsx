"use client";

import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { useOwnerDashboard } from '../../../context/OwnerDashboardContext';
import { cafeShortUrl, indianPhone, parseOpeningHours } from '@/lib/cafeWebsite';

/**
 * The café's page on BookMyGame, run as its own website.
 *
 * The page is public at bookmygame.co.in/<slug>. This screen hands the owner
 * that address, a QR poster for the counter, and a checklist of what the page
 * is still missing - each item is filled in from Café details.
 */
export function CafeDetailsTab() {
  const { cafes, currentCafe, currentCafeId, router } = useOwnerDashboard();
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  if (cafes.length === 0 || !currentCafe) {
    return (
      <div className="border border-[#f2f0ea]/10 bg-[#111113] px-5 py-14 text-center">
        <p className="text-base font-semibold text-[#f2f0ea]/70">No café found</p>
        <p className="mt-2 text-sm text-[#f2f0ea]/40">Contact admin to set up your café.</p>
      </div>
    );
  }

  const url = cafeShortUrl({ id: currentCafe.id, slug: currentCafe.slug });
  const shownUrl = url.replace(/^https:\/\/(www\.)?/, '');
  const editHref = `/owner/cafes/${currentCafeId}`;

  const checklist: { label: string; done: boolean; tip: string }[] = [
    { label: 'Description', done: Boolean(currentCafe.description?.trim()), tip: 'A line or two about the café, shown at the top and on Google.' },
    { label: 'Phone', done: Boolean(indianPhone(currentCafe.phone)), tip: 'Turns on the Call and WhatsApp buttons.' },
    {
      label: 'Opening hours',
      done: Boolean(parseOpeningHours(currentCafe.opening_hours)),
      tip: 'Write it like "Mon-Sun: 10:00 AM - 10:00 PM" so the page can show OPEN NOW and Google can show your hours.',
    },
    { label: 'Google Maps link', done: Boolean(currentCafe.google_maps_url?.trim()), tip: 'For the Get directions button.' },
    { label: 'Instagram', done: Boolean(currentCafe.instagram_url?.trim()), tip: 'Adds your Instagram button.' },
    { label: 'Games', done: Boolean(currentCafe.popular_games?.trim()), tip: 'The games people can play, in its own section.' },
    { label: 'Offer', done: Boolean(currentCafe.offers?.trim()), tip: 'Shown as a banner at the very top. Clear it when the offer ends.' },
    { label: 'Cover photo', done: Boolean(currentCafe.cover_url), tip: 'The picture shown when your link is shared on WhatsApp or Instagram.' },
  ];
  const missing = checklist.filter((item) => !item.done);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy your website link:', url);
    }
  };

  /** A printable A5-ish poster: café name, the QR, and the address under it. */
  const downloadPoster = () => {
    // The hidden full-size QR, so a printed poster stays sharp.
    const qr = qrRef.current?.querySelector<HTMLCanvasElement>('canvas[data-poster]');
    if (!qr) return;

    const width = 1200;
    const height = 1600;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0b0b0c';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#d8ff3c';
    ctx.fillRect(0, 0, width, 24);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8ff3c';
    ctx.font = '600 34px monospace';
    ctx.fillText('SCAN TO BOOK A SEAT', width / 2, 160);

    ctx.fillStyle = '#f2f0ea';
    ctx.font = '900 76px sans-serif';
    const name = (currentCafe.name || 'Our café').toUpperCase();
    wrapText(ctx, name, width / 2, 270, width - 160, 84);

    const size = 760;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect((width - size) / 2 - 30, 470, size + 60, size + 60);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qr, (width - size) / 2, 500, size, size);

    ctx.fillStyle = '#f2f0ea';
    ctx.font = '600 40px monospace';
    ctx.fillText(shownUrl, width / 2, 1400);
    ctx.fillStyle = 'rgba(242,240,234,0.5)';
    ctx.font = '400 30px monospace';
    ctx.fillText('Prices · free seats right now · book online', width / 2, 1460);

    const link = document.createElement('a');
    link.download = `${currentCafe.slug || 'cafe'}-qr-poster.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="mx-auto flex max-w-[880px] flex-col gap-5">
      <section className="border border-[#f2f0ea]/10 bg-[#111113]">
        <div className="border-b border-[#f2f0ea]/10 px-5 py-4 sm:px-6">
          <div className="font-mono text-[10px] tracking-[0.2em] text-[#d8ff3c]">YOUR WEBSITE</div>
          <h2 className="mt-2 text-[22px] font-black leading-tight text-[#f2f0ea] sm:text-[26px]">
            {currentCafe.name || 'Your café'}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#f2f0ea]/50">
            Your café page works as your own website: prices, free seats right now, offers, hours, map, call and WhatsApp,
            and online booking. Put this link in your Instagram bio and Google listing.
          </p>
        </div>

        <div className="grid gap-px bg-[#f2f0ea]/10 sm:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-3 bg-[#111113] px-5 py-5 sm:px-6">
            <div className="break-all border border-[#f2f0ea]/15 bg-[#0b0b0c] px-4 py-3 font-mono text-[14px] text-[#f2f0ea]">
              {shownUrl}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                onClick={copyLink}
                className="bg-[#d8ff3c] px-5 py-3 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#0b0b0c]"
              >
                {copied ? 'COPIED ✓' : 'COPY LINK'}
              </button>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="border border-[#f2f0ea]/20 px-5 py-3 text-center font-mono text-[11px] font-semibold tracking-[0.16em] text-[#f2f0ea]/80 hover:border-[#f2f0ea]"
              >
                OPEN PAGE ↗
              </a>
              <button
                type="button"
                onClick={downloadPoster}
                className="border border-[#f2f0ea]/20 px-5 py-3 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#f2f0ea]/80 hover:border-[#f2f0ea]"
              >
                QR POSTER ↓
              </button>
              <button
                type="button"
                onClick={() => router.push(editHref)}
                className="border border-[#f2f0ea]/20 px-5 py-3 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#f2f0ea]/80 hover:border-[#f2f0ea]"
              >
                EDIT PAGE
              </button>
            </div>
          </div>
          <div ref={qrRef} className="flex items-center justify-center bg-[#111113] p-5">
            <div className="bg-white p-2.5">
              <QRCodeCanvas value={url} size={132} level="M" marginSize={0} />
            </div>
            <QRCodeCanvas value={url} size={760} level="M" marginSize={0} data-poster="" className="hidden" />
          </div>
        </div>
      </section>

      <section className="border border-[#f2f0ea]/10 bg-[#111113]">
        <div className="flex items-center justify-between gap-3 border-b border-[#f2f0ea]/10 px-5 py-4 sm:px-6">
          <span className="font-mono text-[10px] tracking-[0.2em] text-[#f2f0ea]/50">WHAT&apos;S ON THE PAGE</span>
          <span
            className="font-mono text-[10px] tracking-[0.16em]"
            style={{ color: missing.length ? '#facc15' : '#d8ff3c' }}
          >
            {missing.length ? `${checklist.length - missing.length} OF ${checklist.length} DONE` : 'ALL DONE'}
          </span>
        </div>
        <ul className="m-0 list-none p-0">
          {checklist.map((item) => (
            <li key={item.label} className="flex items-start gap-3 border-b border-[#f2f0ea]/[0.06] px-5 py-3.5 last:border-b-0 sm:px-6">
              <span
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-[11px]"
                style={item.done
                  ? { background: 'rgba(216,255,60,.14)', color: '#d8ff3c' }
                  : { border: '1px solid rgba(250,204,21,.5)', color: '#facc15' }}
              >
                {item.done ? '✓' : '!'}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#f2f0ea]">{item.label}</div>
                {!item.done && <div className="mt-0.5 text-[12.5px] leading-relaxed text-[#f2f0ea]/50">{item.tip}</div>}
              </div>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <div className="border-t border-[#f2f0ea]/10 px-5 py-4 sm:px-6">
            <button
              type="button"
              onClick={() => router.push(editHref)}
              className="w-full bg-[#d8ff3c] py-3.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#0b0b0c] sm:w-auto sm:px-8"
            >
              FILL IN THE MISSING PARTS →
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

/** Centres `text` over as many lines as it needs within `maxWidth`. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(/\s+/);
  let line = '';
  let row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + row * lineHeight);
      line = word;
      row += 1;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y + row * lineHeight);
}
