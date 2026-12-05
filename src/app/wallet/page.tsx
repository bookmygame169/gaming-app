// src/app/wallet/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import AccountTabs from "@/components/AccountTabs";
import PullToRefresh from "@/components/ui/PullToRefresh";

type Entry = {
  id: string;
  amount: number;
  reason: string;
  paymentMode: string | null;
  note: string | null;
  createdAt: string;
};

type CafeWallet = {
  cafeId: string;
  cafeName: string;
  cafeSlug?: string | null;
  cafeLogo?: string | null;
  balance: number;
  history: Entry[];
};

const REASON_LABELS: Record<string, string> = {
  topup: "Money added",
  spend: "Used for a session",
  refund: "Refunded to you",
  correction: "Adjusted by the café",
};

const formatDate = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    .toUpperCase();

/**
 * The wallet, in the BookMyGame Site design.
 *
 * The design's right-hand column sells top-ups: three amounts with bonuses, a
 * choice of card or UPI, an ADD MONEY button. None of that exists here — money
 * goes in at the counter and nowhere else — so that column says how it really
 * works instead. A button that takes payment the app cannot take would be the
 * one part of this screen a customer actually acts on, and it would be a lie.
 *
 * Everything else is the design as drawn: the balance oversized on its lime
 * wash, café credit broken out underneath because a balance at one café is not
 * spendable at another, and the ledger as dated rows.
 */
