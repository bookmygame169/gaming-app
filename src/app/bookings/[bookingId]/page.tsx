// src/app/bookings/[bookingId]/page.tsx
"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import {
  getCafePayee,
  buildUpiPaymentUrl,
  buildUpiAppOptions,
  buildAndroidUpiChooserUrl,
} from "@/lib/upi";
import { UpiAppGrid, UpiManualPay } from "@/components/UpiPayPanel";
import { getIndiaDateString } from "@/lib/bookingFilters";
import { CONSOLE_LABELS, type ConsoleId } from "@/lib/constants";
import { parseAssignedStationsFromTitle } from "@/lib/ownerStationAssignments";
import { getEndTime } from "@/lib/timeUtils";
import CafeSiteHeader from "@/components/CafeSiteHeader";
import { indianPhone, whatsappLink } from "@/lib/cafeWebsite";

type BookingRow = {
  id: string;
  cafe_id: string | null;
  user_id: string | null;
  booking_date: string | null;
  start_time: string | null;
  total_amount: number | null;
  status: string | null;
  created_at: string | null;
  duration?: number | null;
  source?: string | null;
  payment_mode?: string | null;
};

type BookingItemRow = {
  id?: string;
  booking_id: string;
  ticket_id: string;
  console: string | null;
  title: string | null;
  price: number | null;
  quantity: number | null;
  game_title?: string | null;
};

/**
 * "Racing Sim · RACING_SIM-01" rather than the stored title, which is an
 * encoding for the station sync ("60|racing_sim-01"), not something to show.
 */
function ticketLabel(item: BookingItemRow): string {
  const machine = item.console ? CONSOLE_LABELS[item.console as ConsoleId] || item.console : "Gaming session";
  const stations = parseAssignedStationsFromTitle(item.title).map((name) => name.toUpperCase());
  return [machine, item.game_title, stations.join(", ")].filter(Boolean).join(" · ");
}

type CafeRow = {
  id: string;
  name: string;
  slug?: string | null;
  cover_url?: string | null;
  phone?: string | null;
  google_maps_url?: string | null;
  instagram_url?: string | null;
  address?: string | null;
  upi_id?: string | null;
  upi_display_name?: string | null;
};

type BookingWithRelations = BookingRow & {
  items: BookingItemRow[];
  cafe: CafeRow | null;
};


