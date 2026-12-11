// src/app/checkout/page.tsx
"use client";

import { errorMessage } from "@/lib/sanitize";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import useUser from "@/hooks/useUser";
import { ConsoleId, CONSOLE_LABELS } from "@/lib/constants";
import { getEndTime } from "@/lib/timeUtils";
import { QRCodeSVG } from "qrcode.react";
import { buildUpiAppOptions, buildUpiPaymentUrl, type UpiPayee } from "@/lib/upi";
import { UpiAppGrid } from "@/components/UpiPayPanel";
import CafeSiteHeader from "@/components/CafeSiteHeader";
import { indianPhone, whatsappLink } from "@/lib/cafeWebsite";

type CheckoutTicket = {
  ticketId: string;
  console: ConsoleId;
  title: string;
  /** What the whole line costs - all the seats together, not one. */
  price: number;
  quantity: number;
  /** A game priced above its console, e.g. "GTA 6". Re-priced by the server. */
  game?: string | null;
};

type CheckoutDraft = {
  cafeId: string;
  cafeName: string;
  /** For the café's own header; missing on a booking started before they were saved. */
  cafeSlug?: string | null;
  cafeLogo?: string | null;
  cafePhone?: string | null;
  cafeOffer?: string | null;
  bookingDate: string;
  timeSlot: string;
  tickets: CheckoutTicket[];
  totalAmount: number;
  durationMinutes: 30 | 60 | 90;
  source: "online";
};