export default function WalletPage() {
  const [cafes, setCafes] = useState<CafeWallet[]>([]);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setSignedIn(false);
        return;
      }

      setSignedIn(true);

      const res = await fetch("/api/wallet/mine", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not load your wallet");

      setCafes(Array.isArray(data.cafes) ? data.cafes : []);
      setNeedsPhone(Boolean(data.needsPhone));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    load();
  }, [load]);

  const total = cafes.reduce((sum, cafe) => sum + (Number(cafe.balance) || 0), 0);

  // One ledger across cafés, newest first, because the question a customer has
  // is "where did my money go", not "what happened at this café".
  const activity = cafes
    .flatMap((cafe) => cafe.history.map((entry) => ({ ...entry, cafeName: cafe.cafeName })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);

  const ready = !loading && !error;
  // With money at one café only, "play it down" means that café.
  const only = cafes.length === 1 ? cafes[0] : null;
  const playHref = only ? `/cafes/${only.cafeSlug || only.cafeId}/book` : "/";

  return (
    <PullToRefresh onRefresh={load}>
      <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
        <AccountTabs />

        <div className="px-4 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">
              MONEY PAID UP FRONT · SPENT BY THE HOUR
            </div>
            <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Wallet</h1>
          </div>

          {loading && (
            <div className="mt-7 sm:mt-10 border-t border-[#f2f0ea]/10 py-16 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
              LOADING YOUR BALANCE…
            </div>
          )}

          {error && !loading && (
            <div className="mt-7 sm:mt-10 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-3 sm:py-5 text-sm font-semibold text-[#ff5c2b]">
              {error}
            </div>
          )}

          {ready && !signedIn && (
            <Prompt
              title="Sign in to see your wallet"
              body="Your balance follows the phone number you give at the café."
              action={{ href: "/login", label: "SIGN IN →" }}
            />
          )}

          {ready && signedIn && needsPhone && (
            <Prompt
              title="Add your phone number"
              body="Wallets are held against the number you give at the counter. Add it to your profile and your balance shows up here."
              action={{ href: "/profile", label: "ADD YOUR NUMBER →" }}
            />
          )}

          {ready && signedIn && !needsPhone && (
            <>
              {/* The balance, big, on its lime wash. */}
              <div className="mt-6 flex flex-wrap items-end justify-between gap-6 border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.06] p-3 sm:mt-10 sm:p-8">
                <div className="min-w-0">
                  <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">SPENDABLE BALANCE</div>
                  <div className="mt-3 whitespace-nowrap text-[23px] sm:text-[clamp(42px,7vw,112px)] font-black leading-[0.9] tracking-[-0.04em]">
                    ₹{total.toLocaleString("en-IN")}
                  </div>
                  <div className="mt-3 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/50 sm:text-xs">
                    {cafes.length === 0
                      ? "NOTHING IN YOUR WALLET YET"
                      : `ACROSS ${cafes.length} CAFÉ${cafes.length === 1 ? "" : "S"} · SPENDS ONLY WHERE IT WAS PAID`}
                  </div>
                </div>
                <Link
                  href={playHref}
                  className="w-full bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-5 text-center font-display text-[13px] sm:text-[15px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 sm:w-auto"
                >
                  {total > 0 ? "PLAY IT DOWN →" : "FIND A CAFÉ →"}
                </Link>
              </div>

              {/* 1. Each café's own balance. */}
              {cafes.length > 0 && (
                <Section number={1} title="Your cafés" hint="CREDIT SPENDS ONLY AT THAT CAFÉ">
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {cafes.map((cafe) => {
                      const cafeHref = `/cafes/${cafe.cafeSlug || cafe.cafeId}`;
                      return (
                        <article key={cafe.cafeId} className="flex flex-col border border-[#f2f0ea]/[0.16]">
                          <div className="flex items-center gap-3 border-b border-[#f2f0ea]/10 px-5 py-4">
                            {cafe.cafeLogo ? (
                              <img src={cafe.cafeLogo} alt="" className="h-10 w-10 shrink-0 object-cover" />
                            ) : (
                              <span className="h-10 w-10 shrink-0 bg-[#d8ff3c]" />
                            )}
                            <Link href={cafeHref} className="min-w-0 flex-1 truncate text-[14px] sm:text-[15px] font-black uppercase tracking-[-0.01em] hover:text-[#d8ff3c]">
                              {cafe.cafeName}
                            </Link>
                          </div>
                          <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                            <div>
                              <div
                                className="whitespace-nowrap text-[20px] sm:text-[44px] font-black leading-none tracking-[-0.03em]"
                                style={{ color: cafe.balance > 0 ? "#d8ff3c" : "rgba(242,240,234,.35)" }}
                              >
                                ₹{cafe.balance.toLocaleString("en-IN")}
                              </div>
                              <div className="mt-2 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/40">
                                {cafe.history.length} ENTR{cafe.history.length === 1 ? "Y" : "IES"}
                              </div>
                            </div>
                            <div className="mt-auto grid grid-cols-2 gap-2">
                              <Link
                                href={`${cafeHref}/book`}
                                className="bg-[#d8ff3c] py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                              >
                                BOOK HERE
                              </Link>
                              <Link
                                href={cafeHref}
                                className="border-[1.5px] border-[#f2f0ea]/25 py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                              >
                                CAFÉ PAGE
                              </Link>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </Section>
              )}

              {/* 2. Where the money went, across cafés, newest first. */}
              {activity.length > 0 && (
                <Section number={2} title="Recent activity" hint={`LAST ${activity.length}`}>
                  <div className="border-t border-[#f2f0ea]/10">
                    {activity.map((entry) => (
                      <div
                        key={entry.id}
                        className="grid grid-cols-[62px_minmax(0,1fr)_auto] items-center gap-4 border-b border-[#f2f0ea]/[0.08] px-1 py-3 sm:py-5 sm:grid-cols-[110px_minmax(0,1fr)_auto] sm:gap-6 sm:px-3"
                      >
                        <span className="whitespace-nowrap font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                          {formatDate(entry.createdAt)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[14px] font-black uppercase leading-tight tracking-[-0.01em] sm:text-[16px]">
                            {REASON_LABELS[entry.reason] || entry.reason}
                          </div>
                          <div className="mt-1 truncate font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/40">
                            {entry.cafeName.toUpperCase()}
                            {entry.paymentMode ? ` · ${entry.paymentMode.toUpperCase()}` : ""}
                          </div>
                        </div>
                        <span
                          className="whitespace-nowrap text-[14px] sm:text-[18px] font-black"
                          style={{ color: entry.amount >= 0 ? "#d8ff3c" : "#ff5c2b" }}
                        >
                          {entry.amount >= 0 ? "+" : "−"}₹{Math.abs(entry.amount).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {cafes.length === 0 && (
                <p className="mt-6 max-w-[52ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">
                  Nothing here yet. Pay a café up front — cash or UPI at the counter — and they put it on your number for
                  you to play down later.
                </p>
              )}

              {/* 3. How it works. There is no online top-up: money goes in at the counter. */}
              <Section
                number={cafes.length > 0 ? (activity.length > 0 ? 3 : 2) : 1}
                title="How money gets in"
                hint="AT THE COUNTER, NOT ONLINE"
              >
                <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-3">
                  {[
                    { n: "01", t: "Pay the café", d: "Cash or UPI at the counter, any amount you like." },
                    { n: "02", t: "Give your number", d: "The same number on your profile. That is what the balance is held against." },
                    { n: "03", t: "Play it down", d: "Every session comes off the balance at that café until it runs out." },
                  ].map((step) => (
                    <div key={step.n} className="border-b border-r border-[#f2f0ea]/10 p-3 sm:p-5">
                      <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{step.n}</span>
                      <div className="mt-2 text-[14px] sm:text-[18px] font-black uppercase tracking-[-0.01em]">{step.t}</div>
                      <div className="mt-1.5 text-[13.5px] leading-relaxed text-[#f2f0ea]/55">{step.d}</div>
                    </div>
                  ))}
                </div>
                <p className="mb-0 mt-4 max-w-[70ch] text-[13.5px] leading-relaxed text-[#f2f0ea]/50">
                  Each café holds its own balance. Money paid at one is not spendable at another — which is why they are
                  listed separately.
                </p>
              </Section>
            </>
          )}
        </div>
      </div>
    </PullToRefresh>
  );
}

function Section({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
        {hint && <span className="ml-auto font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Prompt({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: { href: string; label: string };
}) {
  return (
    <div className="mt-6 border border-[#f2f0ea]/[0.16] p-3 sm:mt-10 sm:p-8">
      <h2 className="m-0 text-[14px] sm:text-[clamp(18px,2.5vw,30px)] font-black uppercase leading-tight tracking-[-0.02em]">{title}</h2>
      <p className="mb-0 mt-2 max-w-[46ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">{body}</p>
      <Link
        href={action.href}
        className="mt-6 inline-block bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
      >
        {action.label}
      </Link>
    </div>
  );
}
