import { useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Banknote, ReceiptText, Smartphone } from "lucide-react";
import { buildUpiPaymentUrl } from "@/lib/upi";
import type { TypedAmount } from "../../hooks/useTypedAmount";
import type { PaymentMode, UpiPayee } from "../../utils/billing";

/** The pieces both bills' summary panels are made of. */

export const TICKET_SECTION = "border-b border-[#f2f0ea]/[0.08] px-[18px] py-3.5";

export function TicketHeader({ label, amount, paymentMode }: { label: string; amount: number; paymentMode: PaymentMode }) {
  return (
    <div className="flex items-end gap-2.5 border-b border-[#f2f0ea]/[0.08] px-[18px] pb-3.5 pt-[18px]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="font-mono text-[9.5px] tracking-[0.2em] text-[#f2f0ea]/[0.42]"><ReceiptText size={17} />{label}</span>
        <span className="text-[40px] font-black leading-[0.85] tracking-[-0.03em] text-[#f2f0ea]">₹{amount}</span>
      </div>
      <span className="flex-1" />
      <span className="bg-[#d8ff3c]/[0.12] px-[9px] py-[5px] font-mono text-[9.5px] tracking-[0.14em] text-[#d8ff3c]">
        {paymentMode.toUpperCase()}
      </span>
    </div>
  );
}

/** Every line of the bill, then what they add up to. */
export function Breakdown({ empty, total, children }: { empty: string | null; total: number; children: ReactNode }) {
  return (
    <div className="bill-breakdown" aria-live="polite">
      {empty && <p>{empty}</p>}
      {children}
      <div><span>Calculated total</span><b>₹{total}</b></div>
    </div>
  );
}

/** Two buttons, one of them on. */
export function Switch<T extends string>({ options, value, onChange }: {
  options: { id: T; label: string; icon?: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-px border border-[#f2f0ea]/[0.12] bg-[#f2f0ea]/[0.12]">
      {options.map(({ id, label, icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id} onClick={() => onChange(id)}
          className="py-[11px] text-center font-mono text-[11px] tracking-[0.12em] transition-colors"
          style={value === id ? { background: "rgba(216,255,60,.14)", color: "#d8ff3c" } : { background: "#111113", color: "#c3bfd1" }}
        >
          {icon}{label}
        </button>
      ))}
    </div>
  );
}

export const PAYMENT_OPTIONS: { id: PaymentMode; label: string; icon: ReactNode }[] = [
  { id: "cash", label: "CASH", icon: <Banknote size={16} /> },
  { id: "upi", label: "UPI", icon: <Smartphone size={16} /> },
];

/** The amount to take, which the owner may change. */
export function ChargeBox({ charge }: { charge: TypedAmount }) {
  const { total, amount } = charge;
  return (
    <>
      <div className="flex items-center gap-2.5 border border-[#f2f0ea]/[0.12] bg-[#0e0e10] px-[13px] py-[11px]">
        <span className="font-mono text-[10px] tracking-[0.14em] text-[#f2f0ea]/[0.42]">CHARGE</span>
        <span className="flex-1" />
        <span className="font-mono text-[12px] text-[#f2f0ea]/50">₹</span>
        <input
          type="number"
          min={0}
          aria-label="Charge amount" value={amount}
          onChange={(event) => charge.change(parseFloat(event.target.value) || 0)}
          className="w-[84px] bg-transparent text-right font-mono text-[15px] font-semibold text-[#f2f0ea] focus:outline-none"
        />
      </div>

      {amount !== total && (
        <div className="flex items-center gap-2.5 font-mono text-[10.5px] text-[#ff5c2b]">
          <span>{amount < total ? `Discount ₹${total - amount}` : `Over calculated by ₹${amount - total}`}</span>
          <span className="flex-1" />
          <button type="button" onClick={charge.clear} className="text-[#f2f0ea]/50 transition-colors hover:text-[#f2f0ea]">CLEAR</button>
        </div>
      )}
    </>
  );
}

/**
 * The café's own UPI QR. Without their UPI id there is none: a missing QR means
 * "take cash", a wrong one means the money is gone.
 */
export function UpiQr({ payee, amount, reference }: { payee: UpiPayee; amount: number; reference: string }) {
  const [large, setLarge] = useState(false);
  if (amount <= 0) return null;

  return (
    <div className={TICKET_SECTION}>
      {payee ? (
        <div className="flex flex-col items-center gap-2.5">
          <button type="button" className="inline-flex bg-[#d4d4d4] p-3" onClick={() => setLarge(!large)} title={large ? "Click to shrink" : "Click to enlarge"}>
            <QRCodeSVG value={buildUpiPaymentUrl(payee, amount, reference, undefined)} size={large ? 240 : 150} bgColor="#d4d4d4" fgColor="#111111" level="Q" />
          </button>
          <span className="font-mono text-[10.5px] text-[#f2f0ea]/50">Scan to pay ₹{amount}</span>
        </div>
      ) : (
        <p className="font-mono text-[10.5px] leading-[1.5] text-[#ff5c2b]">
          Add your UPI id under Payments to show a QR here. Until then, collect this one by cash or your own QR.
        </p>
      )}
    </div>
  );
}

/** The big button, with what went wrong above it. */
export function TicketSubmit({ error, disabled, onClick, children }: {
  error: string | null;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <>
      {error && (
        <p role="alert" className="border border-[#ff5c2b]/20 bg-[#ff5c2b]/10 px-3 py-2 font-mono text-[10.5px] text-[#ff5c2b]">{error}</p>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="bill-submit w-full bg-[#d8ff3c] py-[15px] font-mono text-[11.5px] font-semibold tracking-[0.16em] text-[#0b0b0c] transition-transform hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
      >
        {children}
      </button>
    </>
  );
}

export function TicketNote({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[10px] leading-[1.5] text-[#f2f0ea]/[0.32]">{children}</span>;
}