export default function BookingDetailsPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = params?.bookingId;
  const router = useRouter();

  const [data, setData] = useState<BookingWithRelations | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [paymentReference, setPaymentReference] = useState("");
  // Where the customer's UPI payment stands, read from the server so a sent
  // payment is remembered across a refresh: "none", "claimed" (waiting for
  // the café), "verified" or "rejected". Null until known.
  const [claimStatus, setClaimStatus] = useState<string | null>(null);
  const [claimSaving, setClaimSaving] = useState(false);
  const [claimSent, setClaimSent] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  // Load booking data
  useEffect(() => {
    if (!bookingId) return;

    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setErrorMsg(null);

        // One request for the booking, its tickets and its café. It used to
        // be four reads straight from the phone to the database, one after
        // another. The login token is read from the device, no network.
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;

        if (!accessToken) {
          // Back here after logging in.
          try {
            sessionStorage.setItem("redirectAfterLogin", `/bookings/${bookingId}`);
          } catch {
            // Storage blocked: they land on the home page after login instead.
          }
          router.replace("/login");
          return;
        }

        const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        });

        if (res.status === 401) {
          try {
            sessionStorage.setItem("redirectAfterLogin", `/bookings/${bookingId}`);
          } catch {
            // As above.
          }
          router.replace("/login");
          return;
        }

        if (res.status === 404) {
          if (!cancelled) setErrorMsg("Booking not found.");
          return;
        }

        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.booking) throw new Error(body.error || "Could not load booking");

        const booking = body.booking as BookingRow;
        const items = (body.items ?? []) as BookingItemRow[];
        const cafe = (body.cafe ?? null) as CafeRow | null;

        if (!cancelled) {
          setData({
            ...booking,
            items,
            cafe,
          });
        }
      } catch (err) {
        console.error("Error loading booking:", err);
        if (!cancelled) {
          setErrorMsg("Could not load booking details.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [bookingId, router]);

  const totalTickets = useMemo(() => {
    if (!data) return 0;
    return data.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  }, [data]);

  const canCancel = useMemo(() => {
    if (!data) return false;
    const status = (data.status || "").toLowerCase();
    if (status === "cancelled") return false;
    if (!data.booking_date) return false;

    const todayStr = getIndiaDateString();
    return data.booking_date >= todayStr;
  }, [data]);

  const isUpcoming = useMemo(() => {
    if (!data?.booking_date) return false;
    const todayStr = getIndiaDateString();
    return data.booking_date >= todayStr;
  }, [data]);

  const bookingSource = useMemo(() => {
    if (!data?.source) return "Online";
    if (data.source === "walk_in" || data.source === "walk-in") return "Walk-in";
    if (data.source === "advance") return "Advance";
    return "Online";
  }, [data]);

  const isWalkIn = useMemo(() => {
    return data?.source === "walk_in" || data?.source === "walk-in";
  }, [data?.source]);

  const isPaymentPending = (data?.status || "").toLowerCase() === "pending";

  // Null when this café has not set its own UPI id. Everything below is hidden
  // in that case: there is no platform-wide fallback payee any more, because
  // one shared account meant every café's money landed in the same place.
  const payee = data?.cafe ? getCafePayee(data.cafe) : null;

  // Payment sent and the café has not answered yet.
  const waitingForCafe = isPaymentPending && (claimSent || claimStatus === "claimed");
  // The café checked and did not find the money; the booking was cancelled.
  const paymentRejected =
    (data?.status || "").toLowerCase() === "cancelled" && claimStatus === "rejected";
  const amountDue = Number(data?.total_amount || 0);
  const canPayOnline = Boolean(payee && bookingId && isPaymentPending && amountDue > 0);

  const paymentUrl = payee && bookingId
    ? buildUpiPaymentUrl(payee, amountDue, bookingId, data?.cafe?.name)
    : "";
  const upiAppOptions = payee && bookingId
    ? buildUpiAppOptions(payee, amountDue, bookingId, data?.cafe?.name)
    : [];
  const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);

  useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;
    let lastStatus: string | null = null;

    const check = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        if (!accessToken) return;

        const res = await fetch(`/api/bookings/${bookingId}/payment-claim`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) return;
        const body = await res.json();
        if (cancelled) return;

        const status = String(body.status || "none");
        // The café just answered: reload so the booking's own status and
        // amount panel change with it.
        if (lastStatus === "claimed" && (status === "verified" || status === "rejected")) {
          window.location.reload();
          return;
        }
        lastStatus = status;
        setClaimStatus(status);
      } catch {
        // Unknown is fine: the page falls back to offering the payment.
      }
    };

    void check();
    // While waiting on the café, look again now and then so the customer sees
    // "confirmed" or "rejected" without refreshing.
    const timer = setInterval(check, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [bookingId, claimSent]);

  // "I've paid" — records the customer's claim for the café to check.
  const submitPaymentClaim = async () => {
    if (!bookingId || paymentReference.trim().length < 6) {
      setClaimError("Enter the reference number shown in your payment app.");
      return;
    }

    setClaimSaving(true);
    setClaimError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setClaimError("Your session expired. Please sign in again.");
        return;
      }

      const res = await fetch(`/api/bookings/${bookingId}/payment-claim`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ reference: paymentReference.trim() }),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || "Could not record your payment");

      setClaimSent(true);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : "Could not record your payment");
    } finally {
      setClaimSaving(false);
    }
  };

  // Handle cancel booking
  const handleCancelBooking = async () => {
    if (!data || !bookingId || !canCancel) return;

    if (!window.confirm("Cancel this booking? This cannot be undone.")) return;

    try {
      setIsCancelling(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      const cancelResponse = await fetch(`/api/bookings/${bookingId}/cancel`, {
        method: "POST",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });

      if (!cancelResponse.ok) {
        const body = await cancelResponse.json().catch(() => ({}));
        throw new Error(body.error || "Failed to cancel booking");
      }

      setData(prev => prev ? { ...prev, status: "cancelled" } : prev);
    } catch (err) {
      console.error("Cancel error:", err);
      alert("Failed to cancel booking.");
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0b0b0c] font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
        LOADING…
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-[#0b0b0c] px-4 py-16 font-display text-[#f2f0ea] sm:px-8">
        <div className="mx-auto max-w-[560px]">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#ff5c2b]">BOOKING NOT FOUND</div>
          <p className="mt-3 text-[14px] sm:text-lg font-extrabold">
            {errorMsg || "This booking doesn't exist."} If you booked with another account, sign in with that one.
          </p>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="mt-6 bg-[#d8ff3c] px-4 sm:px-6 py-3 font-display text-[13px] font-black tracking-[0.12em] text-[#0b0b0c]"
          >
            MY BOOKINGS →
          </button>
        </div>
      </div>
    );
  }

  const status = (data.status || "confirmed").toLowerCase();
  const mode = (data.payment_mode || "").toLowerCase();
  const minutes = Number(data.duration) || 60;
  const endTime = data.start_time ? getEndTime(data.start_time, minutes).toUpperCase() : null;
  const lengthText =
    minutes % 60 === 0 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : minutes > 60 ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min` : `${minutes} min`;
  const shortDate = data.booking_date
    ? new Date(`${data.booking_date}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : "Date not set";
  const ref = data.id.slice(0, 8).toUpperCase();

  // One state, in words a customer can act on.
  const state = paymentRejected
    ? { label: "PAYMENT NOT FOUND", headline: "Payment not found", fg: "#ff5c2b", bg: "rgba(255,92,43,.12)" }
    : status === "cancelled"
      ? { label: "CANCELLED", headline: "Cancelled", fg: "#ff5c2b", bg: "rgba(255,92,43,.12)" }
      : isPaymentPending && waitingForCafe
        ? { label: "WAITING FOR CAFÉ", headline: "Payment sent", fg: "#facc15", bg: "rgba(250,204,21,.12)" }
        : isPaymentPending && canPayOnline
          ? { label: "PAYMENT DUE", headline: "Pay to confirm", fg: "#ff5c2b", bg: "rgba(255,92,43,.12)" }
          : isPaymentPending
            ? { label: "PAY AT CAFÉ", headline: "Seat held", fg: "#facc15", bg: "rgba(250,204,21,.12)" }
            : status === "completed"
              ? { label: "PLAYED", headline: "Thanks for playing", fg: "rgba(242,240,234,.55)", bg: "rgba(242,240,234,.06)" }
              : status === "in-progress"
                ? { label: "ON NOW", headline: "Game on", fg: "#0b0b0c", bg: "#d8ff3c" }
                : { label: "CONFIRMED", headline: "You're booked", fg: "#d8ff3c", bg: "rgba(216,255,60,.12)" };

  const amountLabel =
    status === "cancelled"
      ? "NOT CHARGED"
      : isPaymentPending
        ? waitingForCafe
          ? "PAYMENT SENT"
          : "TO PAY"
        : mode === "upi"
          ? "PAID BY UPI"
          : mode === "wallet"
            ? "PAID FROM WALLET"
            : mode === "cash" && isUpcoming
              ? "PAY AT CAFÉ"
              : "PAID";

  const cafeName = data.cafe?.name || "The café";
  const mapsUrl =
    data.cafe?.google_maps_url ||
    (data.cafe?.name
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([data.cafe.name, data.cafe.address].filter(Boolean).join(", "))}`
      : null);
  const instagramUrl =
    data.cafe?.instagram_url && /^https:\/\/(www\.)?instagram\.com\//i.test(data.cafe.instagram_url)
      ? data.cafe.instagram_url
      : null;

  const cafeHref = data.cafe ? `/cafes/${data.cafe.slug || data.cafe.id}` : "/";
  const phone = indianPhone(data.cafe?.phone ?? null);
  const whatsapp = data.cafe ? whatsappLink(phone, data.cafe.name) : null;
  const bookedAt = data.created_at
    ? new Date(data.created_at).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
      {data.cafe ? (
        <CafeSiteHeader
          name={data.cafe.name}
          coverUrl={data.cafe.cover_url}
          phone={phone}
          whatsapp={whatsapp}
          homeHref={cafeHref}
          action={{ href: "/dashboard", label: "MY BOOKINGS", tone: "outline" }}
        />
      ) : null}

      <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
        {/* Where the booking stands, in one big line. */}
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] sm:text-xs">
            <span
              className="px-2.5 py-[5px] text-[10.5px] font-semibold tracking-[0.14em]"
              style={{ background: state.bg, color: state.fg }}
            >
              {state.label}
            </span>
            {isWalkIn && (
              <span className="border border-[#f2f0ea]/15 px-2.5 py-[4px] text-[10.5px] tracking-[0.14em] text-[#f2f0ea]/55">
                {bookingSource.toUpperCase()}
              </span>
            )}
            <Link href="/dashboard" className="text-[#f2f0ea]/45 transition-colors hover:text-[#d8ff3c] sm:hidden">
              ← MY BOOKINGS
            </Link>
          </div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
            {state.headline}
          </h1>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* The ticket: the ref to show at the counter and the money. First
              on a phone, beside the details on a wide screen. */}
          <aside className="mt-6 sm:mt-8 flex flex-col gap-5 border border-[#f2f0ea]/[0.16] p-5 sm:p-6 lg:sticky lg:top-[170px] lg:col-start-2 lg:row-start-1 lg:mt-10 2xl:top-[186px]">
            <div>
              <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/55">BOOKING REF</div>
              <div className="mt-1 font-mono text-[19px] font-semibold leading-none tracking-[0.1em] text-[#d8ff3c] sm:text-[40px]">
                {ref}
              </div>
              {!isPaymentPending && status !== "cancelled" && isUpcoming && (
                <p className="mb-0 mt-3 text-[13px] leading-relaxed text-[#f2f0ea]/55">
                  Show this at the counter when you arrive - 5 minutes early is perfect.
                </p>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-[#f2f0ea]/10 pt-4">
              <span className="font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/55">{amountLabel}</span>
              <span className="text-[18px] sm:text-[40px] font-black leading-none tracking-[-0.03em]">
                ₹{Number(data.total_amount || 0).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href={data.cafe ? `${cafeHref}/book` : "/"}
                className="bg-[#d8ff3c] py-2.5 sm:py-4 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
              >
                BOOK AGAIN
              </Link>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.href);
                  setShareCopied(true);
                }}
                className="border-[1.5px] border-[#f2f0ea]/25 py-2.5 sm:py-4 font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
              >
                {shareCopied ? "COPIED" : "COPY LINK"}
              </button>
            </div>
            {canCancel && (
              <button
                type="button"
                onClick={handleCancelBooking}
                disabled={isCancelling}
                className="py-2 font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#ff5c2b]/80 transition-colors hover:text-[#ff5c2b] disabled:opacity-50"
              >
                {isCancelling ? "CANCELLING…" : "CANCEL BOOKING"}
              </button>
            )}
            {bookedAt && <p className="m-0 font-mono text-[10.5px] tracking-[0.06em] text-[#f2f0ea]/35">BOOKED {bookedAt.toUpperCase()}</p>}
          </aside>

          <div className="lg:col-start-1 lg:row-start-1">
            {/* Where the booking stands, and the one thing to do about it. */}
            {waitingForCafe && (
              <section className="mt-6 sm:mt-8 border border-[#facc15]/35 bg-[#facc15]/[0.07] p-3 sm:p-5 lg:mt-10">
                <p className="m-0 text-[16px] font-extrabold text-[#fde68a]">Waiting for the café to confirm your payment</p>
                <p className="mb-0 mt-1 text-[13.5px] leading-relaxed text-[#f2f0ea]/65">
                  {cafeName} checks its UPI account for ₹{amountDue} and confirms. This page changes to Confirmed by
                  itself - you don&apos;t need to do anything.
                </p>
                {/* For when the UPI app did not open, the payment failed, or the
                    customer is on a laptop with no UPI app. */}
                {canPayOnline && payee && bookingId && (
                  <div className="mt-4 space-y-3">
                    <a
                      href={
                        isAndroid
                          ? buildAndroidUpiChooserUrl(payee, amountDue, bookingId, data.cafe?.name)
                          : paymentUrl
                      }
                      className="block bg-[#d8ff3c] py-3.5 text-center font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c]"
                    >
                      HAVEN&apos;T PAID YET? OPEN UPI APP · ₹{amountDue}
                    </a>
                    <UpiManualPay payeeUpiId={payee.upiId} amount={amountDue} paymentUrl={paymentUrl} />
                  </div>
                )}
              </section>
            )}

            {paymentRejected && (
              <section className="mt-6 sm:mt-8 border border-[#ff5c2b]/40 bg-[#ff5c2b]/[0.08] p-3 sm:p-5 lg:mt-10">
                <p className="m-0 text-[16px] font-extrabold text-[#ff9b7a]">The café couldn&apos;t find your payment</p>
                <p className="mb-0 mt-1 text-[13.5px] leading-relaxed text-[#f2f0ea]/65">
                  So this booking was cancelled. If money left your account, contact {cafeName} with your UPI
                  transaction number and booking ref {ref}.
                </p>
              </section>
            )}

            {isPaymentPending && !canPayOnline && !waitingForCafe && (
              <section className="mt-6 sm:mt-8 border border-[#facc15]/35 bg-[#facc15]/[0.07] p-3 text-[14px] text-[#f2f0ea]/75 sm:p-5 lg:mt-10">
                Pay ₹{amountDue} at the counter when you arrive.
              </section>
            )}

            {/* The older flow: booked, not paid, nothing sent yet. */}
            {canPayOnline && payee && !waitingForCafe && claimStatus === "none" && (
              <Section number={0} title={`Pay ₹${amountDue} by UPI`}>
                <p className="m-0 text-[13.5px] text-[#f2f0ea]/55">
                  {cafeName} confirms your booking once the payment shows in their account.
                </p>
                <p className="mb-3 mt-4 font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">PAY WITH</p>
                <UpiAppGrid apps={upiAppOptions} isAndroid={isAndroid} />
                <div className="mt-3">
                  <UpiManualPay payeeUpiId={payee.upiId} amount={amountDue} paymentUrl={paymentUrl} />
                </div>

                {/* A UPI link never reports back, so the reference number is what
                    lets the café find the payment on their own statement. */}
                <div className="mt-5 border-t border-[#f2f0ea]/10 pt-5">
                  {claimSent ? (
                    <p className="m-0 text-[13.5px] text-[#d8ff3c]">
                      Thanks - {cafeName} will confirm your payment shortly. Your booking is held until they do.
                    </p>
                  ) : (
                    <>
                      <p className="m-0 font-mono text-[11px] tracking-[0.12em] sm:tracking-[0.16em] text-[#f2f0ea]/45">ALREADY PAID?</p>
                      <p className="mb-0 mt-1 text-[13.5px] text-[#f2f0ea]/60">
                        Enter the reference (UTR) number from your payment app.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="e.g. 412345678901"
                          maxLength={40}
                          className="min-w-0 flex-1 border border-[#f2f0ea]/[0.16] bg-transparent px-4 py-3.5 font-mono text-[14px] text-[#f2f0ea] outline-none placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c]"
                        />
                        <button
                          type="button"
                          onClick={submitPaymentClaim}
                          disabled={claimSaving}
                          className="bg-[#d8ff3c] px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] disabled:opacity-50"
                        >
                          {claimSaving ? "SENDING…" : "I'VE PAID"}
                        </button>
                      </div>
                      {claimError && <p className="mb-0 mt-2 text-[12px] text-[#ff5c2b]">{claimError}</p>}
                    </>
                  )}
                </div>
              </Section>
            )}

            {/* 1. When */}
            <Section number={1} title="When">
              <div className="grid grid-cols-3 border-l border-t border-[#f2f0ea]/10">
                <Fact label="DAY" value={shortDate} />
                <Fact label="TIME" value={data.start_time ? `${data.start_time}${endTime ? ` – ${endTime}` : ""}` : "At the counter"} />
                <Fact label="LENGTH" value={lengthText} />
              </div>
            </Section>

            {/* 2. What */}
            <Section number={2} title="What you're playing" hint={`${totalTickets} ${totalTickets === 1 ? "PLAYER" : "PLAYERS"}`}>
              {data.items.length === 0 ? (
                <p className="m-0 text-[13.5px] text-[#f2f0ea]/50">No details saved for this booking.</p>
              ) : (
                <div className="border-l border-t border-[#f2f0ea]/10">
                  {data.items.map((item) => (
                    <div
                      key={item.id || `${item.ticket_id}-${item.console}`}
                      className="flex items-center justify-between gap-3 border-b border-r border-[#f2f0ea]/10 px-4 py-4 sm:px-5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-black uppercase tracking-[-0.01em] sm:text-xl">{ticketLabel(item)}</div>
                        <div className="mt-1 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/45">
                          {/* price is the whole line, not one seat */}
                          {item.quantity ?? 1} {(item.quantity ?? 1) === 1 ? "PLAYER" : "PLAYERS"}
                        </div>
                      </div>
                      <span className="shrink-0 text-[15px] sm:text-xl font-black tracking-[-0.02em]">₹{item.price ?? 0}</span>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* 3. Getting there */}
            {(mapsUrl || instagramUrl || data.cafe?.address) && (
              <Section number={3} title="Getting there">
                {data.cafe?.address && (
                  <p className="mb-4 mt-0 text-[14px] sm:text-[15px] font-bold leading-relaxed text-[#f2f0ea]/80">
                    {cafeName}
                    <span className="block font-normal text-[#f2f0ea]/55">{data.cafe.address}</span>
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-[#d8ff3c] px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
                    >
                      DIRECTIONS ↗
                    </a>
                  )}
                  {phone && (
                    <a
                      href={`tel:${phone}`}
                      className="border-[1.5px] border-[#f2f0ea]/25 px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                    >
                      CALL
                    </a>
                  )}
                  {instagramUrl && (
                    <a
                      href={instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="border-[1.5px] border-[#f2f0ea]/25 px-4 sm:px-6 py-3.5 font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
                    >
                      INSTAGRAM ↗
                    </a>
                  )}
                </div>
              </Section>
            )}

            {status === "completed" && (
              <p className="mt-6 sm:mt-8 text-[14px] text-[#f2f0ea]/60">
                Thanks for playing. Enjoyed it?{" "}
                <Link href={`${cafeHref}#reviews`} className="text-[#d8ff3c] underline underline-offset-4">
                  Leave {cafeName} a review
                </Link>
                .
              </p>
            )}
          </div>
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
  /** 0 for a section that is not one of the numbered steps. */
  number: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8">
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {number > 0 && (
          <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
        )}
        <h2 className="m-0 text-[14px] sm:text-[clamp(19px,3vw,34px)] font-black uppercase leading-none tracking-[-0.02em]">{title}</h2>
        {hint && <span className="ml-auto font-mono text-[10.5px] tracking-[0.12em] text-[#f2f0ea]/40">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-b border-r border-[#f2f0ea]/10 px-3 py-4 sm:px-5">
      <div className="font-mono text-[10px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/40">{label}</div>
      <div className="mt-1.5 text-[14px] font-black leading-snug sm:text-xl">{value}</div>
    </div>
  );
}
