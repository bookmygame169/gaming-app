// src/app/dashboard/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { parseTimeToMinutes } from "@/lib/timeUtils";
import { getIndiaDateString } from "@/lib/bookingFilters";
import ActiveSessionTimer from "@/components/ActiveSessionTimer";
import LeaveReviewPrompt from "@/components/LeaveReviewPrompt";
import AccountTabs from "@/components/AccountTabs";
import PullToRefresh from "@/components/ui/PullToRefresh";

type BookingRow = {
  id: string;
  cafe_id: string | null;
  user_id?: string | null;
  booking_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  total_amount?: number | null;
  status?: string | null;
  created_at?: string | null;
  hours?: number | null;
  duration?: number | null;
  payment_mode?: string | null;
  source?: string | null;
};

type CafeRow = {
  id: string;
  name: string;
  slug?: string | null;
  address?: string | null;
  city?: string | null;
  cover_url?: string | null;
};

type BookingWithCafe = BookingRow & { cafe?: CafeRow | null };

/** "1:00 PM – 2:00 PM" from a start time and a length in minutes. */
const timeRange = (start?: string | null, minutes?: number | null) => {
  if (!start) return "Time at the counter";
  const startMinutes = parseTimeToMinutes(start);
  if (startMinutes === null || !minutes) return start;
  const end = (startMinutes + minutes) % 1440;
  const h = Math.floor(end / 60);
  const m = end % 60;
  const label = `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  return `${start} – ${label}`;
};

/** "1 hour", "1 hr 30 min". */
const lengthLabel = (minutes?: number | null) => {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h} hr ${m} min`;
  if (h) return `${h} hour${h === 1 ? "" : "s"}`;
  return `${m} min`;
};

/** "SAT 30 AUG" — short enough to sit on one mono line beside the time. */
const shortDate = (iso?: string | null) => {
  if (!iso) return "DATE NOT SET";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "DATE NOT SET";
  return date
    .toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })
    .toUpperCase()
    .replace(",", "");
};

/**
 * My bookings, in the BookMyGame Site design.
 *
 * The design's upcoming card has an unlock code on it, in the way a hotel app
 * shows a door PIN. Nothing here unlocks a machine from a phone — the counter
 * does that, or the QR on the PC itself — so the panel carries the booking
 * reference instead, under the words that say what to do with it.
 *
 * RESCHEDULE went the same way: there is no reschedule anywhere in this app,
 * and a button that only cancels while claiming to move a booking is worse
 * than not offering it. Cancel and directions are real, so both stayed.
 */
