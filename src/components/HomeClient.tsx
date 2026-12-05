"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ActiveSessionTimer from "@/components/ActiveSessionTimer";
import PWAInstaller from "@/components/PWAInstaller";
import CafeHeroImage from "@/components/CafeHeroImage";
import type { Cafe } from "../types/cafe";

/**
 * The customer landing page, in the BookMyGame Site design.
 *
 * Lime on near-black, Archivo for names and IBM Plex Mono for anything that
 * reads as an instrument — the same identity the café PCs run, so somebody who
 * books here and then sits down at a machine meets one product rather than two.
 *
 * Every figure on this page is computed from the cafés, plans and tournaments
 * the app already has. Two things the design shows are deliberately absent:
 * a distance per café, because no café has coordinates to measure from, and a
 * star rating, because the reviews table is empty and a made-up 4.8 is worse
 * than no rating at all. Live seats-free is on the café's own page, where a
 * time has been chosen and the number means something.
 */

type SortKey = "relevance" | "price_asc" | "price_desc";

type TournamentPreview = {
  id: string;
  name: string;
  game: string;
  status?: string | null;
  tournament_date: string;
  tournament_time?: string | null;
  prize_amount?: number | null;
  max_participants?: number | null;
  current_participants?: number | null;
  location?: string | null;
};

/**
 * The station kinds a café can have, as the chips and filters use them.
 *
 * One list, read by the filter row, the card's chips and the seat count, so a
 * café that gains a new kind of station cannot appear in one and not another.
 */
const RIGS = [
  { key: "pc_count", label: "PC" },
  { key: "ps5_count", label: "PS5" },
  { key: "ps4_count", label: "PS4" },
  { key: "xbox_count", label: "XBOX" },
  { key: "vr_count", label: "VR" },
  { key: "racing_sim_count", label: "RACING" },
  { key: "steering_wheel_count", label: "WHEEL" },
  { key: "pool_count", label: "POOL" },
  { key: "snooker_count", label: "SNOOKER" },
  { key: "arcade_count", label: "ARCADE" },
] as const;

type RigKey = (typeof RIGS)[number]["key"];

function countOf(cafe: Cafe, key: RigKey): number {
  return Number((cafe as unknown as Record<string, number | null>)[key] ?? 0) || 0;
}

function seatsIn(cafe: Cafe): number {
  return RIGS.reduce((sum, rig) => sum + countOf(cafe, rig.key), 0);
}

