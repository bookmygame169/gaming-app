"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock, Loader2, X } from "lucide-react";
import type { TimePackOption } from "@/lib/kioskTime";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** Calls /api/stations/kiosk-time (or the demo). Throws with the server's message. */
export type TimeApi = (action: "options" | "buy", body?: Record<string, unknown>) => Promise<unknown>;

type Options = { packs: TimePackOption[]; walletBalance: number | null };
type Bought = { endsAt: string | null; label: string; amount: number; walletBalance: number };

function newRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "")
    : `${Date.now()}${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * More time without leaving the game: pick a pack, pay from the wallet, and
 * it is on the clock at once. Anyone without enough in the wallet (or with no
 * wallet) goes to the PC's own pay-for-time window, which asks the counter.
 */
export function AddTimeSheet({
  api,
  onClose,
  onOtherWay,
  secondsLeft = null,
  now = 0,
  station = null,
}: {
  api: TimeApi;
  onClose: () => void;
  /** UPI or cash: the agent's window, which waits for staff to confirm. */
  onOtherWay: () => void;
  /** Time left now, for the "8 MIN LEFT" chip and the new end time; null on a plan. */
  secondsLeft?: number | null;
  now?: number;
  station?: string | null;
}) {
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bought, setBought] = useState<Bought | null>(null);
  // One id per purchase: a double tap or a retry of the same buy is charged once.
  const [requestId, setRequestId] = useState(newRequestId);

  useEffect(() => {
    let live = true;
    api("options")
      .then((data) => {
        if (!live) return;
        const got = data as Options;
        setOptions(got);
        // Start on an hour if the café sells one, else the shortest.
        setMinutes(got.packs.find((p) => p.minutes === 60)?.minutes ?? got.packs[0]?.minutes ?? null);
      })
      .catch((err) => live && setLoadError(err instanceof Error ? err.message : "Could not load the prices."));
    return () => {
      live = false;
    };
  }, [api]);

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  // The thank-you closes itself so the customer is straight back to playing.
  useEffect(() => {
    if (!bought) return;
    const timer = window.setTimeout(onClose, 4000);
    return () => window.clearTimeout(timer);
  }, [bought, onClose]);

  const pack = options?.packs.find((p) => p.minutes === minutes) ?? null;
  const balance = options?.walletBalance ?? null;
  const canPay = pack !== null && balance !== null && balance >= pack.price;
  const [payWith, setPayWith] = useState<"wallet" | "other">("wallet");
  const walletPay = payWith === "wallet" && balance !== null;
  const low = secondsLeft !== null && secondsLeft <= 10 * 60;
  // Savings are against buying single hours: the 1-hour price, else the dearest rate.
  const oneHour = options?.packs.find((p) => p.minutes === 60) ?? null;
  const hourly = oneHour ? oneHour.price : options?.packs.length ? Math.max(...options.packs.map((p) => p.price / (p.minutes / 60))) : null;
  const newLeft = pack && secondsLeft !== null ? secondsLeft + pack.minutes * 60 : null;
  const endsAt =
    newLeft !== null && now
      ? new Date(now + newLeft * 1000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase()
      : null;

  const pay = async () => {
    if (!pack || paying) return;
    setPaying(true);
    setError(null);
    try {
      const result = (await api("buy", { minutes: pack.minutes, expectedTotal: pack.price, requestId })) as Omit<Bought, "endsAt">;
      setBought({ ...result, endsAt });
      setRequestId(newRequestId());
      setOptions((prev) => (prev ? { ...prev, walletBalance: result.walletBalance } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm the purchase. Check your balance before retrying.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Add time"
      className="k-topup fixed inset-0 m-0 h-full max-h-none w-full max-w-none items-start justify-center overflow-y-auto bg-[#0b0b0c]/80 p-[4vw] pt-[6vh] text-inherit backdrop-blur-sm open:flex"
      onCancel={(event) => {
        event.preventDefault();
        if (!paying) onClose();
      }}
      onClick={() => !paying && onClose()}
    >
      <section
        className="k-up flex w-full max-w-[70rem] flex-col gap-7 border border-[#2c2c31] bg-[#111113] px-[2.6rem] pb-[2.6rem] pt-[2.35rem] shadow-2xl"
        style={{ borderTop: `4px solid ${low ? ORANGE : LIME}` }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-6">
          <div className="flex flex-col gap-3.5">
            {!bought && secondsLeft !== null && (
              <span className="k-label flex items-center gap-2.5 self-start px-3 py-2 text-[#0b0b0c]" style={{ background: low ? ORANGE : LIME }}>
                <Clock size={15} strokeWidth={2.6} />
                {Math.max(0, Math.ceil(secondsLeft / 60))} min left{station ? ` on ${station}` : ""}
              </span>
            )}
            <h2 className="k-display text-[clamp(2.4rem,2.9vw,3.5rem)] leading-[0.95]" style={{ fontStretch: "120%" }}>{bought ? "PAYMENT CONFIRMED" : "ADD TIME"}</h2>
            {!bought && <p className="text-[1.05rem] text-[#b5b3ac]">Your game stays open while you add time.</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={paying}
            aria-label="Close"
            className="flex h-[3.05rem] w-[3.05rem] shrink-0 items-center justify-center border border-[#2f2f34] hover:bg-[#1c1c20]"
          >
            <X size={22} />
          </button>
        </div>

        {bought ? (
          <div role="status" className="flex flex-col items-center gap-3 py-12 text-center">
            <span className="flex h-16 w-16 items-center justify-center" style={{ background: LIME }}>
              <Check size={34} color="#0b0b0c" strokeWidth={3} />
            </span>
            <p className="k-display text-[2.4rem] uppercase leading-none" style={{ fontStretch: "112%" }}>+{bought.label} added</p>
            <p className="text-[1.05rem] text-[#b5b3ac]">
              ₹{bought.amount} paid from your wallet · ₹{bought.walletBalance.toLocaleString("en-IN")} left
            </p>
            <p className="text-sm text-[#9b9a94]">{bought.endsAt ? `Estimated end · ${bought.endsAt} IST` : "Your session timer will update shortly."}</p>
          </div>
        ) : !options ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[#9b9a94]">
            {loadError ?? (
              <>
                <Loader2 size={18} className="animate-spin" /> Loading prices…
              </>
            )}
          </div>
        ) : options.packs.length === 0 ? (
          <div className="py-12 text-center text-[1.05rem] text-[#b5b3ac]">
            This café has no time prices set for this PC. Please ask at the counter.
          </div>
        ) : (
          <>
            <div role="radiogroup" aria-label="Time pack" className={`grid grid-cols-2 gap-4 ${options.packs.length >= 4 ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
              {options.packs.map((p) => {
                const on = p.minutes === minutes;
                const hours = p.minutes / 60;
                const save = hourly !== null && hours > 1 ? Math.round(hourly * hours - p.price) : 0;
                return (
                  <button
                    key={p.minutes}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      setMinutes(p.minutes);
                      setError(null);
                    }}
                    disabled={paying}
                    className="k-pack-option relative flex h-[11.5rem] flex-col p-6 text-left transition-colors hover:border-[#55545a]"
                    style={{ background: on ? "rgba(216,255,60,0.07)" : "#161618", border: on ? `2px solid ${LIME}` : "1px solid #2a2a2e" }}
                  >
                    <span className="k-display text-[3.5rem] uppercase leading-[0.9]" style={{ fontStretch: "115%" }}>
                      {p.minutes % 60 === 0 ? `${hours} H` : `${p.minutes} M`}
                    </span>
                    <span className="mt-2.5 text-base font-semibold text-[#9b9a94]">
                      {p.minutes >= 60 ? `₹${Math.round(p.price / hours)} / hour` : p.label}
                    </span>
                    <span className="mt-auto flex items-baseline justify-between">
                      <span className="k-display text-[2.1rem] leading-none">₹{p.price}</span>
                      {save > 0 && <span className="k-label text-[0.7rem]" style={{ color: LIME }}>Save ₹{save}</span>}
                    </span>
                    {on && (
                      <span className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center" style={{ background: LIME }}>
                        <Check size={20} color="#0b0b0c" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3">
              <span className="k-label text-[#9b9a94]">Pay with</span>
              <div role="radiogroup" aria-label="Pay with" className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[
                  {
                    key: "wallet" as const,
                    title: balance === null ? "Wallet" : `Wallet · ₹${balance.toLocaleString("en-IN")}`,
                    sub:
                      balance === null
                        ? "No wallet: this session is not linked to a phone number"
                        : pack && balance < pack.price
                          ? `₹${pack.price - balance} short for this pack`
                          : pack
                            ? `Instant · ₹${(balance - pack.price).toLocaleString("en-IN")} left after payment`
                            : "Added instantly",
                    disabled: balance === null,
                  },
                  { key: "other" as const, title: "UPI or at the counter", sub: "Choose time again · Staff confirm payment", disabled: false },
                ].map((option) => {
                  const on = (option.key === "wallet" ? walletPay : !walletPay) && !option.disabled;
                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={paying || option.disabled}
                      onClick={() => setPayWith(option.key)}
                      className="flex h-[5.4rem] items-center gap-4 px-6 text-left transition-colors disabled:opacity-45"
                      style={{ background: on ? "rgba(216,255,60,0.07)" : "#161618", border: on ? `2px solid ${LIME}` : "1px solid #2a2a2e" }}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center border-2" style={{ borderColor: on ? LIME : "#55545a" }}>
                        {on && <span className="h-3 w-3" style={{ background: LIME }} />}
                      </span>
                      <span className="flex flex-col gap-2">
                        <span className="text-[1.1rem] font-extrabold leading-none">{option.title}</span>
                        <span className="text-[0.9rem] font-semibold leading-none text-[#9b9a94]">{option.sub}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="text-base font-semibold" style={{ color: ORANGE }}>
                {error}
              </p>
            )}

            <div className="k-pay-row flex flex-wrap items-center gap-6 border-t border-[#26262a] pt-7">
              {newLeft !== null && (
                <div className="flex flex-col gap-2">
                  <span className="k-label text-[#9b9a94]">{walletPay ? "New time left" : "Estimated time after approval"}</span>
                  <span className="flex items-baseline gap-3.5">
                    <span className="k-display text-[2.6rem] leading-none tabular-nums" style={{ color: LIME }}>
                      {formatLeft(newLeft)}
                    </span>
                    {endsAt && <span className="text-base font-semibold text-[#b5b3ac]">ends {endsAt} IST</span>}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={paying}
                className="k-label ml-auto h-[4rem] px-7 text-[0.88rem] text-[#d6d4cc] hover:text-[#f2f0ea]"
              >
                Not now
              </button>
              {walletPay ? (
                <button
                  type="button"
                  onClick={pay}
                  disabled={!canPay || paying}
                  className="k-display flex h-[4rem] items-center gap-3 px-8 text-[1.3rem] text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.98] disabled:opacity-35"
                  style={{ background: LIME, fontStretch: "110%" }}
                >
                  {paying ? <Loader2 size={22} className="animate-spin" /> : null}
                  {paying ? "ADDING…" : pack ? `PAY ₹${pack.price} FROM WALLET` : "CHOOSE A PACK"}
                  {!paying && <ArrowRight size={22} strokeWidth={2.6} />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOtherWay();
                  }}
                  disabled={paying}
                  className="k-display flex h-[4rem] items-center gap-3 px-8 text-[1.3rem] text-[#0b0b0c] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
                  style={{ background: LIME, fontStretch: "110%" }}
                >
                  CONTINUE TO PAYMENT
                  <ArrowRight size={22} strokeWidth={2.6} />
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </dialog>
  );
}

/** 1:42:18 or 8:41. */
function formatLeft(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const sec = Math.floor(seconds % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}
