"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CONSOLE_LABELS } from "@/lib/constants";
import type { ConsoleId } from "@/lib/constants";
import type {
  ConsoleAvailability,
  ConsolePricingTier,
  DayOption,
  TimeSlot,
} from "@/types/booking";
import { fetchLiveAvailability } from "@/lib/availabilityService";
import { generateTickets } from "@/lib/ticketService";
import { findGame, gameSessionPrice, gamesForConsole, type CafeGame } from "@/lib/gamePricing";
import { getOpeningWindow, type OpeningWindow } from "@/lib/openingHours";
import { indianPhone, whatsappLink } from "@/lib/cafeWebsite";
import CafeSiteHeader from "@/components/CafeSiteHeader";

/**
 * The customer booking flow.
 *
 * The components, services and types for this were all written, along with the
 * checkout page, but nothing ever assembled them — so /checkout waited for a
 * draft in sessionStorage that nothing created, and there was no way to book
 * from the site at all. This is the page that connects them.
 *
 * Everything is on one screen: what to play, which day, what time, how long,
 * and one button. The soonest start time is already picked, so the shortest
 * booking is two taps - the machine, then Continue - and every choice stays in
 * view, so nobody books the wrong day without seeing it.
 */

type CafeRow = {
  id: string;
  name: string;
  slug?: string | null;
  cover_url?: string | null;
  phone?: string | null;
  offers?: string | null;
  hourly_price: number | null;
  ps5_count: number | null;
  ps4_count: number | null;
  xbox_count: number | null;
  pc_count: number | null;
  pool_count: number | null;
  snooker_count: number | null;
  arcade_count: number | null;
  vr_count: number | null;
  steering_wheel_count: number | null;
  racing_sim_count: number | null;
  opening_hours: string | null;
};

/** Which cafe column holds the count for each console. */
const COUNT_FIELD: Record<string, keyof CafeRow> = {
  ps5: "ps5_count",
  ps4: "ps4_count",
  xbox: "xbox_count",
  pc: "pc_count",
  pool: "pool_count",
  snooker: "snooker_count",
  arcade: "arcade_count",
  vr: "vr_count",
  steering: "steering_wheel_count",
  racing_sim: "racing_sim_count",
};

const DAYS_AHEAD = 7;

/** India local date, since bookings are stored as café-local dates. */
function indiaDateString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function buildDays(): DayOption[] {
  const today = new Date();
  const todayKey = indiaDateString(today);

  return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
    const date = new Date(today);
    date.setDate(date.getDate() + offset);
    const key = indiaDateString(date);

    return {
      key,
      dayName: date.toLocaleDateString("en-IN", { weekday: "short" }),
      dayNum: String(date.getDate()),
      month: date.toLocaleDateString("en-IN", { month: "short" }),
      isToday: key === todayKey,
    };
  });
}

/** Shortest session on offer. A slot with less than this left before closing
 *  is not worth showing. */
const MIN_SESSION_MINUTES = 30;

/**
 * Half-hour slots across the café's own opening hours.
 *
 * These used to be hardcoded 10am–11pm regardless of the café. A venue open
 * until 2am lost its busiest hours, and one opening at noon offered slots it
 * could not honour.
 *
 * Slots already gone are dropped for today, so someone cannot book a session
 * that started an hour ago.
 */
/** A start time, and where it sits in the café's day (minutes from midnight, past 1440 after midnight). */
type Slot = TimeSlot & { startMinutes: number };

function buildSlots(dateKey: string, window: OpeningWindow): Slot[] {
  const now = new Date();
  const isToday = dateKey === indiaDateString(now);

  const nowMinutes = isToday
    ? (() => {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(now);
        const [h, m] = parts.split(":").map(Number);
        return h * 60 + m;
      })()
    : -1;

  const slots: Slot[] = [];
  const lastStart = window.closeMinutes - MIN_SESSION_MINUTES;

  for (let start = window.openMinutes; start <= lastStart; start += 30) {
    // Past midnight the clock has wrapped, but the slot still belongs to this
    // café-day: 1:00 AM on a venue closing at 2 AM is the tail of tonight.
    const clockMinutes = start % (24 * 60);

    if (isToday && clockMinutes === start && start <= nowMinutes) continue;

    const hour = Math.floor(clockMinutes / 60);
    const minutes = clockMinutes % 60;
    const period = hour >= 12 ? "PM" : "AM";
    const display = hour % 12 || 12;

    slots.push({
      label: `${display}:${String(minutes).padStart(2, "0")} ${period}`,
      hour,
      minutes,
      // Evening is busiest wherever the café's day ends.
      isPeak: hour >= 18 && hour < 22,
      startMinutes: start,
    });
  }

  return slots;
}