export default function DashboardPage() {
  const router = useRouter();

  const [bookings, setBookings] = useState<BookingWithCafe[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  // Bumped by pull-to-refresh. Re-running the existing effect keeps one
  // loading path rather than a second copy that can drift from it.
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(async () => {
    setRefreshKey((key) => key + 1);
    await new Promise((resolve) => setTimeout(resolve, 550));
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setErrorMsg(null);

        // The login token is read from the device (no network), then one
        // request brings the bookings with their cafés. It used to be three
        // trips one after another, straight from the phone to the database.
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;

        if (!accessToken) {
          router.replace("/login");
          return;
        }

        const res = await fetch("/api/bookings/mine", {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        });

        // An expired login is a reason to log in again, not an error.
        if (res.status === 401) {
          router.replace("/login");
          return;
        }

        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Could not load your bookings");

        if (!cancelled) setBookings((body.bookings ?? []) as BookingWithCafe[]);
      } catch (err) {
        console.error("Error loading dashboard bookings:", err);
        if (!cancelled) setErrorMsg("Could not load your bookings. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [router, refreshKey]);

  const { upcoming, past } = useMemo(() => {
    if (!bookings.length)
      return { upcoming: [] as BookingWithCafe[], past: [] as BookingWithCafe[] };

    const todayStr = getIndiaDateString();

    const isCancelled = (b: BookingWithCafe) => (b.status || "").toLowerCase() === "cancelled";
    // Newest booking first, by when it was made: the one just placed is the
    // one the customer is looking for, and it has to be at the top.
    const newestFirst = (a: BookingWithCafe, b: BookingWithCafe) =>
      (b.created_at ?? b.booking_date ?? "").localeCompare(a.created_at ?? a.booking_date ?? "");

    return {
      // Cancelled and rejected bookings are not coming up, so they live with
      // the past ones rather than sitting in Upcoming looking paid.
      upcoming: bookings
        .filter((b) => (b.booking_date ?? "") >= todayStr && !isCancelled(b))
        .sort(newestFirst),
      past: bookings
        .filter((b) => (b.booking_date ?? "") < todayStr || isCancelled(b))
        .sort(newestFirst),
    };
  }, [bookings]);

  function parseTimeString(timeStr: string): { hours: number; minutes: number } | null {
    const total = parseTimeToMinutes(timeStr);
    if (total === null) return null;
    return { hours: Math.floor(total / 60), minutes: total % 60 };
  }

  function isBookingOngoing(booking: BookingWithCafe): boolean {
    const status = (booking.status || "").toLowerCase();
    if (status === "cancelled" || status === "completed") return false;
    if (!booking.booking_date || !booking.start_time) return false;

    const now = new Date();
    if (booking.booking_date !== getIndiaDateString(now)) return false;

    const parsedStart = parseTimeString(booking.start_time);
    if (!parsedStart) return false;

    const sessionStart = new Date();
    sessionStart.setHours(parsedStart.hours, parsedStart.minutes, 0, 0);

    let sessionEnd: Date;
    if (booking.end_time) {
      const parsedEnd = parseTimeString(booking.end_time);
      if (!parsedEnd) return false;
      sessionEnd = new Date();
      sessionEnd.setHours(parsedEnd.hours, parsedEnd.minutes, 0, 0);
      if (sessionEnd.getTime() < sessionStart.getTime()) {
        sessionEnd.setDate(sessionEnd.getDate() + 1);
      }
    } else if (booking.duration) {
      sessionEnd = new Date(sessionStart.getTime() + booking.duration * 60 * 1000);
    } else {
      return false;
    }

    const currentTime = now.getTime();
    return currentTime >= sessionStart.getTime() && currentTime < sessionEnd.getTime();
  }

  /**
   * What a booking's state means, in words a customer can act on: the chip,
   * one sentence under it, and what the amount is (paid, to pay, waiting).
   */
  function stateOf(booking: BookingWithCafe) {
    const value = (booking.status || "confirmed").toLowerCase();
    const mode = (booking.payment_mode || "").toLowerCase();

    if (isBookingOngoing(booking)) {
      return {
        label: "ON NOW",
        fg: "#0b0b0c",
        bg: "#d8ff3c",
        message: "Your session is running now. Enjoy!",
        amountLabel: mode === "cash" ? "PAY AT CAFÉ" : "PAID",
      };
    }
    if (value === "cancelled") {
      return {
        label: "CANCELLED",
        fg: "#ff5c2b",
        bg: "rgba(255,92,43,.12)",
        message: "This booking was cancelled.",
        amountLabel: "NOT CHARGED",
      };
    }
    if (value === "pending" && mode === "upi") {
      return {
        label: "WAITING FOR CAFÉ",
        fg: "#facc15",
        bg: "rgba(250,204,21,.12)",
        message: "The café is checking your UPI payment. It turns Confirmed here as soon as they do.",
        amountLabel: "PAYMENT SENT",
      };
    }
    if (value === "pending") {
      return {
        label: "PAYMENT DUE",
        fg: "#ff5c2b",
        bg: "rgba(255,92,43,.12)",
        message: "Open the booking to pay.",
        amountLabel: "TO PAY",
      };
    }
    if (value === "completed") {
      return {
        label: "PLAYED",
        fg: "rgba(242,240,234,.5)",
        bg: "rgba(242,240,234,.06)",
        message: "Thanks for playing.",
        amountLabel: "PAID",
      };
    }
    return {
      label: "CONFIRMED",
      fg: "#d8ff3c",
      bg: "rgba(216,255,60,.12)",
      message: "You're booked. Show your booking ref at the counter when you arrive.",
      amountLabel: mode === "cash" ? "PAY AT CAFÉ" : "PAID",
    };
  }

  function canCancelBooking(b: BookingWithCafe) {
    const status = (b.status || "").toLowerCase();
    if (status === "cancelled") return false;
    if (!b.booking_date) return false;
    return b.booking_date >= getIndiaDateString();
  }

  async function handleCancelBooking(id: string, e: React.MouseEvent) {
    e.stopPropagation();

    const booking = bookings.find((b) => b.id === id);
    if (!booking) return;
    if (!canCancelBooking(booking)) return;

    const ok = window.confirm(
      "Are you sure you want to cancel this booking? This cannot be undone."
    );
    if (!ok) return;

    try {
      setCancelingId(id);

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        alert("Your session expired. Please sign in again.");
        return;
      }

      // The same route the booking detail page uses. Writing straight to
      // Supabase from here skipped its checks and is blocked on the cafés' ISP.
      const res = await fetch(`/api/bookings/${id}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || "Could not cancel booking");

      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: "cancelled" } : b)));
    } catch (err) {
      console.error("Cancel failed:", err);
      alert(err instanceof Error ? err.message : "Could not cancel this booking");
    } finally {
      setCancelingId(null);
    }
  }

  const ready = !loading && !errorMsg;

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
        <AccountTabs />

        <div className="px-4 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">
              {loading ? "YOUR ACCOUNT" : `${upcoming.length} COMING UP · ${past.length} PAST`}
            </div>
            <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
              My bookings
            </h1>
          </div>

          <ActiveSessionTimer />
          <LeaveReviewPrompt />

          {loading && (
            <div className="mt-7 sm:mt-10 border-t border-[#f2f0ea]/10 py-16 font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
              LOADING YOUR BOOKINGS…
            </div>
          )}

          {errorMsg && !loading && (
            <div className="mt-7 sm:mt-10 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-4 sm:px-6 py-3 sm:py-5 text-sm font-semibold text-[#ff5c2b]">
              {errorMsg}
            </div>
          )}

          {/* 1. Coming up */}
          {ready && (
            <Section number={1} title="Coming up" hint={upcoming.length ? `${upcoming.length} BOOKED` : undefined}>
              {upcoming.length === 0 ? (
                <div className="border border-[#f2f0ea]/[0.16] p-3 sm:p-8">
                  <p className="m-0 text-[14px] sm:text-[clamp(18px,2.5vw,30px)] font-black uppercase leading-tight tracking-[-0.02em]">
                    Nothing booked yet
                  </p>
                  <p className="mb-0 mt-2 max-w-[46ch] text-[14px] sm:text-[15px] leading-relaxed text-[#f2f0ea]/55">
                    Pick a café, pick an hour, and your seat is held.
                  </p>
                  <Link
                    href="/"
                    className="mt-6 inline-block bg-[#d8ff3c] px-5 sm:px-8 py-2.5 sm:py-4 font-display text-[13px] sm:text-[14px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                  >
                    FIND A CAFÉ →
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
                  {upcoming.map((booking) => {
                    const state = stateOf(booking);
                    const cafe = booking.cafe;
                    const minutes = booking.duration ?? (booking.hours ? booking.hours * 60 : null);
                    const mapQuery = [cafe?.name, cafe?.address, cafe?.city].filter(Boolean).join(", ");
                    const cafeHref = cafe ? `/cafes/${cafe.slug || cafe.id}` : null;

                    return (
                      <article key={booking.id} className="flex flex-col border border-[#f2f0ea]/[0.16]">
                        {/* Whose booking: the café, as on its own pages. */}
                        <div className="flex items-center gap-3 border-b border-[#f2f0ea]/10 px-5 py-4">
                          {cafe?.cover_url ? (
                            <img src={cafe.cover_url} alt="" className="h-10 w-10 shrink-0 object-cover" />
                          ) : (
                            <span className="h-10 w-10 shrink-0 bg-[#d8ff3c]" />
                          )}
                          {cafeHref ? (
                            <Link href={cafeHref} className="min-w-0 flex-1 truncate text-[14px] sm:text-[15px] font-black uppercase tracking-[-0.01em] hover:text-[#d8ff3c]">
                              {cafe?.name}
                            </Link>
                          ) : (
                            <span className="min-w-0 flex-1 truncate text-[14px] sm:text-[15px] font-black uppercase">Your booking</span>
                          )}
                          <span
                            className="shrink-0 whitespace-nowrap px-2.5 py-[5px] font-mono text-[10.5px] font-semibold tracking-[0.14em]"
                            style={{ background: state.bg, color: state.fg }}
                          >
                            {state.label}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                          <div>
                            <div className="text-[14px] sm:text-[clamp(19px,2.6vw,32px)] font-black uppercase leading-[1.05] tracking-[-0.02em]">
                              {shortDate(booking.booking_date)}
                            </div>
                            <div className="mt-1 text-[16px] font-bold text-[#f2f0ea]/80">
                              {timeRange(booking.start_time, minutes)}
                              {minutes ? <span className="font-normal text-[#f2f0ea]/45"> · {lengthLabel(minutes)}</span> : null}
                            </div>
                          </div>

                          <p
                            className="m-0 text-[13.5px] leading-relaxed"
                            style={{ color: state.label === "WAITING FOR CAFÉ" ? "#fde68a" : "rgba(242,240,234,.6)" }}
                          >
                            {state.message}
                          </p>

                          <div className="mt-auto flex items-end justify-between gap-4 border-t border-[#f2f0ea]/10 pt-4">
                            <div>
                              <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">BOOKING REF</div>
                              <div className="mt-1 font-mono text-[16px] sm:text-[26px] font-semibold leading-none tracking-[0.1em] text-[#d8ff3c]">
                                {booking.id.slice(0, 8).toUpperCase()}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-[10px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">{state.amountLabel}</div>
                              <div className="mt-1 text-[16px] sm:text-[28px] font-black leading-none tracking-[-0.02em]">
                                ₹{(booking.total_amount ?? 0).toLocaleString("en-IN")}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <Link
                              href={`/bookings/${booking.id}`}
                              className="bg-[#d8ff3c] py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                            >
                              VIEW BOOKING
                            </Link>
                            {mapQuery ? (
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="border-[1.5px] border-[#f2f0ea]/25 py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                              >
                                DIRECTIONS ↗
                              </a>
                            ) : (
                              <span />
                            )}
                          </div>
                          {canCancelBooking(booking) && (
                            <button
                              type="button"
                              onClick={(e) => handleCancelBooking(booking.id, e)}
                              disabled={cancelingId === booking.id}
                              className="py-1 text-center font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#ff5c2b]/80 transition-colors hover:text-[#ff5c2b] disabled:opacity-50"
                            >
                              {cancelingId === booking.id ? "CANCELLING…" : "CANCEL BOOKING"}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </Section>
          )}

          {/* 2. Past and cancelled */}
          {ready && past.length > 0 && (
            <Section number={2} title="Past & cancelled" hint={`${past.length}`}>
              <div className="border-t border-[#f2f0ea]/10">
                {past.map((booking) => {
                  const raw = stateOf(booking);
                  // A confirmed booking whose day has gone was played, even if
                  // nobody at the café marked it finished.
                  const state =
                    raw.label === "CONFIRMED" ? { ...raw, label: "PLAYED", fg: "rgba(242,240,234,.5)" } : raw;

                  return (
                    <Link
                      key={booking.id}
                      href={`/bookings/${booking.id}`}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 border-b border-[#f2f0ea]/[0.08] px-1 py-3 sm:py-5 transition-colors hover:bg-[#f2f0ea]/[0.03] sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,0.8fr)_130px_90px] sm:px-3"
                    >
                      <span className="whitespace-nowrap font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45">
                        {shortDate(booking.booking_date)}
                      </span>
                      <span className="row-start-2 truncate text-[14px] sm:text-[17px] font-black uppercase tracking-[-0.01em] sm:row-start-auto">
                        {booking.cafe?.name || "Booking"}
                      </span>
                      <span className="hidden truncate font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/40 sm:block">
                        {booking.start_time || ""}
                        {booking.duration ? ` · ${lengthLabel(booking.duration).toUpperCase()}` : ""}
                      </span>
                      <span
                        className="whitespace-nowrap text-right font-mono text-[11px] tracking-[0.14em] sm:text-left"
                        style={{ color: state.fg === "#0b0b0c" ? "#d8ff3c" : state.fg }}
                      >
                        {state.label}
                      </span>
                      <span className="row-start-2 justify-self-end whitespace-nowrap text-[14px] sm:text-[17px] font-black sm:row-start-auto">
                        ₹{(booking.total_amount ?? 0).toLocaleString("en-IN")}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </Section>
          )}

          {ready && upcoming.length > 0 && (
            <div className="mt-12 flex flex-wrap items-center justify-between gap-6 border-t border-[#f2f0ea]/10 pt-8">
              <span className="font-mono text-xs tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">WANT ANOTHER SEAT THIS WEEK?</span>
              <Link
                href="/"
                className="border-[1.5px] border-[#d8ff3c] px-5 sm:px-7 py-2.5 sm:py-4 font-display text-[13px] font-black tracking-[0.1em] text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c] hover:text-[#0b0b0c]"
              >
                FIND A CAFÉ →
              </Link>
            </div>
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
