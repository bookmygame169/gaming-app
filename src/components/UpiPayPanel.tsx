"use client";

import { useState } from "react";
import { Check, Copy, QrCode } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import type { UpiAppOption } from "@/lib/upi";

function AppMark({ app }: { app: UpiAppOption }) {
  return (
    <span
      className={`flex h-11 w-11 items-center justify-center text-[13px] font-black tracking-tight shadow-inner ${app.markClassName}`}
    >
      {app.mark}
    </span>
  );
}

export function UpiAppGrid({
  apps,
  isAndroid,
  onOpen,
}: {
  apps: UpiAppOption[];
  isAndroid: boolean;
  onOpen?: (app: UpiAppOption) => void;
}) {
  const tile =
    "flex flex-col items-center gap-2 border-b border-r border-[#f2f0ea]/10 px-2 py-3.5 transition-colors hover:bg-[#d8ff3c]/[0.06]";

  return (
    <div className="grid grid-cols-4 border-l border-t border-[#f2f0ea]/10">
      {apps.map((app) =>
        onOpen ? (
          <button key={app.id} type="button" onClick={() => onOpen(app)} className={tile}>
            <AppMark app={app} />
            <span className="w-full truncate text-center text-[11px] font-semibold text-[#f2f0ea]/80">
              {app.label}
            </span>
          </button>
        ) : (
          <a key={app.id} href={isAndroid ? app.androidHref : app.href} className={tile}>
            <AppMark app={app} />
            <span className="w-full truncate text-center text-[11px] font-semibold text-[#f2f0ea]/80">
              {app.label}
            </span>
          </a>
        )
      )}
    </div>
  );
}

export function UpiManualPay({
  payeeUpiId,
  amount,
  paymentUrl,
}: {
  payeeUpiId: string;
  amount: number;
  paymentUrl: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  const copy = async (value: string, what: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="border border-[#f2f0ea]/[0.16] p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">
          OTHER APPS
        </p>
        <button
          type="button"
          onClick={() => setShowQr((open) => !open)}
          className="flex items-center gap-1.5 border-[1.5px] border-[#f2f0ea]/25 px-3 py-1.5 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/80 transition-colors hover:border-[#f2f0ea]"
        >
          <QrCode className="h-3.5 w-3.5" />
          {showQr ? "HIDE QR" : "SHOW QR"}
        </button>
      </div>

      {showQr && (
        <div className="mt-4 flex justify-center">
          <div className="bg-white p-3">
            <QRCodeSVG value={paymentUrl} size={168} level="M" includeMargin />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => copy(payeeUpiId, "upi")}
        className="mt-3 flex w-full items-center gap-3 border border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.03] px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">UPI ID</span>
          <span className="block truncate text-sm font-bold text-[#f2f0ea]">{payeeUpiId}</span>
        </span>
        <span className="flex items-center gap-1 font-mono text-[11px] font-bold tracking-[0.1em] text-[#d8ff3c]">
          {copied === "upi" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === "upi" ? "COPIED" : "COPY"}
        </span>
      </button>

      <button
        type="button"
        onClick={() => copy(amount.toFixed(2), "amount")}
        className="mt-2 flex w-full items-center gap-3 border border-[#f2f0ea]/10 bg-[#f2f0ea]/[0.03] px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">AMOUNT</span>
          <span className="block text-sm font-bold text-[#f2f0ea]">₹{amount}</span>
        </span>
        <span className="flex items-center gap-1 font-mono text-[11px] font-bold tracking-[0.1em] text-[#d8ff3c]">
          {copied === "amount" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied === "amount" ? "COPIED" : "COPY"}
        </span>
      </button>
    </div>
  );
}
