"use client";

import { useCallback, useEffect, useState } from "react";
import { Star, Loader2, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Pending = {
  bookingId: string;
  cafeId: string;
  cafeName: string;
  bookingDate: string;
};

/**
 * Asks a customer to rate a session they have already played.
 *
 * Reviews do not happen unless someone is asked: nobody navigates back to a
 * café page to leave one. This sits on the bookings list, where a customer
 * already is after a visit, and disappears once there is nothing to rate.
 */
export default function LeaveReviewPrompt() {
  const [pending, setPending] = useState<Pending[]>([]);
  const [index, setIndex] = useState(0);
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) return;

      const res = await fetch("/api/reviews/pending", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && Array.isArray(data.pending)) {
        setPending(data.pending);
      }
    } catch {
      // Nothing to show is the right outcome when this cannot be reached.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open: state is set from the response; the rule cannot see past `await`
    load();
  }, [load]);

  const current = pending[index];

  const submit = async () => {
    if (!current || rating < 1) return;

    setSaving(true);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (!accessToken) {
        setError("Your session expired. Please sign in again.");
        return;
      }

      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          bookingId: current.bookingId,
          rating,
          comment: comment.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save your review");

      setJustSaved(true);

      // Move to the next unrated visit after a beat, so the thank-you is seen.
      setTimeout(() => {
        setJustSaved(false);
        setRating(0);
        setComment("");
        setIndex((prev) => prev + 1);
      }, 1600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your review");
    } finally {
      setSaving(false);
    }
  };

  if (dismissed || !current) return null;

  const playedOn = new Date(current.bookingDate).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const shown = hovered || rating;

  if (justSaved) {
    return (
      <div className="mb-5 flex items-center gap-3 border border-[#d8ff3c]/40 bg-[#d8ff3c]/[0.06] px-5 py-4">
        <span className="font-mono text-[11px] font-semibold tracking-[0.12em] sm:tracking-[0.16em] text-[#d8ff3c]">THANKS</span>
        <span className="text-sm text-[#f2f0ea]/80">That helps other gamers pick a café.</span>
      </div>
    );
  }

  return (
    <div className="mb-5 border border-[#f2f0ea]/[0.14] bg-[#f2f0ea]/[0.02] px-5 py-3 sm:py-5 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[10.5px] font-semibold tracking-[0.13em] sm:tracking-[0.18em] text-[#facc15]">
            RATE YOUR VISIT · {playedOn.toUpperCase()}
          </div>
          <h3 className="mt-2 text-[14px] font-black leading-tight tracking-[-0.01em] text-[#f2f0ea] sm:text-[21px]">
            How was {current.cafeName}?
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Not now"
          className="-mr-1 -mt-1 shrink-0 p-1.5 text-[#f2f0ea]/45 transition-colors hover:text-[#f2f0ea]"
        >
          <X size={18} />
        </button>
      </div>

      <div className="mt-4 flex items-center gap-1.5" onMouseLeave={() => setHovered(0)}>
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= shown;
          return (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              onMouseEnter={() => setHovered(star)}
              aria-label={`${star} star${star > 1 ? "s" : ""}`}
              aria-pressed={rating === star}
              className="flex h-11 w-11 items-center justify-center border transition-colors"
              style={{
                borderColor: active ? "#facc15" : "rgba(242,240,234,.16)",
                background: active ? "rgba(250,204,21,.1)" : "transparent",
              }}
            >
              <Star size={22} fill={active ? "#facc15" : "none"} color={active ? "#facc15" : "rgba(242,240,234,.4)"} />
            </button>
          );
        })}
        {shown > 0 && (
          <span className="ml-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-[#f2f0ea]/60">
            {["", "BAD", "NOT GREAT", "OKAY", "GOOD", "LOVED IT"][shown]}
          </span>
        )}
      </div>

      {/* The comment box only appears once a rating is chosen: asking for
          writing up front is what stops people leaving anything at all. */}
      {rating > 0 && (
        <>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Anything to add? (optional)"
            maxLength={1000}
            rows={3}
            className="mt-4 w-full resize-y border border-[#f2f0ea]/[0.16] bg-transparent px-4 py-3 text-sm text-[#f2f0ea] outline-none placeholder:text-[#f2f0ea]/35 focus:border-[#d8ff3c]/60"
          />

          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="mt-3 inline-flex items-center gap-2 bg-[#d8ff3c] px-4 sm:px-6 py-3 text-[13px] font-black tracking-[0.14em] text-[#0b0b0c] transition-[filter] hover:brightness-110 disabled:opacity-60"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? "POSTING…" : "POST REVIEW →"}
          </button>
        </>
      )}

      {error && <p className="mt-3 text-[13px] font-semibold text-[#ff5c2b]">{error}</p>}
    </div>
  );
}
