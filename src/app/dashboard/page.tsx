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
import ScreenTitle from "@/components/ScreenTitle";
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
  const [activeTab, setActiveTab] = useState<"upcoming" | "history">("upcoming");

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

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          console.error("[Dashboard] auth error:", authError);
          throw authError;
        }

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: bookingRows, error: bookingError } = await supabase
          .from("bookings")
          .select("*")
          .eq("user_id", user.id)
          .order("booking_date", { ascending: false })
          .limit(50);

        if (bookingError) {
          console.error("Supabase bookingError:", bookingError);
          throw bookingError;
        }

        if (!bookingRows || bookingRows.length === 0) {
          if (!cancelled) setBookings([]);
          return;
        }

        const cafeIds = Array.from(
          new Set(
            bookingRows.map((b: BookingRow) => b.cafe_id).filter((id): id is string => !!id)
          )
        );

        const cafeMap = new Map<string, CafeRow>();

        if (cafeIds.length > 0) {
          const { data: cafeRows, error: cafeError } = await supabase
            .from("cafes")
            .select("id, name, address, city, cover_url")
            .in("id", cafeIds);

          if (cafeError) {
            console.error("Supabase cafeError:", cafeError);
            throw cafeError;
          }

          (cafeRows || []).forEach((c: CafeRow) => cafeMap.set(c.id, c));
        }

        const merged: BookingWithCafe[] = (bookingRows as BookingRow[]).map((b) => ({
          ...b,
          cafe: b.cafe_id ? cafeMap.get(b.cafe_id) ?? null : null,
        }));

        if (!cancelled) setBookings(merged);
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

  const showing = activeTab === "upcoming" ? upcoming : past;

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="min-h-screen bg-[#0b0b0c] font-display text-[#f2f0ea]">
        <AccountTabs />
        <ScreenTitle
          title="My bookings"
          meta={`${upcoming.length} UPCOMING · ${past.length} PAST`}
        />

        <div className="px-5 sm:px-8 lg:px-12">
          <ActiveSessionTimer />
          <LeaveReviewPrompt />
        </div>

        <div className="flex gap-2.5 px-5 pb-7 pt-4 sm:px-8 lg:px-12">
          {(["upcoming", "history"] as const).map((tab) => {
            const on = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className="border px-6 py-3 font-mono text-xs font-semibold tracking-[0.18em] transition-colors"
                style={
                  on
                    ? { background: "#d8ff3c", borderColor: "#d8ff3c", color: "#0b0b0c" }
                    : {
                        background: "transparent",
                        borderColor: "rgba(242,240,234,.16)",
                        color: "rgba(242,240,234,.55)",
                      }
                }
              >
                {tab === "upcoming" ? `UPCOMING (${upcoming.length})` : `PAST & CANCELLED (${past.length})`}
              </button>
            );
          })}
        </div>

        {loading && (
          <div className="border-t border-[#f2f0ea]/[0.12] px-5 py-16 font-mono text-xs tracking-[0.2em] text-[#f2f0ea]/40 sm:px-8 lg:px-12">
            LOADING YOUR BOOKINGS…
          </div>
        )}

        {errorMsg && !loading && (
          <div className="mx-5 mb-8 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] px-6 py-5 text-sm font-semibold text-[#ff5c2b] sm:mx-8 lg:mx-12">
            {errorMsg}
          </div>
        )}

        {!loading && !errorMsg && showing.length === 0 && (
          <div className="border-t border-[#f2f0ea]/[0.12] px-5 py-16 sm:px-8 lg:px-12">
            <h2 className="text-2xl font-black tracking-[-0.02em]">
              {activeTab === "upcoming" ? "Nothing booked yet" : "Nothing played yet"}
            </h2>
            <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-[#f2f0ea]/55">
              {activeTab === "upcoming"
                ? "Pick a café, pick an hour, and your seat is held."
                : "Sessions you have finished show up here."}
            </p>
            <Link
              href="/"
              className="mt-7 inline-block bg-[#d8ff3c] px-8 py-4 font-display text-[13px] font-black tracking-[0.14em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
            >
              BROWSE CAFÉS →
            </Link>
          </div>
        )}

        {!loading && !errorMsg && activeTab === "upcoming" && upcoming.length > 0 && (
          <div className="flex flex-col border-t border-[#f2f0ea]/[0.12]">
            {upcoming.map((booking) => {
              const state = stateOf(booking);
              const cafe = booking.cafe;
              const minutes = booking.duration ?? (booking.hours ? booking.hours * 60 : null);
              const mapQuery = [cafe?.name, cafe?.address, cafe?.city].filter(Boolean).join(", ");

              return (
                <div
                  key={booking.id}
                  className="border-b border-[#f2f0ea]/10 px-5 py-6 sm:px-8 lg:px-12"
                >
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <span
                        className="inline-block whitespace-nowrap px-2.5 py-[5px] font-mono text-[10.5px] font-semibold tracking-[0.14em]"
                        style={{ background: state.bg, color: state.fg }}
                      >
                        {state.label}
                      </span>

                      <div className="mt-3 text-[22px] font-black leading-tight tracking-[-0.02em] sm:text-[26px]">
                        {shortDate(booking.booking_date)} · {timeRange(booking.start_time, minutes)}
                      </div>
                      <div className="mt-1.5 text-[15px] font-bold text-[#f2f0ea]/80">
                        {cafe?.name || "Your booking"}
                        {minutes ? (
                          <span className="font-normal text-[#f2f0ea]/45"> · {lengthLabel(minutes)}</span>
                        ) : null}
                      </div>

                      <p
                        className="mt-3 max-w-[60ch] text-[13.5px] leading-relaxed"
                        style={{ color: state.label === "WAITING FOR CAFÉ" ? "#fde68a" : "rgba(242,240,234,.6)" }}
                      >
                        {state.message}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col gap-3 lg:w-[260px]">
                      <div className="flex items-end justify-between gap-4 border border-[#f2f0ea]/[0.12] px-4 py-3">
                        <div>
                          <div className="font-mono text-[10px] tracking-[0.18em] text-[#f2f0ea]/40">BOOKING REF</div>
                          <div className="mt-1 font-mono text-lg font-semibold tracking-[0.1em]">
                            {booking.id.slice(0, 8).toUpperCase()}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-[10px] tracking-[0.16em] text-[#f2f0ea]/40">
                            {state.amountLabel}
                          </div>
                          <div className="mt-1 text-lg font-extrabold">
                            ₹{(booking.total_amount ?? 0).toLocaleString("en-IN")}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          href={`/bookings/${booking.id}`}
                          className="bg-[#d8ff3c] px-3 py-3 text-center font-display text-[12px] font-black tracking-[0.12em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                        >
                          VIEW
                        </Link>
                        {mapQuery ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="border border-[#f2f0ea]/20 px-3 py-3 text-center font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/60 transition-colors hover:border-[#f2f0ea] hover:text-[#f2f0ea]"
                          >
                            DIRECTIONS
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
                          className="text-center font-mono text-[11px] tracking-[0.16em] text-[#ff5c2b]/80 transition-colors hover:text-[#ff5c2b] disabled:opacity-50"
                        >
                          {cancelingId === booking.id ? "CANCELLING…" : "CANCEL BOOKING"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="flex flex-wrap items-center justify-between gap-6 px-5 pb-14 pt-8 sm:px-8 lg:px-12">
              <span className="font-mono text-xs tracking-[0.16em] text-[#f2f0ea]/40">
                WANT ANOTHER SEAT THIS WEEK?
              </span>
              <Link
                href="/"
                className="border border-[#d8ff3c] px-7 py-4 font-mono text-xs font-semibold tracking-[0.2em] text-[#d8ff3c] transition-colors hover:bg-[#d8ff3c] hover:text-[#0b0b0c]"
              >
                BROWSE CAFÉS
              </Link>
            </div>
          </div>
        )}

        {!loading && !errorMsg && activeTab === "history" && past.length > 0 && (
          <div className="border-t border-[#f2f0ea]/[0.12] pb-14">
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
                  className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-[#f2f0ea]/[0.08] px-5 py-[22px] transition-colors hover:bg-[#f2f0ea]/[0.03] sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,0.8fr)_110px_90px] sm:px-8 lg:px-12"
                >
                  <span className="whitespace-nowrap font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/35">
                    {shortDate(booking.booking_date)}
                  </span>
                  <span className="truncate text-base font-bold">
                    {booking.cafe?.name || "Booking"}
                  </span>
                  <span className="hidden truncate font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/40 sm:block">
                    {booking.start_time || ""}
                    {booking.hours ? ` · ${booking.hours}H` : ""}
                  </span>
                  <span
                    className="whitespace-nowrap font-mono text-[11px] tracking-[0.14em]"
                    style={{ color: state.fg === "#0b0b0c" ? "#d8ff3c" : state.fg }}
                  >
                    {state.label}
                  </span>
                  <span className="justify-self-end whitespace-nowrap text-base font-extrabold">
                    ₹{(booking.total_amount ?? 0).toLocaleString("en-IN")}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}
