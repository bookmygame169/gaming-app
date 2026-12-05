// src/app/membership/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import AccountTabs from "@/components/AccountTabs";

type Membership = {
  id: string;
  cafeName: string;
  planName: string;
  planType: string | null;
  description: string | null;
  hoursPurchased: number;
  hoursRemaining: number;
  amountPaid: number;
  purchaseDate: string;
  expiryDate: string;
  daysLeft: number;
  isUsable: boolean;
  isExpired: boolean;
  isUnlimited: boolean;
};

type Plan = {
  id: string;
  cafeId: string;
  cafeName: string;
  cafeSlug: string | null;
  planType: string;
  name: string;
  description: string | null;
  price: number;
  hours: number | null;
  validityDays: number;
  isUnlimited: boolean;
};

const formatDate = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    .toUpperCase();

/**
 * Memberships, in the BookMyGame Site design.
 *
 * The design's own words for this screen happen to be exactly true here —
 * there is no single BookMyGame plan, each café sells its own — so the intro
 * is kept as drawn. What is not kept is the BUY PASS button on every plan
 * card: passes are paid for at the counter, so the card says so and links to
 * the café instead of opening a checkout that does not exist.
 *
 * An unlimited pass shows the word rather than a number. It holds no hours and
 * spends none, so a balance and a progress bar would both be reporting on
 * something that isn't there.
 */