export default function CheckoutPage() {
  const router = useRouter();
  const { user } = useUser();

  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [successBookingId, setSuccessBookingId] = useState<string | null>(null);
  /** What the server actually settled, so the confirmation can say so. */
  const [settled, setSettled] = useState<{ walletUsed: number; payableAtVenue: number }>({
    walletUsed: 0,
    payableAtVenue: 0,
  });

  const removeTicket = (ticketId: string) => {
    if (!draft) return;

    const updatedTickets = draft.tickets.filter((t) => t.ticketId !== ticketId);
    const newTotal = updatedTickets.reduce((sum, t) => sum + t.price, 0);

    const updatedDraft = {
      ...draft,
      tickets: updatedTickets,
      totalAmount: newTotal,
    };

    setDraft(updatedDraft);

    if (typeof window !== "undefined") {
      if (updatedTickets.length === 0) {
        window.sessionStorage.removeItem("checkoutDraft");
        router.back();
      } else {
        window.sessionStorage.setItem("checkoutDraft", JSON.stringify(updatedDraft));
      }
    }
  };

  const editBooking = () => {
    router.back();
  };

  useEffect(() => {
    async function checkUserRole() {
      if (!user) return;

      try {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        const role = profile?.role?.toLowerCase();
        setIsOwner(role === "owner" || role === "admin" || role === "super_admin");
      } catch (err) {
        console.error("Error checking user role:", err);
      }
    }

    checkUserRole();
  }, [user]);

  useEffect(() => {
    try {
      const raw =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem("checkoutDraft")
          : null;
      if (!raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage, which only exists after hydration; reading it during render would mismatch the server HTML
        setError("No booking in progress.");
        setLoading(false);
        return;
      }
      const parsed = JSON.parse(raw) as CheckoutDraft;
      setDraft(parsed);
      setLoading(false);
    } catch (err) {
      console.error("Failed to read checkoutDraft", err);
      setError("Could not load booking details.");
      setLoading(false);
    }
  }, []);



  /**
   * Money the customer has already paid this café.
   *
   * Paying from it needs nobody to confirm anything — the café was paid when
   * the wallet was topped up — so a booking covered by the wallet is live the
   * moment it is made.
   */
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(true);

  // How the customer pays. Online by UPI, straight to the café's own UPI id -
  // no gateway - with the booking waiting for the owner to confirm the money
  // arrived. That is the only option offered. "venue" remains only for a café
  // that has not saved a UPI id yet, which otherwise could take no bookings.
  // Set once a UPI booking exists: the "Pay with" panel is open for it.
  const [payNow, setPayNow] = useState<{
    bookingId: string;
    amount: number;
    payee: UpiPayee;
    cafeName: string | null;
    androidChooser: string | null;
  } | null>(null);
  const [payMethod, setPayMethod] = useState<"upi" | "venue">("venue");

  useEffect(() => {
    if (!draft?.cafeId) return;
    let cancelled = false;

    fetch(`/api/cafes/${encodeURIComponent(draft.cafeId)}/payment-options`)
      .then((res) => (res.ok ? res.json() : { upi: false }))
      .then((data) => {
        if (cancelled) return;
        const offered = Boolean(data.upi);
        setPayMethod(offered ? "upi" : "venue");
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [draft?.cafeId]);


  useEffect(() => {
    if (!draft?.cafeId || !user) return;

    let cancelled = false;

    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        if (!accessToken) return;

        const res = await fetch("/api/wallet/mine", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) return;

        const data = await res.json();
        // Wallets are per café, so only this café's balance can pay for this
        // booking.
        const here = (data.cafes || []).find(
          (entry: { cafeId: string }) => entry.cafeId === draft.cafeId
        );

        if (!cancelled) setWalletBalance(Number(here?.balance) || 0);
      } catch {
        // No wallet shown is the right outcome; the booking still works.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [draft?.cafeId, user]);

  // Coupon state
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    id: string;
    code: string;
    discountType: 'percentage' | 'flat';
    discountValue: number;
    maxDiscountAmount: number | null;
    bonusMinutes: number;
    discountAmount: number;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  // What is owed after any coupon.
  const dueAfterCoupon = draft
    ? Math.max(0, draft.totalAmount - (appliedCoupon?.discountAmount || 0))
    : 0;
  // Money already paid to this café. Where the café takes UPI, the wallet is
  // offered only when it covers the whole amount: UPI and wallet are not
  // mixed, so the owner checks one payment against one booking total. The
  // server applies the same rule whatever this page sends.
  const walletCoversAll = dueAfterCoupon > 0 && walletBalance >= dueAfterCoupon;
  const walletOffered = walletBalance > 0 && (payMethod === "venue" || walletCoversAll);
  const walletApplies = walletOffered && useWallet;

  async function handleApplyCoupon() {
    if (!couponCode.trim() || !draft || !user) return;
    setApplyingCoupon(true);
    setCouponError(null);

    try {
      // Checked on our server, not straight against the database: the
      // database function is no longer open to the browser.
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) throw new Error("Please sign in again to use a coupon.");

      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          code: couponCode.trim(),
          cafeId: draft.cafeId,
          orderAmount: draft.totalAmount,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.result) {
        throw new Error(payload?.error || "Failed to apply coupon");
      }

      if (!payload.result.is_valid) {
        setCouponError(payload.result.error_message);
        setApplyingCoupon(false);
        return;
      }

      const couponData = payload.result;
      let discountAmount = 0;

      if (couponData.discount_type === 'percentage') {
        discountAmount = (draft.totalAmount * couponData.discount_value) / 100;
        if (couponData.max_discount_amount) {
          discountAmount = Math.min(discountAmount, couponData.max_discount_amount);
        }
      } else {
        discountAmount = couponData.discount_value;
      }

      // Ensure discount doesn't exceed total
      discountAmount = Math.min(discountAmount, draft.totalAmount);

      setAppliedCoupon({
        id: couponData.coupon_id,
        code: couponCode.toUpperCase(),
        discountType: couponData.discount_type,
        discountValue: couponData.discount_value,
        maxDiscountAmount: couponData.max_discount_amount,
        bonusMinutes: couponData.bonus_minutes,
        discountAmount: discountAmount
      });
      setCouponCode(""); // Clear input on success
    } catch (err) {
      console.error('Coupon error:', err);
      setCouponError(errorMessage(err, "Failed to apply coupon"));
    } finally {
      setApplyingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponError(null);
  }

  async function handlePlaceOrder() {
    if (!draft) return;
    if (!user) {
      // Back to this checkout after signing in - the booking is still in
      // sessionStorage - rather than dropped on the home page.
      window.sessionStorage.setItem("redirectAfterLogin", "/checkout");
      router.push("/login");
      return;
    }

    setPlacing(true);
    setError(null);

    try {
      const { cafeId, bookingDate, timeSlot, tickets } = draft;

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setError("Your session expired. Please sign in again.");
        setPlacing(false);
        return;
      }

      // The server places the booking. It recalculates the price from the
      // café's own pricing, reserves the actual machines, and re-checks the
      // coupon — none of which can be trusted from this page. It also has to
      // be a same-origin request, because the cafés' ISP blocks Supabase.
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          cafeId,
          bookingDate,
          startTime: timeSlot,
          durationMinutes: draft.durationMinutes,
          items: tickets.map((t) => ({ console: t.console, quantity: t.quantity, game: t.game ?? null })),
          couponCode: appliedCoupon?.code || undefined,
          // The server decides how much the wallet actually covers; this only
          // says whether to try.
          useWallet: walletApplies,
          paymentChoice: walletApplies && payMethod === "upi" ? "wallet" : payMethod,
        }),
      });

      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(result.error || "Could not place booking. Please try again.");
        setPlacing(false);
        return;
      }

      const bookingId = result.bookingId as string;
      setSettled({
        walletUsed: Number(result.walletUsed) || 0,
        payableAtVenue: Number(result.payableAtVenue) || 0,
      });

      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("checkoutDraft");
      }

      // A UPI booking goes straight to its own page, which shows the UPI
      // apps, the QR and the box for the transaction number. The booking is
      // only held for a short while unpaid, so there is no stop in between.
      if (result.paymentPending) {
        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem("checkoutDraft");
        }

        // The booking exists and is waiting for the café. Now the customer
        // picks how to pay: the "Pay with" panel lists the UPI apps by name,
        // each opening with the amount and the café filled in, and a QR for a
        // laptop. Without a payee (should not happen) it goes straight to the
        // booking page, which explains what to do.
        if (result.upiPayee) {
          setPayNow({
            bookingId,
            amount: Number(result.totalAmount) || payableNow,
            payee: result.upiPayee as UpiPayee,
            cafeName: (result.cafeName as string) || null,
            androidChooser: result.upiLinks?.android ?? null,
          });
          setPlacing(false);
        } else {
          router.push(`/bookings/${bookingId}`);
        }
        return;
      }

      setSuccessBookingId(bookingId);
      setBookingSuccess(true);
      setPlacing(false);
      // The draft stays in memory (it is gone from storage) so the
      // confirmation keeps the café's own header.

    } catch (err) {
      console.error("Place order error", err);
      setError("Something went wrong. Please try again.");
      setPlacing(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0b0b0c] font-mono text-xs tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/40">
        LOADING…
      </div>
    );
  }

  // What is left after the wallet, so the bottom bar and the button agree
  // with the breakdown above them.
  const payableNow = walletApplies
    ? Math.max(0, dueAfterCoupon - Math.min(walletBalance, dueAfterCoupon))
    : dueAfterCoupon;

  if (bookingSuccess) {
    const doneCafeHref = draft ? `/cafes/${draft.cafeSlug || draft.cafeId}` : "/";
    const donePhone = indianPhone(draft?.cafePhone ?? null);
    return (
      <div className="min-h-screen bg-[#0b0b0c] pb-16 font-display text-[#f2f0ea]">
        {draft && (
          <CafeSiteHeader
            name={draft.cafeName}
            coverUrl={draft.cafeLogo}
            phone={donePhone}
            whatsapp={whatsappLink(donePhone, draft.cafeName)}
            homeHref={doneCafeHref}
            action={{ href: doneCafeHref, label: "← CAFÉ PAGE", tone: "outline" }}
          />
        )}
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
          <div className="flex flex-col gap-3 pt-4 sm:pt-12">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c] sm:text-xs">BOOKING CONFIRMED</div>
            <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">
              You&apos;re booked
            </h1>
          </div>

          <div className="mt-6 max-w-[560px] border border-[#f2f0ea]/[0.16] p-5 sm:mt-10 sm:p-6">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/55">BOOKING REF</div>
            <div className="mt-1 font-mono text-[19px] font-semibold leading-none tracking-[0.1em] text-[#d8ff3c] sm:text-[40px]">
              {successBookingId?.slice(0, 8).toUpperCase()}
            </div>

            <p className="mb-0 mt-5 border-t border-[#f2f0ea]/10 pt-4 text-[14px] leading-relaxed text-[#f2f0ea]/65">
              {/* This used to claim the payment had been received on every
                  booking, including pay-at-venue ones where nothing had been
                  taken. It now says what actually happened. */}
              {settled.walletUsed > 0 && settled.payableAtVenue === 0
                ? `Paid in full from your wallet — ₹${settled.walletUsed}. Nothing to pay at the café.`
                : settled.walletUsed > 0
                  ? `₹${settled.walletUsed} came out of your wallet. Pay the remaining ₹${settled.payableAtVenue} at the café.`
                  : `Your seat is reserved. Pay ₹${settled.payableAtVenue} at the café.`}{" "}
              Show the ref at the counter. A confirmation email is on its way.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => router.push(`/bookings/${successBookingId}`)}
                className="bg-[#d8ff3c] py-2.5 sm:py-4 font-display text-[13px] font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
              >
                VIEW MY BOOKING →
              </button>
              <button
                type="button"
                onClick={() => router.push(isOwner ? "/" : doneCafeHref)}
                className="border-[1.5px] border-[#f2f0ea]/25 py-2.5 sm:py-4 font-display text-[13px] font-black tracking-[0.1em] text-[#f2f0ea] transition-colors hover:border-[#f2f0ea]"
              >
                {isOwner ? "CREATE NEW BOOKING" : "BACK TO CAFÉ"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="min-h-screen bg-[#0b0b0c] px-4 py-16 font-display text-[#f2f0ea] sm:px-8">
        <div className="mx-auto max-w-[560px]">
          <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#ff5c2b]">NOTHING TO CHECK OUT</div>
          <p className="mt-3 text-[14px] sm:text-lg font-extrabold">
            {error || "No booking found. Go back and start a new booking."}
          </p>
          <button
            type="button"
            onClick={() => router.back()}
            className="mt-6 bg-[#d8ff3c] px-4 sm:px-6 py-3 font-display text-[13px] font-black tracking-[0.12em] text-[#0b0b0c]"
          >
            ← GO BACK
          </button>
        </div>
      </div>
    );
  }

  const dateLabel = new Date(`${draft.bookingDate}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const durationMinutes = draft.durationMinutes || 60;
  // "3:00 pm" beside a start of "2:00 PM": shown the same way.
  const endTime = getEndTime(draft.timeSlot, durationMinutes).toUpperCase();

  const durationText =
    durationMinutes === 30 ? "30 min" :
      durationMinutes === 60 ? "1 hour" :
        durationMinutes === 90 ? "1.5 hours" : `${durationMinutes} min`;

  const fromWallet = walletApplies ? Math.min(walletBalance, dueAfterCoupon) : 0;

  // The café's own header, as on its page and its booking page. A booking
  // started before these fields were saved has only the id and name.
  const cafeHref = `/cafes/${draft.cafeSlug || draft.cafeId}`;
  const phone = indianPhone(draft.cafePhone ?? null);
  const whatsapp = whatsappLink(phone, draft.cafeName);

  const payLabel =
    payableNow === 0 ? "Nothing to pay" : payMethod === "upi" ? "To pay by UPI" : "To pay at the café";

  const placeButton = (extra: string) => (
    <button
      type="button"
      disabled={placing}
      onClick={handlePlaceOrder}
      className={`whitespace-nowrap bg-[#d8ff3c] font-display font-black tracking-[0.1em] text-[#0b0b0c] transition-[filter] enabled:hover:brightness-110 disabled:cursor-wait disabled:opacity-60 ${extra}`}
    >
      {!user
        ? "LOG IN TO BOOK →"
        : placing
          ? "PLACING…"
          : payableNow === 0
            ? "CONFIRM BOOKING →"
            : payMethod === "upi"
              ? `BOOK & PAY ₹${payableNow.toLocaleString("en-IN")} →`
              : "BOOK NOW →"}
    </button>
  );

  // How paying works, in one place.
  const payNote =
    payMethod === "upi" && payableNow > 0
      ? "Tap Book & pay, then choose your UPI app (GPay, PhonePe, Paytm…). Your booking shows Waiting for café until they see the payment, then it turns Confirmed."
      : payableNow > 0
        ? "Your seat is held now. Pay at the café when you arrive."
        : "Your seat is booked as soon as you confirm.";

  const billRows = (
    <>
      <Row label="Subtotal" value={`₹${draft.totalAmount.toLocaleString("en-IN")}`} />
      {appliedCoupon && (
        <Row label={`Coupon ${appliedCoupon.code}`} value={`−₹${appliedCoupon.discountAmount}`} accent />
      )}
      {fromWallet > 0 && <Row label="From wallet" value={`−₹${fromWallet}`} accent />}
    </>
  );

  return (
    <div className="min-h-screen bg-[#0b0b0c] pb-[150px] font-display text-[#f2f0ea] lg:pb-16">
      <CafeSiteHeader
        name={draft.cafeName}
        coverUrl={draft.cafeLogo}
        phone={phone}
        whatsapp={whatsapp}
        homeHref={cafeHref}
        action={{ href: cafeHref, label: "← CAFÉ PAGE", tone: "outline" }}
      />

      {draft.cafeOffer && (
        <div className="bg-[#ff5c2b] text-[#0b0b0c]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3.5 px-4 py-3 text-[14px] font-bold leading-snug sm:px-8 sm:text-[15px]">
            <span className="border-[1.5px] border-[#0b0b0c] px-2 py-0.5 font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em]">OFFER</span>
            <span>{draft.cafeOffer}</span>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
        <div className="flex flex-col gap-3 pb-2 pt-4 sm:pt-12">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] sm:text-xs">
            <span className="text-[#d8ff3c]">STEP 2 OF 2 · CHECK AND PAY</span>
            <button type="button" onClick={editBooking} className="text-[#f2f0ea]/45 transition-colors hover:text-[#d8ff3c]">
              ← CHANGE BOOKING
            </button>
          </div>
          <h1 className="m-0 text-[22px] sm:text-[clamp(30px,6vw,80px)] font-black uppercase leading-[0.9] tracking-[-0.045em]">Check &amp; pay</h1>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-12 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            {/* 1. When */}
            <Section number={1} title="When">
              <div className="grid grid-cols-3 border-l border-t border-[#f2f0ea]/10">
                <Fact label="DAY" value={dateLabel} />
                <Fact label="TIME" value={`${draft.timeSlot} – ${endTime}`} />
                <Fact label="LENGTH" value={durationText} />
              </div>
            </Section>

            {/* 2. What */}
            <Section number={2} title="What you're playing">
              <div className="border-l border-t border-[#f2f0ea]/10">
                {draft.tickets.map((t) => {
                  // The booking screen prices the line as a whole (two PS5s can
                  // cost less than twice one), so it is not multiplied again.
                  const lineTotal = t.price;
                  return (
                    <div
                      key={t.ticketId}
                      className="flex items-center justify-between gap-3 border-b border-r border-[#f2f0ea]/10 px-4 py-4 sm:px-5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-black uppercase tracking-[-0.01em] sm:text-xl">
                          {CONSOLE_LABELS[t.console] || t.console}
                          {t.game ? <span className="text-[#ff5c2b]"> · {t.game}</span> : null}
                        </div>
                        <div className="mt-1 font-mono text-[11px] tracking-[0.1em] text-[#f2f0ea]/45">
                          {t.quantity} {t.quantity === 1 ? "PLAYER" : "PLAYERS"}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[15px] sm:text-xl font-black tracking-[-0.02em]">₹{lineTotal.toLocaleString("en-IN")}</span>
                        <button
                          type="button"
                          onClick={() => removeTicket(t.ticketId)}
                          className="h-11 w-11 border border-[#f2f0ea]/15 font-mono text-sm text-[#f2f0ea]/40 transition-colors hover:border-[#ff5c2b] hover:text-[#ff5c2b]"
                          aria-label={`Remove ${CONSOLE_LABELS[t.console] || t.console}`}
                          title="Remove"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>

            {/* 3. Money off */}
            <Section number={3} title="Save money" hint="OPTIONAL">
              {!appliedCoupon ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Coupon code"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="min-w-0 flex-1 border bg-transparent px-4 py-3.5 font-mono text-[14px] tracking-[0.06em] text-[#f2f0ea] outline-none placeholder:text-[#f2f0ea]/30 focus:border-[#d8ff3c]"
                    style={{ borderColor: couponError ? "#ff5c2b" : "rgba(242,240,234,.16)" }}
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={applyingCoupon || !couponCode}
                    className="border-[1.5px] border-[#f2f0ea]/25 px-5 font-display text-[13px] font-black tracking-[0.12em] text-[#f2f0ea] transition-colors enabled:hover:border-[#d8ff3c] enabled:hover:text-[#d8ff3c] disabled:opacity-40"
                  >
                    {applyingCoupon ? "…" : "APPLY"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.06] px-4 py-3.5">
                  <div>
                    <div className="font-mono text-[12px] font-semibold tracking-[0.1em] text-[#d8ff3c]">
                      {appliedCoupon.code} APPLIED
                    </div>
                    <div className="mt-0.5 text-[13px] text-[#f2f0ea]/60">
                      You save ₹{appliedCoupon.discountAmount}
                      {appliedCoupon.bonusMinutes > 0 && ` + ${appliedCoupon.bonusMinutes} min free`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="px-2 py-2 font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/45 hover:text-[#ff5c2b]"
                  >
                    REMOVE
                  </button>
                </div>
              )}
              {couponError && <p className="mt-2 font-mono text-[11px] text-[#ff5c2b]">{couponError}</p>}

              {/* Money already paid to this café. Offered by default, because a
                  balance sitting unused is the customer paying twice. */}
              {walletOffered && (
                <label className="mt-3 flex cursor-pointer items-center gap-3 border border-[#f2f0ea]/[0.16] px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                    className="h-5 w-5 accent-[#d8ff3c]"
                  />
                  <span className="flex-1">
                    <span className="block text-[14px] sm:text-[15px] font-extrabold">
                      {walletCoversAll ? "Pay from my wallet" : "Use my wallet"}
                    </span>
                    <span className="block font-mono text-[11px] text-[#f2f0ea]/45">
                      ₹{walletBalance.toLocaleString("en-IN")} at {draft.cafeName}
                      {walletCoversAll ? " · booked instantly, no UPI needed" : ""}
                    </span>
                  </span>
                </label>
              )}
            </Section>

            {/* 4. The bill, on a phone. On a wide screen it sits in the card beside. */}
            <Section number={4} title="Your bill" className="lg:hidden">
              <div className="border border-[#f2f0ea]/[0.16] px-4 py-3.5 text-sm">
                {billRows}
                <div className="mt-2.5 flex items-baseline justify-between border-t border-[#f2f0ea]/10 pt-3">
                  <span className="font-extrabold">{payLabel}</span>
                  <span className="text-[16px] sm:text-[26px] font-black tracking-[-0.02em]">₹{payableNow.toLocaleString("en-IN")}</span>
                </div>
              </div>
              <p className="mt-4 text-[13px] leading-relaxed text-[#f2f0ea]/55">{payNote}</p>
            </Section>

            {error && (
              <div className="mt-6 border border-[#ff5c2b]/40 bg-[#ff5c2b]/10 px-4 py-3 text-[13px] text-[#ffb59c] lg:hidden">
                {error}
              </div>
            )}
          </div>

          {/* On a wide screen the bill and the button stay beside the details. */}
          <aside className="sticky top-[170px] mt-7 sm:mt-10 hidden flex-col gap-5 border border-[#f2f0ea]/[0.16] p-3 sm:p-6 lg:flex 2xl:top-[186px]">
            <div className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#f2f0ea]/55">YOUR BILL</div>
            <div className="text-sm">{billRows}</div>
            <div className="flex items-baseline justify-between gap-3 border-t border-[#f2f0ea]/10 pt-4">
              <span className="font-mono text-[11px] uppercase tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/55">{payLabel}</span>
              <span className="text-[18px] sm:text-[40px] font-black tracking-[-0.03em]">₹{payableNow.toLocaleString("en-IN")}</span>
            </div>
            {placeButton("w-full py-3 sm:py-5 text-[14px] sm:text-[15px]")}
            {error && (
              <div className="border border-[#ff5c2b]/40 bg-[#ff5c2b]/10 px-4 py-3 text-[13px] text-[#ffb59c]">{error}</div>
            )}
            <p className="m-0 text-[13px] leading-relaxed text-[#f2f0ea]/50">{payNote}</p>
          </aside>
        </div>
      </div>

      {/* "Pay with": opens after Book & pay. The booking already exists and
          is waiting for the café, so closing this only moves on to it. */}
      {payNow && (() => {
        const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
        const isAndroid = /android/i.test(ua);
        const isPhone = isAndroid || /iphone|ipad|ipod/i.test(ua);
        const apps = buildUpiAppOptions(payNow.payee, payNow.amount, payNow.bookingId, payNow.cafeName);
        const anyAppUrl = buildUpiPaymentUrl(payNow.payee, payNow.amount, payNow.bookingId, payNow.cafeName);
        const goToBooking = () => router.push(`/bookings/${payNow.bookingId}`);

        return (
          <div
            role="dialog"
            aria-label="Pay with UPI"
            className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 sm:items-center"
          >
            <div className="w-full max-w-[460px] border border-[#f2f0ea]/[0.14] bg-[#111113] p-3 sm:p-5 pb-[max(20px,env(safe-area-inset-bottom))] font-display text-[#f2f0ea]">
              <p className="font-mono text-[11px] tracking-[0.14em] sm:tracking-[0.2em] text-[#d8ff3c]">BOOKING PLACED</p>
              <p className="mt-2 text-[16px] sm:text-[28px] font-black leading-none tracking-[-0.03em]">
                Pay ₹{payNow.amount.toLocaleString("en-IN")}
              </p>
              <p className="mt-2 text-[13px] text-[#f2f0ea]/55">
                to {payNow.payee.displayName}. Your booking waits for the café to confirm the payment.
              </p>

              {isPhone ? (
                <>
                  <p className="mb-3 mt-5 font-mono text-[11px] tracking-[0.13em] sm:tracking-[0.18em] text-[#f2f0ea]/45">PAY WITH</p>
                  <UpiAppGrid apps={apps} isAndroid={isAndroid} />
                  <a
                    href={isAndroid && payNow.androidChooser ? payNow.androidChooser : anyAppUrl}
                    className="mt-2 block border border-[#f2f0ea]/15 py-3 text-center font-mono text-[11px] tracking-[0.14em] text-[#f2f0ea]/70"
                  >
                    OTHER UPI APP
                  </a>
                </>
              ) : (
                <div className="mt-5 flex flex-col items-center">
                  <p className="mb-3 text-sm font-extrabold">Scan with any UPI app on your phone</p>
                  <div className="bg-white p-3">
                    <QRCodeSVG value={anyAppUrl} size={190} level="M" includeMargin />
                  </div>
                  <p className="mt-3 font-mono text-[11px] text-[#f2f0ea]/45">
                    UPI ID: <span className="text-[#f2f0ea]/80">{payNow.payee.upiId}</span>
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={goToBooking}
                className="mt-5 w-full bg-[#d8ff3c] py-3.5 font-display text-[13px] font-black tracking-[0.12em] text-[#0b0b0c] transition-[filter] hover:brightness-110"
              >
                I&apos;VE PAID · SHOW MY BOOKING
              </button>
              <button
                type="button"
                onClick={goToBooking}
                className="mt-2 w-full py-2 font-mono text-[11px] tracking-[0.12em] text-[#f2f0ea]/40 hover:text-[#f2f0ea]/70"
              >
                Pay later from the booking page
              </button>
            </div>
          </div>
        );
      })()}

      {/* On a phone: the amount and the one button, always in view. */}
      <div className="fixed bottom-0 left-0 right-0 z-[100] border-t border-[#f2f0ea]/[0.12] bg-[#0b0b0c]/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-[14px] sm:px-8 lg:hidden">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate font-mono text-[11px] tracking-[0.06em] text-[#f2f0ea]/55">
              {/* What they actually hand over, not the sticker price — the
                  wallet has already covered the rest. */}
              {payableNow > 0 ? (payMethod === "upi" ? "PAY NOW BY UPI" : "PAY AT THE CAFÉ") : "TOTAL"}
            </div>
            <div className="text-[14px] sm:text-[22px] font-black leading-tight tracking-[-0.02em]">
              ₹{payableNow.toLocaleString("en-IN")}
            </div>
          </div>
          {placeButton("shrink-0 px-5 py-4 text-[13px] sm:px-8")}
        </div>
      </div>
    </div>
  );
}

function Section({
  number,
  title,
  hint,
  className = "",
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`mt-5 border-t border-[#f2f0ea]/10 pt-4 sm:mt-12 sm:pt-8 ${className}`}>
      <div className="mb-3 sm:mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-sm font-semibold text-[#d8ff3c]">{String(number).padStart(2, "0")}</span>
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

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between py-1" style={{ color: accent ? "#d8ff3c" : "rgba(242,240,234,.65)" }}>
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}
