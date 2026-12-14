"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Loader2, QrCode, Wallet, X, Zap } from "lucide-react";
import type { TimePackOption } from "@/lib/kioskTime";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** Calls /api/stations/kiosk-time (or the demo). Throws with the server's message. */
export type TimeApi = (action: "options" | "buy", body?: Record<string, unknown>) => Promise<unknown>;

type Options = { packs: TimePackOption[]; walletBalance: number | null };
type Bought = { label: string; amount: number; walletBalance: number };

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
}: {
  api: TimeApi;
  onClose: () => void;
  /** UPI or cash: the agent's window, which waits for staff to confirm. */
  onOtherWay: () => void;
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !paying && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, paying]);

  // The thank-you closes itself so the customer is straight back to playing.
  useEffect(() => {
    if (!bought) return;
    const timer = window.setTimeout(onClose, 4000);
    return () => window.clearTimeout(timer);
  }, [bought, onClose]);

  const pack = options?.packs.find((p) => p.minutes === minutes) ?? null;
  const balance = options?.walletBalance ?? null;
  const canPay = pack !== null && balance !== null && balance >= pack.price;

  const pay = async () => {
    if (!pack || paying) return;
    setPaying(true);
    setError(null);
    try {
      const result = (await api("buy", { minutes: pack.minutes, requestId })) as Bought;
      setBought(result);
      setRequestId(newRequestId());
      setOptions((prev) => (prev ? { ...prev, walletBalance: result.walletBalance } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the time. Nothing was charged.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="k-fade fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-[4vw] backdrop-blur-sm" onClick={() => !paying && onClose()}>
      <div className="k-up w-full max-w-2xl border border-[#f2f0ea]/15 bg-[#111113] shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-[#f2f0ea]/10 p-6">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-black">
              <Clock size={22} color={LIME} /> Add time
            </h2>
            <p className="mt-1 text-sm text-[#f2f0ea]/50">Keeps your session going. Your game is not touched.</p>
          </div>
          <button type="button" onClick={onClose} disabled={paying} aria-label="Close" className="flex h-9 w-9 items-center justify-center border border-[#f2f0ea]/15 text-[#f2f0ea]/60 hover:text-[#f2f0ea]">
            <X size={16} />
          </button>
        </div>

        {bought ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full" style={{ background: LIME }}>
              <Check size={34} color="#0b0b0c" strokeWidth={3} />
            </span>
            <p className="text-3xl font-black">+{bought.label} added</p>
            <p className="text-[#f2f0ea]/60">
              ₹{bought.amount} paid from your wallet · ₹{bought.walletBalance.toLocaleString("en-IN")} left
            </p>
            <p className="text-sm text-[#f2f0ea]/40">The clock updates in a few seconds.</p>
          </div>
        ) : !options ? (
          <div className="flex items-center justify-center gap-2 px-6 py-16 text-[#f2f0ea]/50">
            {loadError ?? (
              <>
                <Loader2 size={16} className="animate-spin" /> Loading prices…
              </>
            )}
          </div>
        ) : options.packs.length === 0 ? (
          <div className="px-6 py-12 text-center text-[#f2f0ea]/55">
            This café has no time prices set for this PC. Please ask at the counter.
          </div>
        ) : (
          <div className="p-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {options.packs.map((p) => {
                const on = p.minutes === minutes;
                return (
                  <button
                    key={p.minutes}
                    type="button"
                    onClick={() => {
                      setMinutes(p.minutes);
                      setError(null);
                    }}
                    className="border p-4 text-left transition-all hover:border-[#d8ff3c]/50"
                    style={{ borderColor: on ? LIME : "rgba(242,240,234,0.1)", background: on ? "rgba(216,255,60,0.07)" : "transparent" }}
                  >
                    <div className="font-mono text-2xl font-black" style={{ color: on ? LIME : "#f2f0ea" }}>
                      {p.label}
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#f2f0ea]/75">₹{p.price}</div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between border border-[#f2f0ea]/10 bg-black/25 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-[#f2f0ea]/60">
                <Wallet size={16} color={LIME} /> Your wallet
              </span>
              <span className="font-mono text-lg font-black">
                {balance === null ? "—" : `₹${balance.toLocaleString("en-IN")}`}
              </span>
            </div>

            {error && (
              <p className="mt-4 text-sm font-semibold" style={{ color: ORANGE }}>
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={pay}
              disabled={!canPay || paying}
              className="mt-5 flex w-full items-center justify-center gap-2 px-5 py-4 text-lg font-black text-[#0b0b0c] transition-transform active:scale-[0.99] disabled:opacity-35"
              style={{ background: LIME }}
            >
              {paying ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} fill="#0b0b0c" />}
              {paying ? "Adding…" : pack ? `Pay ₹${pack.price} from wallet · added instantly` : "Choose how long"}
            </button>
            {pack && balance !== null && balance < pack.price && (
              <p className="mt-2 text-center text-sm text-[#f2f0ea]/50">
                You need ₹{pack.price - balance} more in your wallet for this. Top up at the counter, or pay another way.
              </p>
            )}
            {balance === null && (
              <p className="mt-2 text-center text-sm text-[#f2f0ea]/50">
                This session is not linked to a phone number, so there is no wallet to pay from.
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOtherWay();
              }}
              disabled={paying}
              className="mt-3 flex w-full items-center justify-center gap-2 border border-[#f2f0ea]/15 px-5 py-3 font-semibold text-[#f2f0ea]/75 hover:border-[#f2f0ea]/40 hover:text-[#f2f0ea]"
            >
              <QrCode size={16} /> Pay by UPI or at the counter
            </button>
            <p className="mt-2 text-center text-xs text-[#f2f0ea]/35">UPI and cash are added once the café confirms them.</p>
          </div>
        )}
      </div>
    </div>
  );
}
