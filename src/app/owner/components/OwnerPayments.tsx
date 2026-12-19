"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  Download,
  Landmark,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ownerApi } from "../ownerApi";
import "./payments.css";
const money = (n: number) => "₹" + n.toLocaleString("en-IN");

type Claim = {
  id: string;
  bookingId: string;
  shortId: string;
  amount: number;
  expectedAmount: number;
  amountMatches: boolean;
  reference: string | null;
  status: string;
  createdAt: string;
  customerName: string | null;
  customerPhone: string | null;
  bookingDate: string | null;
  startTime: string | null;
};

interface OwnerPaymentsProps {
  cafeId?: string;
  upiId?: string | null;
  upiDisplayName?: string | null;
  cafeName?: string;
}

const UPI_PATTERN = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z][a-zA-Z0-9.\-_]{1,64}$/;

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * Where the café's money goes, and the queue of payments waiting to be checked.
 *
 * Nothing here can see the café's bank account, so nothing here decides that a
 * payment arrived. The customer's claim and its reference number are put in
 * front of the owner; confirming is a human action, and it is what releases the
 * booking and unlocks the machine.
 */
export function OwnerPayments(props: OwnerPaymentsProps) {
  return props.cafeId ? (
    <PaymentDesk key={props.cafeId} {...props} />
  ) : (
    <p>Select a café to view payments.</p>
  );
}
function PaymentDesk({
  cafeId,
  upiId,
  upiDisplayName,
  cafeName,
}: OwnerPaymentsProps) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [review, setReview] = useState<Claim | null>(null);
  const [editing, setEditing] = useState(false);
  const [destination, setDestination] = useState({
    id: upiId || "",
    name: upiDisplayName || "",
  });
  const [revision, refresh] = useState(0);
  const [decision, setDecision] = useState<"verify" | "reject" | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actioningId, setActioningId] = useState<string | null>(null);

  const [upi, setUpi] = useState(upiId || "");
  const [payeeName, setPayeeName] = useState(upiDisplayName || "");
  const [savingUpi, setSavingUpi] = useState(false);
  const [filter, setFilter] = useState("waiting");

  // Refill the form when the saved values change (after a save, or a café
  // switch). Done while rendering, React's "adjust state when a prop
  // changes" pattern, so the old values are never drawn first.
  const [savedSource, setSavedSource] = useState({ upiId, upiDisplayName });
  if (
    savedSource.upiId !== upiId ||
    savedSource.upiDisplayName !== upiDisplayName
  ) {
    setSavedSource({ upiId, upiDisplayName });
    setDestination({ id: upiId || "", name: upiDisplayName || "" });
    setUpi(upiId || "");
    setPayeeName(upiDisplayName || "");
  }

  const load = useCallback(async () => {
    if (!cafeId) return;

    setLoading(true);
    try {
      const res = await fetch(
        `/api/owner/payments?cafeId=${encodeURIComponent(cafeId)}`,
        {
          credentials: "include",
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load payments");

      setClaims(Array.isArray(data.claims) ? data.claims : []);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not load payments",
      );
    } finally {
      setLoading(false);
    }
  }, [cafeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    load();
  }, [load]);

  const saveUpi = async () => {
    if (!cafeId) return;

    const trimmed = upi.trim();
    if (trimmed && !UPI_PATTERN.test(trimmed)) {
      setError(
        "That does not look like a UPI id. It should look like name@bank.",
      );
      return;
    }

    setSavingUpi(true);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/cafes", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cafeId,
          updates: {
            upi_id: trimmed || null,
            upi_display_name: payeeName.trim() || null,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save");

      setDestination({ id: trimmed, name: payeeName.trim() });
      setEditing(false);
      setNotice(
        trimmed
          ? "Saved. Customers can now pay this café online."
          : "Saved. Online payment is off — customers will be told to pay at the counter.",
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSavingUpi(false);
    }
  };

  const act = async (claimId: string, action: "verify" | "reject") => {
    if (!cafeId) return;

    setActioningId(claimId);
    setNotice(null);
    try {
      await ownerApi("/api/owner/payments", {
        method: "PUT",
        body: { cafeId, claimId, action },
        fallbackMessage: "Could not save",
      });
      setReview(null);
      setClaims((prev) =>
        prev.map((c) =>
          c.id === claimId
            ? { ...c, status: action === "verify" ? "verified" : "rejected" }
            : c,
        ),
      );
      refresh((n) => n + 1);
      setNotice(
        action === "verify" ? "Payment confirmed." : "Marked as not received.",
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setActioningId(null);
    }
  };

  const waiting = claims.filter((claim) => claim.status === "claimed");

  const verified = claims.filter((claim) => claim.status === "verified");
  const rejected = claims.filter((claim) => claim.status === "rejected");
  const mismatched = waiting.filter((claim) => !claim.amountMatches);

  const matches =
    filter === "waiting"
      ? waiting
      : filter === "verified"
        ? verified
        : filter === "rejected"
          ? rejected
          : filter === "mismatch"
            ? mismatched
            : claims;
  const term = query.trim().toLowerCase();
  const shown = matches.filter((c) =>
    [
      c.customerName || "Guest",
      c.customerPhone,
      c.reference,
      c.bookingId,
      "#" + c.shortId,
    ].some((v) => v?.toLowerCase().includes(term)),
  );

  // How the week's money actually arrived. The bookings endpoint already
  // totals cash and UPI for a range, so this is one call rather than a
  // second tally of the same rows.
  const [arrivals, setArrivals] = useState<{
    cash: number;
    upi: number;
  } | null>(null);
  useEffect(() => {
    if (!cafeId) return;
    let cancelled = false;
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 6);
    const iso = (d: Date) =>
      d.toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    fetch(
      `/api/owner/bookings?cafeId=${cafeId}&page=1&pageSize=1&dateFrom=${iso(from)}&dateTo=${iso(to)}`,
      { credentials: "include" },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.summary) return;
        setArrivals({
          cash: Number(data.summary.cashTotal) || 0,
          upi: Number(data.summary.upiTotal) || 0,
        });
      })
      .catch(() => {
        /* the section stays hidden */
      });
    return () => {
      cancelled = true;
    };
  }, [cafeId, revision]);

  const exportClaimsCsv = () => {
    const header = [
      "When",
      "Reference",
      "Customer",
      "Phone",
      "Booking date",
      "Start",
      "Claimed",
      "Expected",
      "Status",
    ];
    const rows = shown.map((c) => [
      c.createdAt,
      c.reference || "",
      c.customerName || "Guest",
      c.customerPhone || "",
      c.bookingDate || "",
      c.startTime || "",
      String(c.amount),
      String(c.expectedAmount),
      c.status,
    ]);
    const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
    const csv = [header, ...rows]
      .map((cols) => cols.map(escape).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payment-claims-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const total = arrivals ? arrivals.cash + arrivals.upi : 0;
  const tabs = [
    ["waiting", "Waiting", waiting],
    ["mismatch", "Mismatch", mismatched],
    ["verified", "Verified", verified],
    ["rejected", "Rejected", rejected],
    ["all", "All", claims],
  ] as const;
  return (
    <div className="pay-desk">
      <div className="pay-top">
        <section className="pay-value">
          <small>Awaiting verification</small>
          <strong>
            {loading
              ? "…"
              : money(waiting.reduce((sum, c) => sum + c.amount, 0))}
          </strong>
          <span>
            {waiting.length} pending · {mismatched.length} amount{" "}
            {mismatched.length === 1 ? "mismatch" : "mismatches"}
          </span>
        </section>
        <section className="pay-week">
          <small>Bookings · Last 7 days</small>
          {arrivals ? (
            <>
              <div>
                <b>UPI {money(arrivals.upi)}</b>
                <span>Cash {money(arrivals.cash)}</span>
              </div>
              <div className="pay-track">
                <i
                  style={{
                    width: (total ? (arrivals.upi / total) * 100 : 0) + "%",
                  }}
                />
              </div>
            </>
          ) : (
            <span>Breakdown unavailable</span>
          )}
        </section>
        <section className="pay-destination">
          <small>
            <Landmark />
            UPI account
          </small>
          <b>{destination.id || "Counter payments only"}</b>
          <button
            onClick={() => {
              setError(null);
              setEditing(true);
              setUpi(destination.id);
              setPayeeName(destination.name);
            }}
          >
            <SlidersHorizontal />
            {destination.id ? "Manage UPI" : "Set up UPI"}
          </button>
        </section>
      </div>
      {notice && (
        <div role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice(null)}>
            <X />
          </button>
        </div>
      )}
      {error && !review && !editing && <p role="alert">{error}</p>}
      <section className="pay-list">
        <header>
          <div>
            <h2>Payment claims</h2>
            <span>
              Up to 100 recent UPI claims · Verify receipt in your bank app
            </span>
          </div>
          <button
            aria-label="Refresh payments"
            disabled={loading}
            onClick={() => {
              load();
              refresh((n) => n + 1);
            }}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} />
          </button>
          <button onClick={exportClaimsCsv} disabled={!shown.length}>
            <Download />
            Export CSV
          </button>
        </header>
        <div className="pay-tools">
          <nav aria-label="Claim status">
            {tabs.map(([id, label, rows]) => (
              <button
                key={id}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {label} <b>{rows.length}</b>
              </button>
            ))}
          </nav>
          <label>
            <Search />
            <input
              type="search"
              placeholder="Player, phone, booking or UTR"
              aria-label="Search claims"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        {loadError && <p role="alert">{loadError} · Refresh to retry</p>}
        {!loading && shown.length > 0 && (
          <div className="pay-columns" aria-hidden="true">
            <small>Player</small>
            <small>Booking</small>
            <small>UPI reference</small>
            <small>Claimed</small>
            <small>Status</small>
          </div>
        )}
        {loading ? (
          <p>Loading payments…</p>
        ) : loadError && !claims.length ? null : !shown.length ? (
          <p>
            {term
              ? "No matching claims."
              : filter === "waiting"
                ? "No claims waiting for review."
                : "No claims in this view."}
          </p>
        ) : (
          shown.map((c) => (
            <article key={c.id}>
              <div className="pay-player">
                <i>
                  {(c.customerName || "Guest")
                    .split(" ")
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)}
                </i>
                <div>
                  <b>{c.customerName || "Guest"}</b>
                  <span>{c.customerPhone || "No phone"}</span>
                </div>
              </div>
              <div>
                <b>#{c.shortId}</b>
                <span>
                  {c.bookingDate} {c.startTime?.slice(0, 5)}
                </span>
              </div>
              <div>
                <b>{c.reference || "No reference"}</b>
                <span>{formatWhen(c.createdAt)}</span>
              </div>
              <div className="pay-amount">
                <b>{money(c.amount)}</b>
                {!c.amountMatches ? (
                  <span className="pay-warning">
                    <CircleAlert />
                    Expected {money(c.expectedAmount)}
                  </span>
                ) : (
                  <span>Matches booking</span>
                )}
              </div>
              {c.status === "claimed" ? (
                <button
                  className="pay-primary"
                  onClick={() => {
                    setDecision(null);
                    setReview(c);
                    setError(null);
                  }}
                >
                  Review <ArrowUpRight />
                </button>
              ) : (
                <b className="pay-state" data-state={c.status}>
                  {c.status}
                </b>
              )}
            </article>
          ))
        )}
      </section>
      {(review || editing) && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          aria-labelledby="pay-title"
          onCancel={(e) => {
            if (actioningId || savingUpi) e.preventDefault();
          }}
          onClose={() => {
            setEditing(false);
            setReview(null);
            setError(null);
          }}
        >
          <header>
            <h2 id="pay-title">{review ? "Review payment" : "UPI account"}</h2>
            <button
              aria-label="Close"
              disabled={!!actioningId || savingUpi}
              onClick={(e) => e.currentTarget.closest("dialog")?.close()}
            >
              <X />
            </button>
          </header>
          {review ? (
            <>
              <small>
                {review.customerName || "Guest"} · #{review.shortId}
              </small>
              <strong>{money(review.amount)}</strong>
              <p className={!review.amountMatches ? "pay-warning" : ""}>
                Booking amount {money(review.expectedAmount)} ·{" "}
                {review.bookingDate} {review.startTime}
              </p>
              <div className="pay-ref">
                <small>UPI reference</small>
                <b>{review.reference || "No reference provided"}</b>
                <span>{formatWhen(review.createdAt)}</span>
              </div>
              <p>
                Check the amount and reference in your bank app. Confirming can
                activate the booking. Rejecting can cancel a pending online
                booking.
              </p>
              <div className="pay-options">
                {(["reject", "verify"] as const).map((option) => (
                  <button
                    key={option}
                    disabled={!!actioningId}
                    aria-pressed={decision === option}
                    onClick={() => setDecision(option)}
                  >
                    {option === "verify" ? "Received" : "Not received"}
                  </button>
                ))}
              </div>
              <button
                className="pay-primary"
                disabled={!decision || !!actioningId}
                onClick={() => decision && act(review.id, decision)}
              >
                {actioningId
                  ? "Saving…"
                  : decision === "reject"
                    ? "Reject claim"
                    : decision === "verify"
                      ? "Confirm receipt of " + money(review.amount)
                      : "Select a decision"}
              </button>
            </>
          ) : (
            <>
              <p>
                Customers use this account to pay {cafeName || "your café"}{" "}
                online. Clear the UPI ID and save to switch to counter payments.
              </p>
              <label>
                UPI ID
                <input
                  placeholder="yourname@bank"
                  value={upi}
                  onChange={(e) => setUpi(e.target.value)}
                />
              </label>
              <label>
                Payee name
                <input
                  placeholder={cafeName || "Name on the account"}
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                />
              </label>
              <button
                className="pay-primary"
                disabled={savingUpi}
                onClick={saveUpi}
              >
                <Check />
                {savingUpi
                  ? "Saving…"
                  : upi.trim()
                    ? "Save UPI account"
                    : "Turn off UPI"}
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </dialog>
      )}
    </div>
  );
}
