// src/app/rewards/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import AccountTabs from "@/components/AccountTabs";
import PullToRefresh from "@/components/ui/PullToRefresh";

type HistoryEntry = {
  id: string;
  points: number;
  reason: string;
  note: string | null;
  createdAt: string;
};

type RewardOption = {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number;
  detail: string;
  affordable: boolean;
  pointsToGo: number;
};

type CafePoints = {
  cafeId: string;
  cafeName: string;
  cafeSlug?: string | null;
  cafeLogo?: string | null;
  balance: number;
  worthRupees: number;
  minRedeemPoints: number;
  canRedeem: boolean;
  programEnabled: boolean;
  pointsPerDay: number;
  minDailySpend: number;
  rupeesPerPoint: number;
  rewards: RewardOption[];
  history: HistoryEntry[];
};

const REASON_LABELS: Record<string, string> = {
  booking: "A day at the café",
  redeemed: "Redeemed at the counter",
  manual: "Adjusted by the café",
  bonus: "Bonus",
  expired: "Expired",
};

const formatDate = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    .toUpperCase();

/**
 * Points, in the BookMyGame Site design.
 *
 * The design gives this screen a tier — BRONZE climbing to something — and a
 * CLAIM button on every reward. Neither exists: there are no tiers, and points
 * are handed over at the counter, not claimed from a phone. So the headline
 * figure is the balance itself, the bar measures the nearest reward actually
 * within reach, and a reward that is affordable says to ask at the counter.
 *
 * Points are per café for the same reason wallets are, and the earn rule is
 * printed rather than implied, because a customer cannot act on a balance
 * without knowing what puts points into it.
 */
