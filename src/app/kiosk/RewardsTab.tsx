"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Clock, CupSoda, Gift, Percent, Sparkles, X } from "lucide-react";
import type { KioskRewardsView } from "@/lib/kioskRewards";

const LIME = "#d8ff3c";
const ORANGE = "#ff5c2b";

/** Calls /api/stations/kiosk-rewards (or the demo). Throws with the server's message. */
export type RewardsApi = (action: "view" | "claim" | "cancel", body?: Record<string, unknown>) => Promise<unknown>;

function newRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** The points balance, for the top bar. Null while unknown or when loyalty is off. */
export function useRewardsView(api: RewardsApi, poll: boolean) {
  const [view, setView] = useState<KioskRewardsView | null>(null);
  const load = useCallback(async () => {
    try {
      setView((await api("view")) as KioskRewardsView);
    } catch {
      // Keep what we had.
    }
  }, [api]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- polling: state is set from the response; the rule cannot see past `await`
    void load();
    const timer = window.setInterval(() => void load(), poll ? 10_000 : 60_000);
    return () => window.clearInterval(timer);
  }, [load, poll]);
  return { view, reload: load };
}

export function RewardsTab({
  api,
  view,
  reload,
}: {
  api: RewardsApi;
  view: KioskRewardsView | null;
  reload: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);

  if (!view) return <p className="py-20 text-center text-[#f2f0ea]/40">Loading your points…</p>;

  if (!view.enabled) {
    return (
      <div className="py-20 text-center">
        <Gift size={36} className="mx-auto text-[#f2f0ea]/25" />
        <p className="mt-3 text-[#f2f0ea]/50">This café doesn&apos;t run a points scheme yet.</p>
      </div>
    );
  }

  if (!view.identified) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Gift size={36} className="mx-auto" color={LIME} />
        <h2 className="mt-3 text-2xl font-black">Earn points every time you play</h2>
        <p className="mt-2 text-[#f2f0ea]/60">{view.earnRule}</p>
        <p className="mt-4 text-sm text-[#f2f0ea]/40">
          Your points show here when you book with your phone number. Ask at the counter.
        </p>
      </div>
    );
  }

  const claim = async (rewardId: string) => {
    setBusy(rewardId);
    setMessage(null);
    try {
      await api("claim", { rewardId, requestId: newRequestId() });
      setMessage({ text: "Sent to the counter. Staff will confirm it and bring it over.", good: true });
      await reload();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not claim.", good: false });
    } finally {
      setBusy(null);
    }
  };

  const cancel = async (claimId: string) => {
    try {
      await api("cancel", { claimId });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not cancel.", good: false });
    }
    await reload();
  };

  const progress = view.next ? Math.min(100, Math.round((view.available / view.next.pointsCost) * 100)) : 100;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
      <section>
        <div className="border border-[#f2f0ea]/10 bg-[#111113] p-6">
          <p className="text-sm uppercase tracking-[0.25em] text-[#f2f0ea]/40">Your points</p>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-mono text-6xl font-black" style={{ color: LIME }}>
              {view.available}
            </span>
            {view.available !== view.balance && (
              <span className="text-sm text-[#f2f0ea]/45">({view.balance - view.available} held for claims waiting)</span>
            )}
          </div>
          {view.next ? (
            <div className="mt-4">
              <div className="h-2 w-full bg-[#f2f0ea]/10">
                <div className="h-2" style={{ width: `${progress}%`, background: LIME }} />
              </div>
              <p className="mt-2 text-sm text-[#f2f0ea]/60">
                <strong className="text-[#f2f0ea]">{view.next.pointsShort} more</strong> for {view.next.name}
              </p>
            </div>
          ) : (
            view.rewards.length > 0 && <p className="mt-3 text-sm" style={{ color: LIME }}>You can claim any reward on the menu.</p>
          )}
          <p className="mt-4 flex items-center gap-2 text-sm text-[#f2f0ea]/45">
            <Sparkles size={14} /> {view.earnRule}
          </p>
        </div>

        {message && (
          <p className="mt-4 text-sm" style={{ color: message.good ? LIME : ORANGE }}>
            {message.text}
          </p>
        )}

        <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">Rewards</h2>
        {view.rewards.length === 0 ? (
          <p className="text-[#f2f0ea]/40">The café hasn&apos;t set up rewards yet. Ask at the counter.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {view.rewards.map((reward) => (
              <div
                key={reward.id}
                className="flex flex-col justify-between border bg-[#111113] p-5"
                style={{ borderColor: reward.canClaim ? "rgba(216,255,60,0.45)" : "rgba(242,240,234,0.1)" }}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <RewardIcon name={`${reward.name} ${reward.summary}`} ready={reward.canClaim} />
                    <div className="font-mono text-sm font-bold" style={{ color: reward.canClaim ? LIME : "rgba(242,240,234,0.45)" }}>
                      {reward.pointsCost} points
                    </div>
                  </div>
                  <div className="mt-3 text-lg font-bold">{reward.name}</div>
                  <div className="text-sm text-[#f2f0ea]/55">{reward.summary}</div>
                  {reward.description && <div className="mt-1 text-xs text-[#f2f0ea]/40">{reward.description}</div>}
                  {!reward.canClaim && reward.pointsCost > 0 && (
                    <div className="mt-4 h-1.5 w-full bg-[#f2f0ea]/10">
                      <div
                        className="h-1.5"
                        style={{
                          width: `${Math.round(Math.max(0, Math.min(1, 1 - reward.pointsShort / reward.pointsCost)) * 100)}%`,
                          background: "rgba(242,240,234,0.45)",
                        }}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!reward.canClaim || busy !== null}
                  onClick={() => claim(reward.id)}
                  className="mt-4 px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed"
                  style={
                    reward.canClaim
                      ? { background: LIME, color: "#0b0b0c" }
                      : { background: "rgba(242,240,234,0.05)", color: "rgba(242,240,234,0.4)" }
                  }
                >
                  {busy === reward.id ? "Sending…" : reward.canClaim ? "Claim" : `${reward.pointsShort} more points`}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <aside className="space-y-4">
        {view.claims.length > 0 && (
          <div className="border border-[#f2f0ea]/10 bg-[#111113] p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">This visit</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {view.claims.map((c) => (
                <li key={c.id}>
                  <div className="flex items-center justify-between gap-2">
                    <ClaimStatus status={c.status} />
                    <span className="font-mono text-[#f2f0ea]/50">{c.pointsCost} pts</span>
                  </div>
                  <div className="mt-0.5 text-[#f2f0ea]/60">{c.rewardName}</div>
                  {c.status === "pending" && (
                    <button type="button" onClick={() => cancel(c.id)} className="mt-1 text-xs text-[#f2f0ea]/40 underline hover:text-[#f2f0ea]">
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {view.history.length > 0 && (
          <div className="border border-[#f2f0ea]/10 bg-[#111113] p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.25em] text-[#f2f0ea]/40">Recent points</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {view.history.map((row, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-[#f2f0ea]/65">
                    {row.label}
                    <span className="ml-2 text-xs text-[#f2f0ea]/35">
                      {new Date(row.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                    </span>
                  </span>
                  <span className="font-mono font-bold" style={{ color: row.points >= 0 ? LIME : ORANGE }}>
                    {row.points >= 0 ? `+${row.points}` : row.points}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function ClaimStatus({ status }: { status: string }) {
  if (status === "accepted")
    return (
      <span className="flex items-center gap-1.5 font-semibold" style={{ color: LIME }}>
        <Check size={13} /> Confirmed
      </span>
    );
  if (status === "rejected")
    return (
      <span className="flex items-center gap-1.5 font-semibold" style={{ color: ORANGE }}>
        <X size={13} /> Declined · ask at the counter
      </span>
    );
  if (status === "cancelled")
    return (
      <span className="flex items-center gap-1.5 font-semibold text-[#f2f0ea]/40">
        <X size={13} /> Cancelled
      </span>
    );
  return (
    <span className="flex items-center gap-1.5 font-semibold">
      <Clock size={13} /> Waiting for staff
    </span>
  );
}

/** A picture for a reward, guessed from its name: free time, money off, a drink or snack, or a gift. */
function RewardIcon({ name, ready }: { name: string; ready: boolean }) {
  const n = name.toLowerCase();
  // A drink "worth ₹40" is a drink, so things come before money.
  const Icon = /(coke|drink|coffee|tea|soda|juice|snack|maggi|chips|food|burger|fries)/.test(n)
    ? CupSoda
    : /(hour|minute|free play|game time)/.test(n)
      ? Clock
      : /(%|₹|off|discount)/.test(n)
        ? Percent
        : Gift;
  return (
    <span
      className="flex h-11 w-11 items-center justify-center"
      style={ready ? { background: LIME, color: "#0b0b0c" } : { background: "rgba(242,240,234,0.06)", color: "rgba(242,240,234,0.6)" }}
    >
      <Icon size={20} />
    </span>
  );
}
