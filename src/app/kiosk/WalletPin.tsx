"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Delete, Loader2, Lock, X } from "lucide-react";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** What the server wants before a wallet payment from the PC goes through. */
export type PinNeed = "create" | "enter" | "locked";

/** Thrown by the kiosk's calls when a wallet payment needs the PIN. */
export class WalletPinError extends Error {
  constructor(message: string, readonly need: PinNeed) {
    super(message);
    this.name = "WalletPinError";
  }
}

/**
 * A payment that was taken and given straight back. Trying again is a new
 * payment, so it needs a new request id: the old one is spent.
 */
export class RefundedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RefundedError";
  }
}

/** The error a failed call should throw: a PIN request, a refund, or a plain message. */
export function kioskCallError(data: { error?: string; pin?: unknown; refunded?: unknown }, fallback: string): Error {
  const message = data.error || fallback;
  if (data.refunded === true) return new RefundedError(message);
  return data.pin === "create" || data.pin === "enter" || data.pin === "locked"
    ? new WalletPinError(message, data.pin)
    : new Error(message);
}

/** The extra fields a retried payment sends: the PIN typed, or a new one. */
export function pinFields(need: PinNeed, pin: string): { pin?: string; newPin?: string } {
  return need === "create" ? { newPin: pin } : { pin };
}

/**
 * Asks for the wallet PIN, or has a first-time payer choose one (typed twice).
 * Four digits, sent as soon as the fourth is in. Works with the keyboard too.
 */