export default function RewardsPage() {
  const [cafes, setCafes] = useState<CafePoints[]>([]);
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

      const res = await fetch("/api/loyalty/mine", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "Could not load your points");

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

  const total = cafes.reduce((sum, cafe) => sum + cafe.balance, 0);
  const worth = cafes.reduce((sum, cafe) => sum + (Number(cafe.worthRupees) || 0), 0);

  const allRewards = cafes.flatMap((cafe) =>
    cafe.rewards.map((reward) => ({ ...reward, cafeName: cafe.cafeName, cafeId: cafe.cafeId }))
  );
  const claimable = allRewards.filter((reward) => reward.affordable).length;

  // The bar measures the nearest thing still out of reach, which is the only
  // target on this screen a customer is actually working towards.
  const next = allRewards
    .filter((reward) => !reward.affordable)
    .sort((a, b) => a.pointsToGo - b.pointsToGo)[0];

  const progress = next ? Math.min(100, (total / next.pointsCost) * 100) : total > 0 ? 100 : 0;

  const activity = cafes
    .flatMap((cafe) => cafe.history.map((entry) => ({ ...entry, cafeName: cafe.cafeName })))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12);

  const ready = !loading && !error;
  // Sections are numbered in the order they show, so the numbers never skip.
  let sectionNo = 0;
  const nextNo = () => ++sectionNo;

  return (
    <PullToRefresh onRefresh={load}>
      <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
        <AccountTabs />

        <div className="px-4 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">
              EARNED BY PLAYING · SPENT AT THE COUNTER
            </div>
            <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Points</h1>
          </div>

          {loading && (
            <div className="mt-7 sm:mt-10 border-t border-[#f2f0ea]/10 py-16 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
              LOADING YOUR POINTS…
            </div>
          )}

          {error && !loading && (
            <div className="mt-7 sm:mt-10 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-3 sm:py-5 text-sm font-semibold text-[#ff5c2b]">
              {error}
            </div>
          )}

          {ready && !signedIn && (
            <Prompt
              title="Sign in to see your points"
              body="Points follow the phone number you give at the café — most are earned by walking in, not by booking online."
              action={{ href: "/login", label: "SIGN IN →" }}
            />
          )}

          {ready && signedIn && needsPhone && (
            <Prompt
              title="Add your phone number"
              body="Points are earned against the number you give at the counter. Add it to your profile and they show up here."
              action={{ href: "/profile", label: "ADD YOUR NUMBER →" }}
            />
          )}

          {ready && signedIn && !needsPhone && (
            <>
              {/* The balance, big, on its lime wash, and how far to the next reward. */}
              <div className="mt-6 border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.06] p-3 sm:mt-10 sm:p-8">
                <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">
                  POINTS BALANCE
                  {cafes.length > 1 ? ` · ${cafes.length} CAFÉS` : cafes[0] ? ` · ${cafes[0].cafeName.toUpperCase()}` : ""}
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-2">
                  <span className="text-[23px] sm:text-[clamp(42px,7vw,112px)] font-black leading-[0.9] tracking-[-0.04em]">
                    {total.toLocaleString("en-IN")}
                  </span>
                  <span className="pb-2 font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/55 sm:text-xs">
                    {next
                      ? `${next.pointsToGo} MORE FOR ${next.name.toUpperCase()}`
                      : claimable > 0
                        ? "READY TO SPEND"
                        : "NOTHING TO CLAIM YET"}
                  </span>
                </div>

                <div className="mt-6 h-2 bg-[#0b0b0c]/50">
                  <div className="h-full bg-[#d8ff3c]" style={{ width: `${progress}%` }} />
                </div>

                <div className="mt-6 grid grid-cols-3 border-l border-t border-[#f2f0ea]/10">
                  {[
                    { label: "WORTH ABOUT", value: `₹${worth.toLocaleString("en-IN")}` },
                    { label: "READY TO CLAIM", value: String(claimable) },
                    { label: "CAFÉS", value: String(cafes.length) },
                  ].map((stat) => (
                    <div key={stat.label} className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-3 py-4 sm:px-5">
                      <div className="font-mono text-[10px] leading-snug tracking-[0.12em] text-[#f2f0ea]/45 sm:tracking-[0.16em]">{stat.label}</div>
                      <div className="mt-1.5 text-[16px] font-black tracking-[-0.02em] sm:text-[28px]">{stat.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* What the points get you. */}
              {allRewards.length > 0 ? (
                <Section number={nextNo()} title="Rewards" hint="ASK AT THE COUNTER TO CLAIM">
                  <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-2 lg:grid-cols-3">
                    {allRewards.map((reward) => (
                      <div
                        key={`${reward.cafeId}-${reward.id}`}
                        className="flex flex-col gap-4 border-b border-r border-[#f2f0ea]/10 p-3 sm:p-5"
                        style={reward.affordable ? { background: "rgba(216,255,60,.06)" } : undefined}
                      >
                        <div>
                          <div className="font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                            {reward.cafeName.toUpperCase()}
                          </div>
                          <div className="mt-1.5 text-[15px] sm:text-[20px] font-black uppercase leading-tight tracking-[-0.01em]">{reward.name}</div>
                          <div className="mt-1 text-[13.5px] text-[#f2f0ea]/55">{reward.detail}</div>
                        </div>
                        <div className="mt-auto flex items-end justify-between gap-3">
                          <span className="whitespace-nowrap text-[16px] sm:text-[30px] font-black leading-none tracking-[-0.02em] text-[#d8ff3c]">
                            {reward.pointsCost}
                            <span className="ml-1 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">PTS</span>
                          </span>
                          <span
                            className="whitespace-nowrap border-[1.5px] px-4 py-2.5 text-center font-display text-[12px] font-black tracking-[0.1em]"
                            style={
                              reward.affordable
                                ? { background: "#d8ff3c", borderColor: "#d8ff3c", color: "#0b0b0c" }
                                : { borderColor: "rgba(242,240,234,.2)", color: "rgba(242,240,234,.5)" }
                            }
                          >
                            {reward.affordable ? "ASK AT COUNTER" : `${reward.pointsToGo} MORE`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              ) : (
                <p className="mt-6 max-w-[52ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">
                  {total > 0
                    ? "Your cafés have not put up a rewards menu yet. Ask at the counter what your points get you."
                    : "No points yet. Play a session and they start collecting against your number."}
                </p>
              )}

              {/* Each café's own points and how they are earned there. */}
              {cafes.length > 0 && (
                <Section number={nextNo()} title="Your cafés" hint="POINTS STAY AT THAT CAFÉ">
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
                                {cafe.balance.toLocaleString("en-IN")}
                                <span className="ml-1.5 font-mono text-[12px] tracking-[0.14em] text-[#f2f0ea]/45">PTS</span>
                              </div>
                              <div className="mt-2 font-mono text-[11px] leading-relaxed tracking-[0.1em] text-[#f2f0ea]/50">
                                {cafe.programEnabled
                                  ? `+${cafe.pointsPerDay} A DAY YOU PLAY${cafe.minDailySpend > 0 ? ` · ON ₹${cafe.minDailySpend}+` : ""}`
                                  : "NOT RUNNING POINTS RIGHT NOW"}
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

              {/* Where the points came from and went. */}
              {activity.length > 0 && (
                <Section number={nextNo()} title="Points activity" hint={`LAST ${activity.length}`}>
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
                          </div>
                        </div>
                        <span
                          className="whitespace-nowrap text-[14px] sm:text-[18px] font-black"
                          style={{ color: entry.points >= 0 ? "#d8ff3c" : "#ff5c2b" }}
                        >
                          {entry.points >= 0 ? "+" : "−"}
                          {Math.abs(entry.points)}
                        </span>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* How points work, for someone who has none yet. */}
              {cafes.length === 0 && (
                <Section number={nextNo()} title="How you earn" hint="AT THE CAFÉ, NOT ONLINE">
                  <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-3">
                    {[
                      { n: "01", t: "Give your number", d: "The same number on your profile, at the counter." },
                      { n: "02", t: "Play", d: "Each day you play at a café running points earns you some there." },
                      { n: "03", t: "Claim at the counter", d: "Once you have enough, ask the café for the reward." },
                    ].map((step) => (
                      <div key={step.n} className="border-b border-r border-[#f2f0ea]/10 p-3 sm:p-5">
                        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{step.n}</span>
                        <div className="mt-2 text-[14px] sm:text-[18px] font-black uppercase tracking-[-0.01em]">{step.t}</div>
                        <div className="mt-1.5 text-[13.5px] leading-relaxed text-[#f2f0ea]/55">{step.d}</div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}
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
