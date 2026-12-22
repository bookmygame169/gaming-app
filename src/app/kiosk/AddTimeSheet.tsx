"use client";

import { Notice } from "./Notice";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock, Loader2, QrCode, Wallet, X } from "lucide-react";
import type { TimePackOption } from "@/lib/kioskTime";
import { RefundedError } from "./WalletPin";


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
  selectedPack = null,
  onBought,
}: {
  api: TimeApi;
  onClose: () => void;
  /** UPI or cash: the agent's window, which waits for staff to confirm. */
  onOtherWay: () => void;
  /** Time left now, for the "8 MIN LEFT" chip and the new end time; null on a plan. */
  secondsLeft?: number | null;
  now?: number;
  station?: string | null;
  selectedPack?: string | null;
  onBought?: () => void;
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
        // A shop card is a preference only. Only checkout options can be bought.
        if (selectedPack) {
          const match = got.packs.find((p) => p.label.toLowerCase() === selectedPack.trim().toLowerCase());
          setMinutes(match?.minutes ?? null);
          if (!match) setError("That pack is unavailable. Choose another duration.");
          return;
        }
        setMinutes(got.packs.find((p) => p.minutes === 60)?.minutes ?? got.packs[0]?.minutes ?? null);
      })
      .catch((err) => live && setLoadError(err instanceof Error ? err.message : "Could not load the prices."));
    return () => {
      live = false;
    };
  }, [api, selectedPack]);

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
  const hourly = oneHour
    ? oneHour.price
    : options?.packs.length
      ? Math.max(...options.packs.map((p) => p.price / (p.minutes / 60)))
      : null;
  const newLeft = pack && secondsLeft !== null ? secondsLeft + pack.minutes * 60 : null;
  const endsAt =
    newLeft !== null && now
      ? new Date(now + newLeft * 1000)
          .toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })
          .toUpperCase()
      : null;

  const pay = async () => {
    if (!pack || paying) return;
    setPaying(true);
    setError(null);
    try {
      const result = (await api("buy", { minutes: pack.minutes, expectedTotal: pack.price, requestId })) as Omit<
        Bought,
        "endsAt"
      >;
      setBought({ ...result, endsAt });
      onBought?.();
      setRequestId(newRequestId());
      setOptions((prev) => (prev ? { ...prev, walletBalance: result.walletBalance } : prev));
    } catch (err) {
      if (err instanceof RefundedError) setRequestId(newRequestId());
      setError(
        err instanceof Error ? err.message : "Could not confirm the purchase. Check your balance before retrying.",
      );
    } finally {
      setPaying(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Add time"
      className="k-topup"
      onCancel={(event) => {
        event.preventDefault();
        if (!paying) onClose();
      }}
      onClick={() => !paying && onClose()}
    >
      <section className="k-up" onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <span className="bmg-station">{station && `${station} / `}BookMyGame</span>
            <h2 className="k-display">
              {bought ? (
                <>
                  Payment <em>confirmed</em>
                </>
              ) : (
                <>
                  Add <em>time</em>
                </>
              )}
            </h2>
          </div>
          {!bought && secondsLeft !== null && (
            <span className="bmg-time-left" data-low={low}>
              <Clock size={16} /> {formatLeft(secondsLeft)} left
            </span>
          )}
          <button type="button" onClick={onClose} disabled={paying} aria-label="Close">
            <X size={20} />
          </button>
        </header>

        {bought ? (
          <Notice label="Wallet payment" title={`+${bought.label} added`}>
            ₹{bought.amount} paid · ₹{bought.walletBalance.toLocaleString("en-IN")} left in your wallet
            <br />
            {bought.endsAt ? `Estimated end · ${bought.endsAt} IST` : "Your session timer will update shortly."}
          </Notice>
        ) : loadError ? (
          <Notice label="Prices unavailable" error>{loadError}</Notice>
        ) : !options ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[#bbc0d0]">
            <Loader2 size={18} className="animate-spin" /> Loading prices…
          </div>
        ) : options.packs.length === 0 ? (
          <Notice label="No time packs" error>Please ask at the counter for this PC’s prices.</Notice>
        ) : (
          <>
            <div className="bmg-time-options">
              <h3>Choose a time pack</h3>
              <div
                role="radiogroup"
                aria-label="Time pack"
                className="bmg-time-packs"
                style={{ gridTemplateColumns: `repeat(${Math.min(options.packs.length, 5)}, minmax(0, 1fr))` }}
              >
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
                      className="k-pack-option"
                    >
                      <span className="bmg-pack-duration">
                        <b className="k-display">{p.minutes % 60 === 0 ? hours : p.minutes}</b>
                        {p.minutes % 60 === 0 ? "hr" : "min"}
                        <i>{on && <Check size={13} strokeWidth={3} />}</i>
                      </span>
                      <span className="bmg-hourly">₹{Math.round(p.price / hours)} / hour</span>
                      <span className="bmg-time-cost">
                        <strong>₹{p.price}</strong>
                        {save > 0 && <small>Save ₹{save}</small>}
                      </span>
                    </button>
                  );
                })}
              </div>

              <h3>Pay with</h3>
              <div role="radiogroup" aria-label="Pay with" className="bmg-time-methods">
                {[
                  {
                    key: "wallet" as const,
                    title: balance === null ? "Wallet" : `Wallet · ₹${balance.toLocaleString("en-IN")}`,
                    sub:
                      balance === null
                        ? "No phone number linked to this session"
                        : pack && balance < pack.price
                          ? `₹${pack.price - balance} short for this pack`
                          : pack
                            ? `Instant · ₹${(balance - pack.price).toLocaleString("en-IN")} left after payment`
                            : "Added instantly",
                    disabled: balance === null,
                  },
                  {
                    key: "other" as const,
                    title: "UPI or at the counter",
                    sub: "Select the pack again for staff approval",
                    disabled: false,
                  },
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
                    >
                      {option.key === "wallet" ? <Wallet size={21} /> : <QrCode size={21} />}
                      <span>
                        <strong>{option.title}</strong>
                        <small>{option.sub}</small>
                      </span>
                      <i>{on && <Check size={13} strokeWidth={3} />}</i>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <Notice label="Add time" error>{error}</Notice>
            )}

            <div className="k-pay-row">
              {newLeft !== null && (
                <div>
                  <small>{walletPay ? "Time after payment" : "Estimated time after approval"}</small>
                  <div className="bmg-time-estimate">
                    <strong>{formatLeft(newLeft)}</strong>
                    {endsAt && <span>Ends {endsAt} IST</span>}
                  </div>
                </div>
              )}
              <button type="button" onClick={onClose} disabled={paying}>
                Not now
              </button>
              {walletPay ? (
                <button type="button" onClick={pay} disabled={!canPay || paying} className="bmg-time-pay">
                  {paying ? <Loader2 size={22} className="animate-spin" /> : null}
                  {paying ? "Adding…" : pack ? `Pay ₹${pack.price} from wallet` : "Choose a pack"}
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
                  className="bmg-time-pay"
                >
                  Continue to payment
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