export default function HomeClient({
  cafes,
  openNow = {},
}: {
  cafes: Cafe[];
  /** Open right now, by café id; null where the hours could not be read. */
  openNow?: Record<string, boolean | null>;
}) {
  const safeCafes = useMemo<Cafe[]>(() => (Array.isArray(cafes) ? cafes : []), [cafes]);

  const [query, setQuery] = useState("");
  const [rig, setRig] = useState<RigKey | "all">("all");
  const [sortBy, setSortBy] = useState<SortKey>("relevance");
  const [tournaments, setTournaments] = useState<TournamentPreview[]>([]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const tourRes = await fetch("/api/tournaments?status=upcoming");

        if (tourRes.ok) {
          const data = await tourRes.json();
          if (!cancelled) {
            setTournaments(Array.isArray(data?.tournaments) ? data.tournaments : []);
          }
        }
      } catch {
        // The tile simply does not appear. A landing page is not worth an
        // error message the visitor can do nothing about.
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const totalSeats = useMemo(
    () => safeCafes.reduce((sum, cafe) => sum + seatsIn(cafe), 0),
    [safeCafes]
  );

  const cheapestHour = useMemo(() => {
    const prices = safeCafes
      .map((cafe) => Number(cafe.hourly_price) || 0)
      .filter((price) => price > 0);

    return prices.length > 0 ? Math.min(...prices) : null;
  }, [safeCafes]);

  const cities = useMemo(() => {
    const found = new Set(
      safeCafes.map((cafe) => (cafe.city || "").trim()).filter((city) => city.length > 0)
    );
    return [...found];
  }, [safeCafes]);

  // Only the kinds some café actually has. A filter for VR in a city with no VR
  // is a chip that can only ever empty the page.
  const availableRigs = useMemo(
    () => RIGS.filter((entry) => safeCafes.some((cafe) => countOf(cafe, entry.key) > 0)),
    [safeCafes]
  );

  const filtered = useMemo(() => {
    let list = [...safeCafes];

    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      list = list.filter((cafe) =>
        [cafe.name, cafe.address, cafe.city, cafe.popular_games].some((field) =>
          field?.toLowerCase().includes(needle)
        )
      );
    }

    if (rig !== "all") {
      list = list.filter((cafe) => countOf(cafe, rig) > 0);
    }

    if (sortBy === "price_asc") {
      list.sort(
        (a, b) =>
          (a.hourly_price ?? Number.POSITIVE_INFINITY) -
          (b.hourly_price ?? Number.POSITIVE_INFINITY)
      );
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => (b.hourly_price ?? 0) - (a.hourly_price ?? 0));
    }

    return list;
  }, [safeCafes, query, rig, sortBy]);

  const nextTournament = tournaments[0] ?? null;

  const ticker = useMemo(() => {
    const parts: string[] = [];

    for (const cafe of safeCafes.slice(0, 4)) {
      const seats = seatsIn(cafe);
      if (seats > 0) {
        parts.push(`${cafe.name.toUpperCase()} — ${seats} SEATS`);
      }
    }

    if (nextTournament) {
      parts.push(`${nextTournament.game.toUpperCase()} — ${formatWhen(nextTournament)}`);
    }

    if (cheapestHour !== null) {
      parts.push(`FROM ₹${cheapestHour} AN HOUR`);
    }

    return parts.length > 0 ? `${parts.join("   ///   ")}   ///   ` : "";
  }, [safeCafes, nextTournament, cheapestHour]);

  const stats = [
    { label: "CAFÉS", value: String(safeCafes.length) },
    { label: "SEATS", value: String(totalSeats) },
    { label: "FROM / HOUR", value: cheapestHour !== null ? `₹${cheapestHour}` : "—" },
    { label: "TOURNAMENTS", value: String(tournaments.length), accent: tournaments.length > 0 },
  ];

  return (
    <main className="min-h-screen bg-[#0b0b0c] font-display text-[#f2f0ea]">
      <ActiveSessionTimer />

      {/* ── hero ─────────────────────────────────────────────────────── */}
      <section className="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)] items-end gap-10 px-4 pb-8 pt-6 sm:px-8 sm:pb-12 sm:pt-16 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:gap-14 lg:px-12 lg:pb-16 lg:pt-20">
        <div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tracking-[0.15em] sm:tracking-[0.22em] sm:text-xs">
            <span className="flex items-center gap-2 bg-[#d8ff3c] px-2.5 py-[5px] font-semibold text-[#0b0b0c]">
              <span className="block h-1.5 w-1.5 animate-pulse bg-[#0b0b0c]" />
              BOOK ONLINE
            </span>
            <span className="text-[#f2f0ea]/55">
              {cities.length > 0 ? cities.join(" · ").toUpperCase() : "GAMING CAFÉS"}
            </span>
          </div>

          <h1 className="mb-0 mt-6 text-[24px] sm:text-[clamp(36px,6vw,140px)] font-black uppercase leading-[0.86] tracking-[-0.05em]">
            Book the seat.
            <br />
            Skip the <span className="text-[#d8ff3c]">queue.</span>
          </h1>

          <p className="mb-0 mt-6 max-w-[540px] text-[16px] leading-relaxed text-[#f2f0ea]/60 sm:text-[18px]">
            See what&apos;s free at gaming cafés near you. Pick a machine and an hour, book in a minute, and just
            show your booking code at the counter.
          </p>

          <div className="mt-6 sm:mt-8 flex flex-wrap gap-3">
            <a
              href="#venues"
              className="bg-[#d8ff3c] px-5 py-2.5 sm:py-5 text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 sm:px-10 sm:text-[16px]"
            >
              FIND A CAFÉ →
            </a>
            <Link
              href="/tournaments"
              className="border-[1.5px] border-[#f2f0ea]/25 px-5 sm:px-7 py-2.5 sm:py-5 text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea] sm:text-[16px]"
            >
              TOURNAMENTS
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 border-l border-t border-[#f2f0ea]/10">
            {stats.map((stat) => (
              <div key={stat.label} className="border-b border-r border-[#f2f0ea]/10 px-3.5 sm:px-5 py-3 sm:py-5">
                <div className="font-mono text-[10.5px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">{stat.label}</div>
                <div
                  className="mt-2 text-[16px] sm:text-[clamp(22px,3vw,44px)] font-black leading-none tracking-[-0.03em]"
                  style={{ color: stat.accent ? "#d8ff3c" : "#f2f0ea" }}
                >
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          {nextTournament ? (
            <Link
              href="/tournaments"
              className="block border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.06] p-3 sm:p-5 transition-colors hover:bg-[#d8ff3c]/[0.12]"
            >
              <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">NEXT TOURNAMENT</div>
              <div className="mt-2 text-[14px] sm:text-[22px] font-black uppercase leading-tight tracking-[-0.01em]">
                {nextTournament.game} · {formatWhen(nextTournament)}
              </div>
              <div className="mt-1.5 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/55">
                {[
                  nextTournament.prize_amount
                    ? `₹${Number(nextTournament.prize_amount).toLocaleString("en-IN")} PRIZE`
                    : null,
                  nextTournament.max_participants
                    ? `${nextTournament.current_participants ?? 0}/${nextTournament.max_participants} IN`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </Link>
          ) : (
            <div className="border border-[#f2f0ea]/[0.16] p-3 sm:p-5">
              <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/50">TOURNAMENTS</div>
              <div className="mt-2 text-[15px] sm:text-[20px] font-black uppercase leading-tight">Nothing scheduled yet</div>
              <div className="mt-1.5 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/45">ASK YOUR CAFÉ ABOUT HOSTING ONE</div>
            </div>
          )}
        </div>
      </section>

      {/* ── ticker ───────────────────────────────────────────────────── */}
      {ticker && (
        <div className="flex h-[46px] items-center overflow-hidden border-y border-[#f2f0ea]/[0.12] bg-[#f2f0ea]/[0.02]">
          <div className="animate-[bmg-marquee_40s_linear_infinite] whitespace-nowrap font-mono text-[11px] tracking-[0.16em] sm:tracking-[0.26em] text-[#f2f0ea]/40 sm:text-xs">
            {ticker}
            {ticker}
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1400px] px-4 pb-20 sm:px-8 lg:px-12">
        {/* ── 1. venues ──────────────────────────────────────────────── */}
        <Section id="venues" number={1} title="Find a café" hint={`${filtered.length} ${filtered.length === 1 ? "CAFÉ" : "CAFÉS"}`}>
          <div className="flex flex-col items-stretch border-[1.5px] border-[#f2f0ea]/[0.18] md:flex-row">
            <div className="flex flex-1 items-center gap-3.5 px-5">
              <span aria-hidden="true" className="font-mono text-[14px] sm:text-[15px] text-[#f2f0ea]/40">⌕</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search cafés, areas, games…"
                aria-label="Search cafés"
                className="w-full border-none bg-transparent py-4 sm:py-5 text-[16px] font-bold text-[#f2f0ea] outline-none placeholder:font-normal placeholder:text-[#f2f0ea]/35"
              />
            </div>

            <label className="flex items-center gap-3 border-t-[1.5px] border-[#f2f0ea]/[0.18] px-5 md:border-l-[1.5px] md:border-t-0">
              <span className="sr-only">Sort by</span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortKey)}
                className="cursor-pointer border-none bg-transparent py-4 font-mono text-[12px] uppercase tracking-[0.14em] text-[#f2f0ea]/70 outline-none md:py-0"
              >
                <option value="relevance" className="bg-[#111113]">SORT: FEATURED</option>
                <option value="price_asc" className="bg-[#111113]">SORT: CHEAPEST</option>
                <option value="price_desc" className="bg-[#111113]">SORT: DEAREST</option>
              </select>
            </label>
          </div>

          {availableRigs.length > 0 && (
            <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {[{ key: "all" as const, label: "ALL" }, ...availableRigs].map((entry) => {
                const on = rig === entry.key;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setRig(entry.key as RigKey | "all")}
                    className={`h-9 shrink-0 border-[1.5px] px-4 text-[12px] font-black sm:h-11 sm:px-5 sm:text-[13px] tracking-[0.1em] transition-colors ${
                      on
                        ? "border-[#d8ff3c] bg-[#d8ff3c] text-[#0b0b0c]"
                        : "border-[#f2f0ea]/20 text-[#f2f0ea]/75 hover:border-[#f2f0ea]"
                    }`}
                  >
                    {entry.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-6 sm:mt-8">
            {filtered.length === 0 ? (
              <div className="border border-[#f2f0ea]/[0.16] p-3 sm:p-8">
                <p className="m-0 text-[14px] sm:text-[clamp(18px,2.5vw,30px)] font-black uppercase leading-tight tracking-[-0.02em]">
                  Nothing matches that
                </p>
                <p className="mb-0 mt-2 text-[14px] sm:text-[15px] text-[#f2f0ea]/55">Try a different search, or pick ALL.</p>
              </div>
            ) : (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((cafe) => (
                  <VenueCard key={cafe.id} cafe={cafe} open={openNow[cafe.id] ?? null} />
                ))}
              </div>
            )}
          </div>
        </Section>

        {/* ── 2. how it works ────────────────────────────────────────── */}
        <Section number={2} title="How it works" hint="ABOUT A MINUTE">
          <div className="grid grid-cols-[minmax(0,1fr)] border-l border-t border-[#f2f0ea]/10 sm:grid-cols-3">
            {[
              { t: "Pick a café", d: "See its machines, prices and what is free right now." },
              { t: "Pick a seat and an hour", d: "Choose the machine, the day, the time and how long. Pay by UPI or at the café." },
              { t: "Show your code", d: "Walk in, show your booking code at the counter, and play." },
            ].map((step, i) => (
              <div key={step.t} className="border-b border-r border-[#f2f0ea]/10 p-5 sm:p-6">
                <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(i + 1).padStart(2, "0")}</span>
                <div className="mt-2 text-[15px] sm:text-[20px] font-black uppercase leading-tight tracking-[-0.01em]">{step.t}</div>
                <div className="mt-1.5 text-[14px] leading-relaxed text-[#f2f0ea]/55">{step.d}</div>
              </div>
            ))}
          </div>
        </Section>

        {/* ── 3. for café owners ─────────────────────────────────────── */}
        <Section number={3} title="Run a gaming café?">
          <div className="flex flex-col gap-6 border border-[#d8ff3c]/30 bg-[#d8ff3c]/[0.06] p-3 sm:p-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-[640px]">
              <p className="m-0 text-[14px] sm:text-[clamp(19px,2.8vw,36px)] font-black uppercase leading-[1.05] tracking-[-0.02em]">
                Your own website, online bookings and a counter dashboard
              </p>
              <p className="mb-0 mt-3 text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/60">
                Every café on BookMyGame gets its own page with prices, photos, hours and a Book button, plus a QR
                poster for the counter, wallet and points for regulars, and one screen to run the floor.
              </p>
            </div>
            <Link
              href="/contact"
              className="shrink-0 self-start bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-5 text-[13px] sm:text-[15px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110 lg:self-auto"
            >
              TALK TO US →
            </Link>
          </div>
        </Section>
      </div>

      <PWAInstaller />
    </main>
  );
}

function Section({
  id,
  number,
  title,
  hint,
  children,
}: {
  id?: string;
  number: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mt-8 scroll-mt-[96px] border-t border-[#f2f0ea]/10 pt-4 sm:mt-16 sm:pt-8">
      <div className="mb-6 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        <h2 className="m-0 text-[16px] sm:text-[clamp(22px,3.4vw,44px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
        {hint && <span className="ml-auto font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/**
 * One café as a card: its picture (a logo is shown whole, not cropped),
 * whether it is open, its offer, its machines and its price.
 */
function VenueCard({ cafe, open }: { cafe: Cafe; open: boolean | null }) {
  const seats = seatsIn(cafe);
  const rigs = RIGS.filter((entry) => countOf(cafe, entry.key) > 0).slice(0, 4);
  const price = Number(cafe.hourly_price) || 0;

  return (
    <Link
      href={`/cafes/${cafe.slug || cafe.id}`}
      className="group flex flex-col border border-[#f2f0ea]/[0.16] transition-colors hover:border-[#d8ff3c]"
    >
      <div className="relative aspect-[16/10] overflow-hidden border-b border-[#f2f0ea]/10 bg-[#151517]">
        <CafeHeroImage sources={cafe.cover_url ? [cafe.cover_url] : []} name={cafe.name} containLast />
        <span
          className="absolute left-3 top-3 px-2.5 py-[5px] font-mono text-[10.5px] font-semibold tracking-[0.14em]"
          style={
            open === true
              ? { background: "#d8ff3c", color: "#0b0b0c" }
              : open === false
                ? { background: "rgba(11,11,12,.8)", color: "rgba(242,240,234,.7)" }
                : { background: "rgba(11,11,12,.8)", color: "#f2f0ea" }
          }
        >
          {open === true ? "OPEN NOW" : open === false ? "CLOSED NOW" : seats > 0 ? `${seats} SEATS` : "BOOKABLE"}
        </span>
        {cafe.city && (
          <span className="absolute right-3 top-3 bg-[#0b0b0c]/80 px-2.5 py-[5px] font-mono text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/75">
            {cafe.city.toUpperCase()}
          </span>
        )}
      </div>

      {cafe.offers && (
        <div className="flex items-center gap-2.5 bg-[#ff5c2b] px-4 py-2.5 text-[13px] font-bold leading-snug text-[#0b0b0c]">
          <span className="shrink-0 border-[1.5px] border-[#0b0b0c] px-1.5 py-px font-mono text-[10px] tracking-[0.12em] sm:tracking-[0.16em]">OFFER</span>
          <span className="line-clamp-1">{cafe.offers}</span>
        </div>
      )}

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div>
          <div className="text-[14px] sm:text-[24px] font-black uppercase leading-[1.05] tracking-[-0.02em]">{cafe.name}</div>
          {cafe.address && (
            <div className="mt-2 line-clamp-1 text-[14px] text-[#f2f0ea]/55">{cafe.address}</div>
          )}
        </div>

        {rigs.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {rigs.map((entry) => (
              <span
                key={entry.key}
                className="border border-[#f2f0ea]/[0.16] px-2.5 py-1.5 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/75"
              >
                {countOf(cafe, entry.key)} {entry.label}
              </span>
            ))}
          </div>
        )}

        {cafe.opening_hours && (
          <div className="font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/45">{cafe.opening_hours.toUpperCase()}</div>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-[#f2f0ea]/10 pt-4">
          <div>
            <div className="whitespace-nowrap font-mono text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/45">FROM / HOUR</div>
            <div className="mt-1 text-[17px] sm:text-[32px] font-black leading-none tracking-[-0.02em]">{price > 0 ? `₹${price}` : "—"}</div>
          </div>
          <span className="shrink-0 whitespace-nowrap bg-[#d8ff3c] px-5 py-3.5 text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] group-hover:brightness-110">
            BOOK →
          </span>
        </div>
      </div>
    </Link>
  );
}

function formatWhen(tournament: TournamentPreview): string {
  try {
    const when = new Date(tournament.tournament_date);
    const day = when.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    return tournament.tournament_time ? `${day}, ${tournament.tournament_time}` : day;
  } catch {
    return tournament.tournament_date;
  }
}