export default function BookCafePage() {
  const router = useRouter();
  const params = useParams();
  const cafeParam = String(params?.id || "");

  const [cafe, setCafe] = useState<CafeRow | null>(null);
  const [pricing, setPricing] = useState<Partial<Record<ConsoleId, ConsolePricingTier>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Built once when the page opens. useState's initializer is guaranteed to
  // run once; useMemo is only a hint React may drop.
  const [days] = useState(buildDays);
  const [selectedDate, setSelectedDate] = useState(days[0]?.key ?? "");
  // Empty means "the soonest slot": the first one on the list, worked out
  // below, so it stays right when the day changes.
  const [pickedTime, setSelectedTime] = useState("");
  const [pickedDuration, setDuration] = useState<30 | 60 | 90>(60);
  // What the customer clicked. The console shown is derived from it below,
  // falling back to one the café actually has.
  const [quantities, setQuantities] = useState<Partial<Record<ConsoleId, number>>>({});
  // Games priced above their console (GTA 6 on PS5), and which one - if any -
  // the customer picked for each kind of machine.
  const [games, setGames] = useState<CafeGame[]>([]);
  const [gameChoice, setGameChoice] = useState<Partial<Record<ConsoleId, string>>>({});
  const [availability, setAvailability] = useState<Partial<Record<ConsoleId, ConsoleAvailability>>>({});

  // The café's real hours, falling back to a sensible day if the free-text
  // field cannot be read.
  const openingWindow = useMemo(() => getOpeningWindow(cafe?.opening_hours), [cafe?.opening_hours]);

  const slots = useMemo(
    () => buildSlots(selectedDate, openingWindow),
    [selectedDate, openingWindow]
  );

  const selectedTime =
    pickedTime && slots.some((slot) => slot.label === pickedTime) ? pickedTime : slots[0]?.label ?? "";

  // A session has to finish by closing time. Lengths that would run past it
  // are greyed out, and a length the new start time cannot fit drops to the
  // longest one that does - shown in the bar - instead of being refused at
  // checkout.
  const minutesToClose = (() => {
    const slot = slots.find((entry) => entry.label === selectedTime);
    return slot ? openingWindow.closeMinutes - slot.startMinutes : Infinity;
  })();
  const lengthFits = (minutes: number) => minutes <= minutesToClose;
  const duration: 30 | 60 | 90 = lengthFits(pickedDuration)
    ? pickedDuration
    : (([90, 60, 30] as const).find(lengthFits) ?? 30);

  // ---------------------------------------------------------------- load café

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // One trip, through the server: the café, its price list and its game
        // prices together. It used to be two reads straight from the
        // database, one after the other - slower, and blocked outright by some
        // providers. The route accepts either the id or the SEO slug, matching
        // how café pages are linked from elsewhere.
        const res = await fetch(`/api/cafes/${encodeURIComponent(cafeParam)}/booking-setup`);
        const body = await res.json().catch(() => ({}));

        if (cancelled) return;

        if (!res.ok || !body.cafe) {
          setError("This café could not be found.");
          return;
        }

        const row = body.cafe as CafeRow;
        setCafe(row);
        // No games is a fine answer.
        setGames(Array.isArray(body.games) ? body.games : []);

        const pricingRows: { console_type: string; quantity: number | string; duration_minutes: number | string; price: number | string }[] =
          Array.isArray(body.pricing) ? body.pricing : [];

        // console_pricing holds one row per (kind, how many, how long) — it has
        // no qty1_60min column and never did. Casting a row to a tier therefore
        // produced an object of undefined prices, every machine fell through to
        // the cafe's flat hourly_price, and a PS5 hour that costs 150 at the
        // counter was sold here for 100. This folds the rows into the tier the
        // rest of the screen reads.
        const map: Partial<Record<ConsoleId, ConsolePricingTier>> = {};
        for (const entry of pricingRows || []) {
          const type = entry.console_type as ConsoleId;
          const qty = Number(entry.quantity) || 1;
          const minutes = Number(entry.duration_minutes);

          // The tiers only go to four seats and two lengths; anything else on
          // the price list belongs to a flow this screen does not offer.
          if (qty < 1 || qty > 4) continue;
          if (minutes !== 30 && minutes !== 60) continue;

          const tier: ConsolePricingTier = map[type] ?? {
            qty1_30min: null, qty1_60min: null,
            qty2_30min: null, qty2_60min: null,
            qty3_30min: null, qty3_60min: null,
            qty4_30min: null, qty4_60min: null,
          };

          tier[`qty${qty}_${minutes}min` as keyof ConsolePricingTier] =
            Number(entry.price) || null;
          map[type] = tier;
        }
        setPricing(map);
      } catch {
        if (!cancelled) setError("Something went wrong loading this café.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cafeParam]);

  // ------------------------------------------------------ derived café config

  const consoleLimits = useMemo(() => {
    const limits: Partial<Record<ConsoleId, number>> = {};
    if (!cafe) return limits;

    for (const [consoleId, field] of Object.entries(COUNT_FIELD)) {
      const count = Number(cafe[field] ?? 0);
      if (count > 0) limits[consoleId as ConsoleId] = count;
    }
    return limits;
  }, [cafe]);

  const availableConsoles = useMemo(
    () => Object.keys(consoleLimits) as ConsoleId[],
    [consoleLimits]
  );

  // --------------------------------------------------------- live availability

  const loadAvailability = useCallback(async () => {
    if (!cafe || !selectedDate || !selectedTime) return;

    const result = await fetchLiveAvailability({
      cafeId: cafe.id,
      selectedDate,
      selectedTime,
      selectedDuration: duration,
      availableConsoles,
      consoleLimits,
    });

    setAvailability(result);
  }, [cafe, selectedDate, selectedTime, duration, availableConsoles, consoleLimits]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    loadAvailability();
  }, [loadAvailability]);

  // ------------------------------------------------------------------ pricing

  const fallbackPrice = Number(cafe?.hourly_price) || 100;

  const priceFor = useCallback(
    (consoleId: ConsoleId, qty: number) => {
      const game = findGame(games, consoleId, gameChoice[consoleId]);
      if (game) return gameSessionPrice(game, qty, duration);

      const tickets = generateTickets(consoleId, pricing[consoleId] ?? null, fallbackPrice, duration);
      return tickets.find((t) => t.players === qty)?.price ?? fallbackPrice;
    },
    [pricing, fallbackPrice, duration, games, gameChoice]
  );

  const totalAmount = useMemo(
    () =>
      Object.entries(quantities).reduce(
        (sum, [consoleId, qty]) => sum + (qty ? priceFor(consoleId as ConsoleId, qty) : 0),
        0
      ),
    [quantities, priceFor]
  );

  const totalTickets = useMemo(
    () => Object.values(quantities).reduce((sum, qty) => sum + (qty || 0), 0),
    [quantities]
  );

  /** Machines free at the chosen time. Before the count arrives, the café's total. */
  const freeFor = useCallback(
    (consoleId: ConsoleId) => availability[consoleId]?.available ?? consoleLimits[consoleId] ?? 0,
    [availability, consoleLimits]
  );

  // A pick the new time cannot honour (two PS5s when one is free) is shown as
  // a problem and blocks Continue, rather than quietly changed. Prices follow
  // the length on their own, so changing it keeps what was picked.
  const overBooked = Object.entries(quantities).some(
    ([consoleId, qty]) => (qty ?? 0) > freeFor(consoleId as ConsoleId)
  );

  /** Tapping a machine picks it for one player; tapping it again removes it. */
  const toggleConsole = (consoleId: ConsoleId) => {
    setQuantities((prev) => {
      const updated = { ...prev };
      if (updated[consoleId]) delete updated[consoleId];
      else if (freeFor(consoleId) > 0) updated[consoleId] = 1;
      return updated;
    });
  };

  const adjustQuantity = (consoleId: ConsoleId, delta: number) => {
    setQuantities((prev) => {
      const current = prev[consoleId] || 0;
      const free = availability[consoleId]?.available ?? consoleLimits[consoleId] ?? 0;
      // Capped at 4 to match the pricing tiers, which only go that far.
      const next = Math.max(0, Math.min(current + delta, Math.min(free, 4)));

      const updated = { ...prev };
      if (next === 0) delete updated[consoleId];
      else updated[consoleId] = next;
      return updated;
    });
  };

  // ------------------------------------------------------------------ confirm

  const goToCheckout = () => {
    if (!cafe || totalTickets === 0 || !selectedTime || overBooked) return;

    const draft = {
      cafeId: cafe.id,
      cafeName: cafe.name,
      // For the café's own header and offer on the checkout page.
      cafeSlug: cafe.slug ?? null,
      cafeLogo: cafe.cover_url ?? null,
      cafePhone: cafe.phone ?? null,
      cafeOffer: cafe.offers ?? null,
      bookingDate: selectedDate,
      timeSlot: selectedTime,
      durationMinutes: duration,
      source: "online" as const,
      tickets: Object.entries(quantities).map(([consoleId, qty]) => ({
        ticketId: `${consoleId}_${qty}_${Date.now()}`,
        console: consoleId as ConsoleId,
        title:
          `${CONSOLE_LABELS[consoleId as ConsoleId] || consoleId}` +
          (gameChoice[consoleId as ConsoleId] ? ` · ${gameChoice[consoleId as ConsoleId]}` : "") +
          ` | ${qty} Console${qty! > 1 ? "s" : ""}`,
        price: priceFor(consoleId as ConsoleId, qty!),
        quantity: qty!,
        // The server re-prices from this, never from the price above.
        game: findGame(games, consoleId, gameChoice[consoleId as ConsoleId])?.name ?? null,
      })),
      totalAmount,
    };

    // sessionStorage rather than a query string: the checkout page already reads
    // it from there, and a booking should not survive being shared as a link.
    window.sessionStorage.setItem("checkoutDraft", JSON.stringify(draft));
    router.push("/checkout");
  };

  // --------------------------------------------------------------------- view

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0b0b0c] font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
        LOADING…
      </div>
    );
  }

  if (error || !cafe) {
    return (
      <div className="min-h-screen bg-[#0b0b0c] px-5 py-16 font-display text-[#f2f0ea] sm:px-8 lg:px-12">
        <div className="font-mono text-xs tracking-[0.28em] text-[#ff5c2b]">CANNOT BOOK</div>
        <h1 className="mt-5 text-[16px] sm:text-[clamp(22px,5vw,52px)] font-black uppercase leading-[0.95] tracking-[-0.04em]">
          {error || "Café not found."}
        </h1>
      </div>
    );
  }

  const dayLabel = (key: string) => {
    const day = days.find((d) => d.key === key);
    if (!day) return "";
    if (day.isToday) return "Today";
    if (days[1]?.key === key) return "Tomorrow";
    return `${day.dayName} ${day.dayNum} ${day.month}`;
  };

  const durationLabel = duration === 30 ? "30 min" : duration === 60 ? "1 hour" : "1.5 hours";
  const pickedMachines = availableConsoles.filter((id) => (quantities[id] || 0) > 0);
  const ready = totalTickets > 0 && Boolean(selectedTime) && !overBooked;
  const cafeHref = `/cafes/${cafe.slug || cafe.id}`;
  const phone = indianPhone(cafe.phone);
  const whatsapp = whatsappLink(phone, cafe.name);
  const pickedSummary = pickedMachines
    .map(
      (id) =>
        `${CONSOLE_LABELS[id] || id}${gameChoice[id] ? ` ${gameChoice[id]}` : ""}${(quantities[id] || 0) > 1 ? ` ×${quantities[id]}` : ""}`
    )
    .join(", ");
  const whenSummary = selectedTime ? `${dayLabel(selectedDate)} · ${selectedTime} · ${durationLabel}` : "Pick a time";

  const continueButton = (extra: string) => (
    <button
      type="button"
      onClick={goToCheckout}
      disabled={!ready}
      className={`whitespace-nowrap font-display font-black tracking-[0.1em] transition-[filter] enabled:hover:brightness-110 disabled:cursor-not-allowed ${extra}`}
      style={{
        background: ready ? "#d8ff3c" : "rgba(242,240,234,.08)",
        color: ready ? "#0b0b0c" : "rgba(242,240,234,.35)",
      }}
    >
      CONTINUE →
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-[150px] font-display text-[#f2f0ea] lg:pb-16">
      <CafeSiteHeader
        name={cafe.name}
        coverUrl={cafe.cover_url}
        phone={phone}
        whatsapp={whatsapp}
        homeHref={cafeHref}
        action={{ href: cafeHref, label: "← CAFÉ PAGE", tone: "outline" }}
      />

      {cafe.offers && (
        <div className="bg-[#ff5c2b] text-[#0b0b0c]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3.5 px-4 py-3 text-[14px] font-bold leading-snug sm:px-8 sm:text-[15px]">
            <span className="border-[1.5px] border-[#0b0b0c] px-2 py-0.5 font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em]">OFFER</span>
            <span>{cafe.offers}</span>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">STEP 1 OF 2 · PICK YOUR SEAT</div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Book a seat</h1>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            {/* 1. What */}
            <Section number={1} title="Pick your machine" hint="PRICE FOR THE LENGTH BELOW">
              {availableConsoles.length === 0 ? (
                <p className="text-sm text-[#f2f0ea]/50">This café has no machines listed for booking yet.</p>
              ) : (
                <div className="grid grid-cols-2 border-l border-t border-[#f2f0ea]/10 sm:grid-cols-3">
                  {availableConsoles.map((id) => {
                    const picked = (quantities[id] || 0) > 0;
                    const free = freeFor(id);
                    const full = Boolean(selectedTime) && free === 0;

                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleConsole(id)}
                        disabled={full && !picked}
                        aria-pressed={picked}
                        className="relative flex min-h-[132px] flex-col gap-2 border-b border-r border-[#f2f0ea]/10 p-3 text-left outline-offset-[-2px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[160px] sm:p-5"
                        style={{
                          background: picked ? "rgba(216,255,60,.1)" : "#0b0b0c",
                          outline: picked ? "2px solid #d8ff3c" : "none",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-mono text-[10px] tracking-[0.12em] sm:tracking-[0.16em] sm:text-[11px]"
                            style={{ color: full ? "#ff5c2b" : "rgba(216,255,60,.85)" }}
                          >
                            {full ? "FULL AT THIS TIME" : `${free} FREE`}
                          </span>
                          <span
                            className="grid h-5 w-5 shrink-0 place-items-center border text-[12px] font-black"
                            style={{
                              borderColor: picked ? "#d8ff3c" : "rgba(242,240,234,.25)",
                              background: picked ? "#d8ff3c" : "transparent",
                              color: "#0b0b0c",
                            }}
                          >
                            {picked ? "✓" : ""}
                          </span>
                        </div>
                        <span className="text-[14px] font-black uppercase leading-tight sm:text-[22px]">{CONSOLE_LABELS[id] || id}</span>
                        <span className="mt-auto flex items-baseline gap-1.5">
                          <span className="text-[17px] font-black tracking-[-0.03em] text-[#d8ff3c] sm:text-[32px]">₹{priceFor(id, 1)}</span>
                          <span className="font-mono text-[11px] text-[#f2f0ea]/50">/ {durationLabel.toUpperCase()}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* How many of each picked machine, and the game if one costs extra. */}
              {pickedMachines.length > 0 && (
                <div className="mt-4 border border-[#f2f0ea]/[0.14]">
                  {pickedMachines.map((id) => {
                    const qty = quantities[id] || 0;
                    const free = freeFor(id);
                    const tooMany = qty > free;
                    const gameOptions = gamesForConsole(games, id);

                    return (
                      <div key={id} className="border-b border-[#f2f0ea]/[0.08] px-4 py-4 last:border-b-0 sm:px-5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[15px] sm:text-base font-black uppercase">{CONSOLE_LABELS[id] || id}</div>
                            <div className="mt-0.5 font-mono text-[11px] tracking-[0.06em] text-[#f2f0ea]/50">
                              {qty} {qty === 1 ? "PLAYER" : "PLAYERS"} · ₹{priceFor(id, qty)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => adjustQuantity(id, -1)}
                              className="h-11 w-11 border border-[#f2f0ea]/20 font-mono text-[14px] sm:text-lg transition-colors hover:border-[#f2f0ea]"
                              aria-label={`One fewer ${CONSOLE_LABELS[id] || id}`}
                            >
                              −
                            </button>
                            <span className="min-w-[24px] text-center text-[15px] sm:text-xl font-black">{qty}</span>
                            <button
                              type="button"
                              onClick={() => adjustQuantity(id, 1)}
                              disabled={qty >= Math.min(free, 4)}
                              className="h-11 w-11 bg-[#d8ff3c] font-mono text-[14px] sm:text-lg text-[#0b0b0c] transition-[filter] hover:brightness-110 disabled:bg-[#f2f0ea]/10 disabled:text-[#f2f0ea]/30"
                              aria-label={`One more ${CONSOLE_LABELS[id] || id}`}
                            >
                              +
                            </button>
                          </div>
                        </div>

                        {tooMany && (
                          <p className="mt-2 font-mono text-[11px] text-[#ff5c2b]">
                            Only {free} free at this time. Lower the number or pick another time.
                          </p>
                        )}

                        {gameOptions.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {[null, ...gameOptions].map((game) => {
                              const selected = (gameChoice[id] ?? null) === (game?.name ?? null);
                              return (
                                <button
                                  key={game?.id ?? "normal"}
                                  type="button"
                                  onClick={() =>
                                    setGameChoice((prev) => {
                                      const next = { ...prev };
                                      if (game) next[id] = game.name;
                                      else delete next[id];
                                      return next;
                                    })
                                  }
                                  className="border px-3 py-2 font-mono text-[11px] tracking-[0.06em] transition-colors"
                                  style={
                                    selected
                                      ? game
                                        ? { borderColor: "#ff5c2b", background: "rgba(255,92,43,.12)", color: "#ff5c2b" }
                                        : { borderColor: "#d8ff3c", background: "rgba(216,255,60,.12)", color: "#d8ff3c" }
                                      : { borderColor: "rgba(242,240,234,.14)", color: "rgba(242,240,234,.6)" }
                                  }
                                >
                                  {game
                                    ? `${game.name.toUpperCase()} · ₹${game.hourPrice}/HR${game.perPlayer ? " EACH" : ""}`
                                    : "ANY GAME"}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Section>

            {/* 2. Day */}
            <Section number={2} title="Which day?">
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
                {days.map((day) => {
                  const on = day.key === selectedDate;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onClick={() => {
                        setSelectedDate(day.key);
                        setSelectedTime("");
                      }}
                      className="w-[64px] shrink-0 border py-2.5 text-center transition-colors sm:w-[72px]"
                      style={{
                        borderColor: on ? "#d8ff3c" : "rgba(242,240,234,.16)",
                        background: on ? "#d8ff3c" : "transparent",
                        color: on ? "#0b0b0c" : "#f2f0ea",
                      }}
                    >
                      <div className="font-mono text-[10px] tracking-[0.12em]" style={{ opacity: 0.65 }}>
                        {day.isToday ? "TODAY" : day.dayName.toUpperCase()}
                      </div>
                      <div className="text-[14px] sm:text-[22px] font-black leading-tight">{day.dayNum}</div>
                      <div className="font-mono text-[10px] tracking-[0.12em]" style={{ opacity: 0.55 }}>
                        {day.month.toUpperCase()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Section>

            {/* 3. Time */}
            <Section number={3} title="Start time" hint={slots.length > 0 ? "SOONEST TIME IS PICKED FOR YOU" : undefined}>
              {slots.length === 0 ? (
                <p className="text-sm text-[#f2f0ea]/55">Nothing left today. Pick another day above.</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 xl:grid-cols-6">
                  {slots.map((slot) => {
                    const on = slot.label === selectedTime;
                    return (
                      <button
                        key={slot.label}
                        type="button"
                        onClick={() => setSelectedTime(slot.label)}
                        className="relative border px-1 py-3 text-center font-mono text-[12px] transition-colors sm:text-[13px]"
                        style={{
                          borderColor: on ? "#d8ff3c" : "rgba(242,240,234,.14)",
                          background: on ? "#d8ff3c" : "transparent",
                          color: on ? "#0b0b0c" : "rgba(242,240,234,.8)",
                          fontWeight: on ? 700 : 400,
                        }}
                      >
                        {slot.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </Section>

            {/* 4. Length */}
            <Section number={4} title="How long?">
              <div className="grid grid-cols-3 gap-2 sm:max-w-[480px]">
                {([30, 60, 90] as const).map((minutes) => {
                  const on = duration === minutes;
                  const fits = lengthFits(minutes);
                  return (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => setDuration(minutes)}
                      disabled={!fits}
                      title={fits ? undefined : "Runs past closing time"}
                      className="border py-4 text-center text-[14px] sm:text-[15px] font-black uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-30"
                      style={{
                        borderColor: on ? "#d8ff3c" : "rgba(242,240,234,.16)",
                        background: on ? "#d8ff3c" : "transparent",
                        color: on ? "#0b0b0c" : "#f2f0ea",
                      }}
                    >
                      {minutes === 30 ? "30 min" : minutes === 60 ? "1 hour" : "1.5 hours"}
                    </button>
                  );
                })}
              </div>
              {!lengthFits(60) && (
                <p className="mt-2 font-mono text-[11px] text-[#f2f0ea]/45">The café closes soon after this time.</p>
              )}
            </Section>
          </div>

          {/* On a wide screen the summary stays beside the choices. */}
          <aside className="sticky top-[170px] mt-7 sm:mt-10 hidden flex-col gap-5 border border-[#f2f0ea]/[0.16] p-3 sm:p-6 lg:flex 2xl:top-[186px]">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/55">YOUR BOOKING</div>
            <div>
              <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/40">WHAT</div>
              <div className="mt-1 text-[14px] sm:text-lg font-black leading-snug">{totalTickets > 0 ? pickedSummary : "Pick what to play"}</div>
            </div>
            <div>
              <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/40">WHEN</div>
              <div className="mt-1 text-[14px] sm:text-[15px] font-bold text-[#f2f0ea]/80">{whenSummary}</div>
            </div>
            <div className="flex items-baseline justify-between border-t border-[#f2f0ea]/10 pt-4">
              <span className="font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/55">TOTAL</span>
              <span className="text-[18px] sm:text-[40px] font-black tracking-[-0.03em]">₹{totalAmount.toLocaleString("en-IN")}</span>
            </div>
            {continueButton("w-full py-3 sm:py-5 text-[14px] sm:text-[15px]")}
            <p className="m-0 font-mono text-[10.5px] leading-relaxed tracking-[0.06em] text-[#f2f0ea]/40">
              NEXT: CHECK THE DETAILS AND PAY. YOUR SEAT IS HELD ONCE YOU BOOK.
            </p>
          </aside>
        </div>
      </div>

      {/* On a phone: what is being booked, the price, and the one button. */}
      <div className="fixed bottom-0 left-0 right-0 z-[100] border-t border-[#f2f0ea]/[0.12] bg-[#0b0b0c]/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-[14px] sm:px-8 lg:hidden">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-mono text-[11px] tracking-[0.06em] text-[#f2f0ea]/55">{whenSummary}</div>
            <div className="mt-0.5 truncate text-[15px] sm:text-[16px] font-black">
              {totalTickets > 0 ? `${pickedSummary} · ₹${totalAmount.toLocaleString("en-IN")}` : "Pick what to play"}
            </div>
          </div>
          {continueButton("shrink-0 px-5 py-4 text-[13px] sm:px-8")}
        </div>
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