export function WalletPinPad({
  need,
  message,
  amount,
  busy,
  onSubmit,
  onCancel,
}: {
  need: PinNeed;
  /** The server's last word: "Wrong PIN. 3 tries left." and the like. */
  message: string | null;
  /** What is being paid, for the heading. */
  amount: number | null;
  busy: boolean;
  onSubmit: (pin: string) => void;
  onCancel: () => void;
}) {
  const [digits, setDigits] = useState("");
  // Creating: the first choice, waiting for it to be typed again.
  const [first, setFirst] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  // A modal dialog, so it sits above the other sheets (Add time is one too):
  // the browser stacks modal dialogs in the order they open.
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    return () => el?.close();
  }, []);

  const press = useCallback(
    (key: string) => {
      if (busy || need === "locked") return;
      if (key === "back") return setDigits(digits.slice(0, -1));
      if (key === "clear") return setDigits("");
      if (digits.length >= 4) return;
      const next = digits + key;
      setDigits(next);
      if (next.length < 4) return;
      // A moment with all four dots filled, then on.
      window.setTimeout(() => {
        setDigits("");
        if (need === "create" && first === null) {
          setFirst(next);
          setMismatch(false);
        } else if (need === "create" && first !== next) {
          setFirst(null);
          setMismatch(true);
        } else {
          onSubmit(next);
        }
      }, 120);
    },
    [busy, need, first, digits, onSubmit]
  );

  useEffect(() => {
    // First in line, and kept to itself: a PIN typed here must not also land
    // in the game search box, which grabs typing on the Games screen.
    const onKey = (event: KeyboardEvent) => {
      const handled = /^\d$/.test(event.key) || event.key === "Backspace" || event.key === "Escape";
      if (!handled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Backspace") press("back");
      else if (event.key === "Escape") onCancel();
      else press(event.key);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [press, onCancel]);

  const heading =
    need === "locked"
      ? "Wallet paused"
      : need === "create"
        ? first === null
          ? "Choose a wallet PIN"
          : "Type it again"
        : "Wallet PIN";
  const help =
    need === "locked"
      ? null
      : need === "create"
        ? mismatch
          ? null
          : first === null
            ? amount !== null
              ? `Set a 4-digit PIN to pay ₹${amount.toLocaleString("en-IN")}. You will use it whenever you pay from your wallet on a PC.`
              : "4 digits. You will type it whenever you pay from your wallet on a PC, so nobody else at this PC can."
            : amount !== null
              ? `The same 4 digits again. Then ₹${amount.toLocaleString("en-IN")} is paid.`
              : "The same 4 digits, to be sure."
        : amount !== null
          ? `To pay ₹${amount.toLocaleString("en-IN")} from your wallet.`
          : "To pay from your wallet.";
  // The server's message matters when it says something new (a wrong PIN, a
  // lock); "Enter your wallet PIN" just repeats the heading.
  const note = message && !/^(Enter your wallet PIN|Set a 4-digit PIN)/.test(message) ? message : null;

  // In the kiosk's outer frame (its fonts and colours), not inside the screen
  // that asked: a screen that scrolls or animates would carry the pad off centre.
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={heading}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-[#f2f0ea] backdrop:bg-transparent"
    >
    <div className="k-fade fixed inset-0 z-50 flex items-center justify-center bg-[#0b0b0c]/85 p-6 backdrop-blur-sm" onClick={() => !busy && onCancel()}>
      <section
        className="k-up flex w-full max-w-[26rem] flex-col items-center gap-5 border border-[#2c2c31] bg-[#111113] px-8 pb-8 pt-7"
        style={{ borderTop: `4px solid ${need === "locked" ? ORANGE : LIME}` }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex w-full items-start justify-between">
          <span className="flex h-11 w-11 items-center justify-center" style={{ background: need === "locked" ? ORANGE : LIME }}>
            <Lock size={20} color="#0b0b0c" strokeWidth={2.6} />
          </span>
          <button type="button" onClick={onCancel} disabled={busy} aria-label="Cancel" className="p-1 text-[#9b9a94] hover:text-[#f2f0ea]">
            <X size={22} />
          </button>
        </div>
        <div className="flex w-full flex-col gap-2">
          {/* Two lines kept for the heading, so the keypad never moves
              between "Choose a wallet PIN" and "Type it again". */}
          <h2 className="k-display flex min-h-[4rem] items-end text-[2rem] uppercase leading-none" style={{ fontStretch: "115%" }}>{heading}</h2>
          <div className="min-h-[2.9rem]">
          {mismatch && need === "create" && first === null ? (
            <p role="alert" className="text-[0.95rem] font-semibold" style={{ color: ORANGE }}>Those did not match. Choose your PIN again.</p>
          ) : (
            help && <p className="text-[0.95rem] text-[#b5b3ac]">{help}</p>
          )}
          </div>
          {note && (
            <p role="alert" className="text-[0.95rem] font-semibold" style={{ color: ORANGE }}>
              {note}
            </p>
          )}
        </div>

        {need !== "locked" && (
          <>
            <div className="flex gap-4 py-2" aria-label={`${digits.length} of 4 digits entered`}>
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className="h-4 w-4 border-2"
                  style={{ borderColor: i < digits.length ? LIME : "#3a3a40", background: i < digits.length ? LIME : "transparent" }}
                />
              ))}
            </div>
            <div className="grid w-full grid-cols-3 gap-2.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => press(key)}
                  disabled={busy}
                  aria-label={key === "back" ? "Delete last digit" : key === "clear" ? "Clear" : key}
                  className="k-display flex h-[4.2rem] items-center justify-center border border-[#2a2a2e] bg-[#151517] text-[1.7rem] transition-colors hover:bg-[#1f1f23] active:bg-[#26262b] disabled:opacity-50"
                >
                  {key === "back" ? <Delete size={22} /> : key === "clear" ? <span className="k-label text-[0.75rem]">Clear</span> : key}
                </button>
              ))}
            </div>
            {busy && (
              <span className="k-label flex items-center gap-2 text-[0.75rem] text-[#9b9a94]">
                <Loader2 size={14} className="animate-spin" /> Checking
              </span>
            )}
            {need !== "create" && <p className="text-center text-[0.8rem] text-[#7d7c77]">Forgot it? Staff can reset it at the counter.</p>}
          </>
        )}

        {need === "locked" && (
          <button
            type="button"
            onClick={onCancel}
            className="k-label h-[3.2rem] w-full border border-[#3a3a40] text-[0.85rem] hover:bg-[#1c1c20]"
          >
            OK
          </button>
        )}
      </section>
    </div>
    </dialog>,
    document.querySelector(".k-root") ?? document.body
  );
}