export default function MembershipPage() {
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickedCafe, setPickedCafe] = useState<string | null>(null);

  const cafes = useMemo(() => {
    const grouped = new Map<string, { cafeId: string; cafeName: string; cafeSlug: string | null; plans: Plan[] }>();

    for (const plan of plans) {
      const existing = grouped.get(plan.cafeId);
      if (existing) existing.plans.push(plan);
      else
        grouped.set(plan.cafeId, {
          cafeId: plan.cafeId,
          cafeName: plan.cafeName,
          cafeSlug: plan.cafeSlug,
          plans: [plan],
        });
    }

    return [...grouped.values()];
  }, [plans]);

  const current = cafes.find((cafe) => cafe.cafeId === pickedCafe) ?? cafes[0] ?? null;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const plansRes = await fetch("/api/memberships/plans");
      const plansData = await plansRes.json().catch(() => ({}));
      if (!plansRes.ok) throw new Error(plansData.error || "Could not load plans");
      setPlans(Array.isArray(plansData.plans) ? plansData.plans : []);

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setSignedIn(false);
        return;
      }

      setSignedIn(true);

      const mineRes = await fetch("/api/memberships/mine", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const mineData = await mineRes.json().catch(() => ({}));

      if (mineRes.ok) {
        setMemberships(Array.isArray(mineData.memberships) ? mineData.memberships : []);
        setNeedsPhone(Boolean(mineData.needsPhone));
      }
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

  const active = memberships.filter((m) => !m.isExpired);

  const ready = !loading && !error;

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      <AccountTabs />

      <div className="px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">SOLD BY EACH CAFÉ · PAID AT THE COUNTER</div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Membership</h1>
          <p className="mb-0 mt-2 max-w-[62ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">
            There is no single BookMyGame plan. Every café runs its own passes — you buy the pass at the café you
            play at, and use it only there. Hold passes at as many cafés as you like.
          </p>
        </div>

        {loading && (
          <div className="mt-7 sm:mt-10 border-t border-[#f2f0ea]/10 py-16 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
            LOADING PASSES…
          </div>
        )}

        {error && !loading && (
          <div className="mt-7 sm:mt-10 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-3 sm:py-5 text-sm font-semibold text-[#ff5c2b]">
            {error}
          </div>
        )}

        {ready && (
          <>
            {/* 1. What they already hold. */}
            <Section number={1} title="Your passes" hint={active.length ? `${active.length} ACTIVE` : undefined}>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {active.map((pass) => {
                  const used =
                    pass.hoursPurchased > 0
                      ? Math.min(1, (pass.hoursPurchased - pass.hoursRemaining) / pass.hoursPurchased)
                      : 0;

                  return (
                    <article key={pass.id} className="flex flex-col border border-[#f2f0ea]/[0.16]">
                      <div className="border-b border-[#f2f0ea]/10 px-5 py-4">
                        <div className="truncate text-[14px] sm:text-[15px] font-black uppercase tracking-[-0.01em]">{pass.cafeName}</div>
                        <div className="mt-1 font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#d8ff3c]">{pass.planName.toUpperCase()}</div>
                      </div>
                      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[23px] sm:text-[52px] font-black leading-none tracking-[-0.03em] text-[#d8ff3c]">
                            {pass.isUnlimited ? "∞" : pass.hoursRemaining}
                          </span>
                          <span className="font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/50">
                            {pass.isUnlimited ? "UNLIMITED" : "HOURS LEFT"}
                          </span>
                        </div>
                        <div className="h-2 bg-[#f2f0ea]/10">
                          <div
                            className="h-full bg-[#d8ff3c]"
                            style={{ width: pass.isUnlimited ? "100%" : `${(1 - used) * 100}%` }}
                          />
                        </div>
                        <div className="mt-auto flex justify-between gap-3 font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/45">
                          <span>ENDS {formatDate(pass.expiryDate)}</span>
                          <span>{pass.isUnlimited ? `${pass.daysLeft} DAYS LEFT` : `${pass.hoursPurchased} BOUGHT`}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}

                {/* No pass yet, or a nudge to add another café. */}
                <div className="flex flex-col justify-center gap-3 border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.06] p-5 sm:p-6">
                  <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">
                    {active.length > 0 ? "ADD A CAFÉ" : "NO PASSES YET"}
                  </div>
                  <div className="text-[15px] sm:text-[20px] font-black uppercase leading-tight tracking-[-0.01em]">
                    {signedIn && needsPhone
                      ? "Add your phone number to see your passes"
                      : "Pick a café below and buy its pass at the counter"}
                  </div>
                  {signedIn && needsPhone ? (
                    <Link
                      href="/profile"
                      className="mt-1 self-start bg-[#d8ff3c] px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                    >
                      ADD YOUR NUMBER →
                    </Link>
                  ) : !signedIn ? (
                    <Link
                      href="/login"
                      className="mt-1 self-start bg-[#d8ff3c] px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                    >
                      SIGN IN TO SEE YOURS →
                    </Link>
                  ) : (
                    <div className="font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/50">PAID AT THE COUNTER · NO LOCK-IN</div>
                  )}
                </div>
              </div>
            </Section>

            {/* 2. What each café sells. */}
            <Section number={2} title="Passes on sale" hint={cafes.length > 1 ? `${cafes.length} CAFÉS` : undefined}>
              {cafes.length === 0 ? (
                <div className="border border-[#f2f0ea]/[0.16] p-3 sm:p-8">
                  <p className="m-0 text-[14px] sm:text-[clamp(18px,2.5vw,30px)] font-black uppercase leading-tight tracking-[-0.02em]">
                    No passes on sale yet
                  </p>
                  <p className="mb-0 mt-2 max-w-[46ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">
                    Cafés set these up themselves. Ask yours whether they run hour packs or a monthly pass.
                  </p>
                  <Link
                    href="/"
                    className="mt-6 inline-block bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                  >
                    FIND A CAFÉ →
                  </Link>
                </div>
              ) : (
                <>
                  {/* More than one café: pick which one's passes to see. */}
                  {cafes.length > 1 && (
                    <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
                      {cafes.map((cafe) => {
                        const on = current?.cafeId === cafe.cafeId;
                        const from = Math.min(...cafe.plans.map((plan) => plan.price));
                        return (
                          <button
                            key={cafe.cafeId}
                            type="button"
                            onClick={() => setPickedCafe(cafe.cafeId)}
                            className="shrink-0 border-[1.5px] px-4 py-3 text-left transition-colors"
                            style={
                              on
                                ? { background: "#d8ff3c", borderColor: "#d8ff3c", color: "#0b0b0c" }
                                : { borderColor: "rgba(242,240,234,.2)", color: "#f2f0ea" }
                            }
                          >
                            <span className="block whitespace-nowrap text-[14px] font-black uppercase">{cafe.cafeName}</span>
                            <span className="mt-0.5 block whitespace-nowrap font-mono text-[10.5px] tracking-[0.12em] opacity-70">
                              {cafe.plans.length} PLAN{cafe.plans.length === 1 ? "" : "S"} · FROM ₹{from}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {current && (
                    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">PASSES AT</div>
                        <div className="mt-1.5 text-[16px] sm:text-[clamp(21px,3vw,38px)] font-black uppercase leading-[1.05] tracking-[-0.02em]">
                          {current.cafeName}
                        </div>
                      </div>
                      <Link
                        href={`/cafes/${current.cafeSlug || current.cafeId}`}
                        className="whitespace-nowrap border-[1.5px] border-[#f2f0ea]/25 px-5 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                      >
                        CAFÉ PAGE →
                      </Link>
                    </div>
                  )}

                  <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-2 lg:grid-cols-3">
                    {(current?.plans ?? []).map((plan) => (
                      <div
                        key={plan.id}
                        className="flex flex-col gap-4 border-b border-r border-[#f2f0ea]/10 p-5 sm:p-6"
                        style={{ background: plan.isUnlimited ? "rgba(216,255,60,.06)" : "transparent" }}
                      >
                        <span className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">
                          {plan.isUnlimited ? "UNLIMITED" : plan.planType === "day_pass" ? "DAY PASS" : "HOUR PACK"}
                        </span>
                        <div>
                          <div className="text-[15px] sm:text-[20px] font-black uppercase leading-tight tracking-[-0.01em]">{plan.name}</div>
                          <div className="mt-3 whitespace-nowrap text-[18px] sm:text-[clamp(27px,3.6vw,48px)] font-black leading-none tracking-[-0.03em]">
                            ₹{plan.price.toLocaleString("en-IN")}
                          </div>
                          <div className="mt-2 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/50">
                            VALID {plan.validityDays} DAY{plan.validityDays === 1 ? "" : "S"}
                          </div>
                        </div>
                        <ul className="m-0 flex list-none flex-col gap-2 p-0">
                          {[
                            plan.isUnlimited
                              ? "Play as long as you like, no hours counted"
                              : plan.planType === "day_pass"
                                ? "Unlimited play for the day"
                                : `${plan.hours} hours to use as you like`,
                            `Valid ${plan.validityDays} day${plan.validityDays === 1 ? "" : "s"} from purchase`,
                            plan.description,
                          ]
                            .filter(Boolean)
                            .map((perk, i) => (
                              <li key={i} className="flex gap-2.5 text-[14px] leading-snug text-[#f2f0ea]/65">
                                <span className="shrink-0 text-[#d8ff3c]">+</span>
                                <span>{perk}</span>
                              </li>
                            ))}
                        </ul>
                        <span className="mt-auto border-[1.5px] border-[#f2f0ea]/20 px-5 py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea]/65">
                          BUY AT THE COUNTER
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </Section>

            {/* 3. How passes work. */}
            <Section number={3} title="How a pass works" hint="NO ONLINE CHECKOUT YET">
              <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { t: "Buy at the counter", d: "Cash or UPI at the café. There is no online checkout for passes yet." },
                  { t: "Give your number", d: "Held against your phone number, so give the same one that is on your profile." },
                  { t: "Use it there", d: "Spends only at the café that sold it. A pass at one café is not hours at another." },
                  { t: "See it here", d: "Once bought it shows up on this page by itself, with what is left on it." },
                ].map((step, i) => (
                  <div key={step.t} className="border-b border-r border-[#f2f0ea]/10 p-3 sm:p-5">
                    <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(i + 1).padStart(2, "0")}</span>
                    <div className="mt-2 text-[14px] sm:text-[18px] font-black uppercase tracking-[-0.01em]">{step.t}</div>
                    <div className="mt-1.5 text-[13.5px] leading-relaxed text-[#f2f0ea]/55">{step.d}</div>
                  </div>
                ))}
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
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
