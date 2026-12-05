// src/app/tournaments/page.tsx
"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";

type Tournament = {
  id: string;
  name: string;
  game: string;
  icon: string;
  status: string;
  tournament_date: string;
  tournament_time: string;
  prize_amount: number;
  prize_currency: string;
  max_participants: number;
  current_participants: number;
  location: string;
  description: string;
  color: string;
};

/**
 * Tournaments, in the BookMyGame Site design.
 *
 * The design gives this screen a live bracket, quarter-final scores and a
 * season leaderboard. None of those exist as data — there is a tournaments
 * table and nothing that records a match — so what is drawn here is the part
 * that can be filled from it: the next event given the big treatment, then the
 * schedule as rows, then an honest way for a café to ask about hosting.
 *
 * Registration is the same story. It has never been built — the old page
 * popped an alert saying "coming soon" — so the button says where to actually
 * enter rather than pretending to take an entry.
 */
export default function TournamentsPage() {
  const [selected, setSelected] = useState<Tournament | null>(null);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchTournaments() {
      try {
        const response = await fetch("/api/tournaments");
        if (!response.ok) throw new Error("Failed to fetch tournaments");
        const data = await response.json();
        setTournaments(data.tournaments || []);
      } catch (err) {
        console.error("Error fetching tournaments:", err);
        setError("Could not load tournaments");
      } finally {
        setLoading(false);
      }
    }
    fetchTournaments();
  }, []);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  const { featured, rest, openCount, liveCount } = useMemo(() => {
    const sorted = [...tournaments].sort((a, b) =>
      (a.tournament_date || "").localeCompare(b.tournament_date || "")
    );

    // A tournament happening now takes the big panel; otherwise the next one
    // up does, because that is the one somebody can still get into.
    const live = sorted.find((t) => ["live", "ongoing"].includes((t.status || "").toLowerCase()));
    const head = live ?? sorted[0] ?? null;

    return {
      featured: head,
      rest: sorted.filter((t) => t.id !== head?.id),
      openCount: sorted.filter(
        (t) =>
          !["completed", "cancelled"].includes((t.status || "").toLowerCase()) &&
          t.current_participants < t.max_participants
      ).length,
      liveCount: sorted.filter((t) => ["live", "ongoing"].includes((t.status || "").toLowerCase()))
        .length,
    };
  }, [tournaments]);

  const isLive = (t: Tournament) => ["live", "ongoing"].includes((t.status || "").toLowerCase());
  const isFull = (t: Tournament) => t.current_participants >= t.max_participants;

  const dayOf = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "—" : String(date.getDate()).padStart(2, "0");
  };
  const monthOf = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase();
  };

  const prizeOf = (t: Tournament) => `${t.prize_currency || "₹"}${(t.prize_amount || 0).toLocaleString("en-IN")}`;
  const whenOf = (t: Tournament) =>
    `${dayOf(t.tournament_date)} ${monthOf(t.tournament_date)}${t.tournament_time ? ` · ${t.tournament_time}` : ""}`;
  const ready = !loading && !error;

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">
            {loading ? "LOADING…" : `${openCount} OPEN${liveCount > 0 ? ` · ${liveCount} LIVE` : ""} · RUN BY THE CAFÉS`}
          </div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Tournaments</h1>
        </div>

        {loading && (
          <div className="mt-7 sm:mt-10 border-t border-[#f2f0ea]/10 py-16 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
            LOADING THE SCHEDULE…
          </div>
        )}

        {error && !loading && (
          <div className="mt-7 sm:mt-10 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-3 sm:py-5 text-sm font-semibold text-[#ff5c2b]">
            {error}
          </div>
        )}

        {ready && !featured && (
          <div className="mt-6 border border-[#f2f0ea]/[0.16] p-3 sm:mt-10 sm:p-8">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">NOTHING ON THE CALENDAR</div>
            <p className="mb-0 mt-3 text-[16px] sm:text-[clamp(21px,3.4vw,44px)] font-black uppercase leading-[0.95] tracking-[-0.03em]">
              No tournaments running yet
            </p>
            <p className="mb-0 mt-3 max-w-[56ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">
              Tournaments are put up by the cafés themselves. When one opens entries it shows up here with its prize,
              its slots and where to turn up.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/"
                className="bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
              >
                BOOK A SEAT INSTEAD →
              </Link>
              <Link
                href="/contact"
                className="border-[1.5px] border-[#f2f0ea]/25 px-5 sm:px-7 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
              >
                HOST A TOURNAMENT
              </Link>
            </div>
          </div>
        )}

        {ready && featured && (
          <>
            {/* 1. The one happening now, or the next one up. */}
            <Section number={1} title={isLive(featured) ? "Live now" : "Next up"}>
              <div className="border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.05] p-3 sm:p-8">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em]">
                  <span
                    className="px-2.5 py-[5px] font-semibold"
                    style={
                      isLive(featured)
                        ? { background: "#ff5c2b", color: "#0b0b0c" }
                        : { background: "#d8ff3c", color: "#0b0b0c" }
                    }
                  >
                    {isLive(featured) ? "LIVE NOW" : "NEXT UP"}
                  </span>
                  <span className="text-[#f2f0ea]/55">
                    {[featured.game?.toUpperCase(), featured.location?.toUpperCase()].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <h2 className="mb-0 mt-4 text-[17px] sm:text-[clamp(26px,5vw,64px)] font-black uppercase leading-[0.92] tracking-[-0.04em]">
                  {featured.name}
                </h2>

                <div className="mt-6 grid grid-cols-2 border-l border-t border-[#f2f0ea]/10 lg:grid-cols-4">
                  {[
                    { label: "PRIZE", value: prizeOf(featured), color: "#d8ff3c" },
                    {
                      label: "SLOTS",
                      value: `${featured.current_participants}/${featured.max_participants}`,
                      color: isFull(featured) ? "#ff5c2b" : "#f2f0ea",
                    },
                    { label: "WHEN", value: whenOf(featured), color: "#f2f0ea" },
                    { label: "GAME", value: featured.game || "—", color: "#f2f0ea" },
                  ].map((stat) => (
                    <div key={stat.label} className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-4 py-4 sm:px-5">
                      <div className="font-mono text-[10.5px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">{stat.label}</div>
                      <div
                        className="mt-1.5 text-[clamp(14px,2vw,28px)] font-black leading-tight tracking-[-0.02em]"
                        style={{ color: stat.color }}
                      >
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>

                {featured.description && (
                  <p className="mb-0 mt-6 max-w-[64ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">{featured.description}</p>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setSelected(featured)}
                    className="bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                  >
                    FULL DETAILS →
                  </button>
                  <Link
                    href="/contact"
                    className="border-[1.5px] border-[#f2f0ea]/25 px-5 sm:px-7 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                  >
                    ASK ABOUT ENTRY
                  </Link>
                </div>
              </div>
            </Section>

            {/* 2. Everything after it. */}
            {rest.length > 0 && (
              <Section number={2} title="Coming up" hint={`${rest.length} MORE`}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((t) => {
                    const pct =
                      t.max_participants > 0 ? Math.min(100, (t.current_participants / t.max_participants) * 100) : 0;
                    const full = isFull(t);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelected(t)}
                        className="flex flex-col gap-4 border border-[#f2f0ea]/[0.16] p-3 sm:p-5 text-left transition-colors hover:border-[#d8ff3c]"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[18px] sm:text-[34px] font-black leading-none tracking-[-0.02em]">{dayOf(t.tournament_date)}</span>
                          <span className="font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/50">
                            {monthOf(t.tournament_date)}
                            {t.tournament_time ? ` · ${t.tournament_time}` : ""}
                          </span>
                        </div>
                        <div>
                          <div className="text-[15px] sm:text-[20px] font-black uppercase leading-tight tracking-[-0.01em]">{t.name}</div>
                          <div className="mt-1 font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/50">
                            {[t.game?.toUpperCase(), t.location?.toUpperCase()].filter(Boolean).join(" · ")}
                          </div>
                        </div>
                        <div className="mt-auto flex items-end justify-between gap-4 border-t border-[#f2f0ea]/10 pt-4">
                          <div>
                            <div className="font-mono text-[10.5px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">PRIZE</div>
                            <div className="mt-1 text-[14px] sm:text-[24px] font-black leading-none text-[#d8ff3c]">{prizeOf(t)}</div>
                          </div>
                          <div className="w-[110px]">
                            <div className="flex justify-between font-mono text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/45">
                              <span>SLOTS</span>
                              <span style={{ color: full ? "#ff5c2b" : "#d8ff3c" }}>
                                {t.current_participants}/{t.max_participants}
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 bg-[#f2f0ea]/10">
                              <div className="h-full" style={{ width: `${pct}%`, background: full ? "#ff5c2b" : "#d8ff3c" }} />
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Section>
            )}

            {/* 3. For cafés. */}
            <Section number={rest.length > 0 ? 3 : 2} title="Host a tournament">
              <div className="flex flex-col gap-5 border border-[#f2f0ea]/[0.16] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-8">
                <p className="m-0 max-w-[56ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">
                  Run a café? Tell us about your tournament and we will list it here with its prize, slots and date.
                </p>
                <Link
                  href="/contact"
                  className="shrink-0 self-start bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 sm:self-auto"
                >
                  TALK TO US →
                </Link>
              </div>
            </Section>
          </>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-[#0b0b0c]/80 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-label={selected.name}
            className="max-h-[88vh] w-full max-w-[620px] overflow-y-auto border border-[#f2f0ea]/[0.16] bg-[#111113] pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-5 border-b border-[#f2f0ea]/10 p-3 sm:p-6">
              <div>
                <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">{selected.game?.toUpperCase()}</div>
                <h3 className="mb-0 mt-2 text-[16px] sm:text-[28px] font-black uppercase leading-[1.02] tracking-[-0.03em]">{selected.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center border-[1.5px] border-[#f2f0ea]/25 font-mono text-sm text-[#f2f0ea]/70 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 border-b border-[#f2f0ea]/10">
              {[
                { k: "WHEN", v: whenOf(selected) },
                { k: "WHERE", v: selected.location || "—" },
                { k: "PRIZE", v: prizeOf(selected) },
                { k: "SLOTS", v: `${selected.current_participants}/${selected.max_participants}` },
              ].map((row) => (
                <div key={row.k} className="border-b border-r border-[#f2f0ea]/[0.08] px-4 sm:px-6 py-4">
                  <div className="font-mono text-[10.5px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">{row.k}</div>
                  <div className="mt-1.5 text-[14px] sm:text-[17px] font-black">{row.v}</div>
                </div>
              ))}
            </div>

            {selected.description && (
              <p className="m-0 px-4 sm:px-6 py-3 sm:py-5 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">{selected.description}</p>
            )}

            <div className="border-t border-[#f2f0ea]/10 p-3 sm:p-6">
              <p className="m-0 text-[14px] leading-relaxed text-[#f2f0ea]/55">
                {isFull(selected)
                  ? "This one is full. Ask the café whether anyone drops out."
                  : "Entries are taken at the café running it — there is no online sign-up yet."}
              </p>
              <Link
                href="/contact"
                className="mt-5 inline-block bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
              >
                ASK ABOUT ENTRY →
              </Link>
            </div>
          </div>
        </div>
      )}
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
