"use client";

import { Notice } from "./Notice";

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
  historyOnly=false,
  api,
  view,
  reload,
}: {
  historyOnly?:boolean;
  api: RewardsApi;
  view: KioskRewardsView | null;
  reload: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);

  if (!view) return <p className="py-20 text-center text-[#9b9a94]">Loading your points…</p>;

  if (!view.enabled) {
    return (
      <div className="py-20 text-center">
        <Gift size={36} className="mx-auto text-[#f2f0ea]/25" />
        <p className="mt-3 text-[#9b9a94]">This café doesn&apos;t run a points scheme yet.</p>
      </div>
    );
  }

  if (!view.identified) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <Gift size={36} className="mx-auto" color={LIME} />
        <h2 className="mt-3 k-display k-h2 text-2xl uppercase">Earn points every time you play</h2>
        <p className="mt-2 text-[#b5b3ac]">{view.earnRule}</p>
        <p className="mt-4 text-sm text-[#9b9a94]">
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
    <div className="space-y-4">
      <section>
        <div className="border border-[#232327] bg-[#111113] p-6">
          <p className="text-sm uppercase tracking-[0.25em] text-[#9b9a94]">Your points</p>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="k-display text-6xl tabular-nums" style={{ color: LIME }}>
              {view.available}
            </span>
            {view.available !== view.balance && (
              <span className="text-sm text-[#9b9a94]">({view.balance - view.available} held for claims waiting)</span>
            )}
          </div>
          {view.next ? (
            <div className="mt-4">
              <div className="h-2 w-full bg-[#f2f0ea]/10">
                <div className="h-2" style={{ width: `${progress}%`, background: LIME }} />
              </div>
              <p className="mt-2 text-sm text-[#b5b3ac]">
                <strong className="text-[#f2f0ea]">{view.next.pointsShort} more</strong> for {view.next.name}
              </p>
            </div>
          ) : (
            view.rewards.length > 0 && <p className="mt-3 text-sm" style={{ color: LIME }}>You can claim any reward on the menu.</p>
          )}
          <p className="mt-4 flex items-center gap-2 text-sm text-[#9b9a94]">
            <Sparkles size={14} /> {view.earnRule}
          </p>
        </div>

        {message && (
          <Notice label="Rewards" error={!message.good} dismiss={() => setMessage(null)}>{message.text}</Notice>
        )}

        {!historyOnly && <>
        <h2 className="mb-3 mt-8 k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">Rewards</h2>
        {view.rewards.length === 0 ? (
          <p className="text-[#9b9a94]">The café hasn&apos;t set up rewards yet. Ask at the counter.</p>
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
                  <div className="text-sm text-[#b5b3ac]">{reward.summary}</div>
                  {reward.description && <div className="mt-1 text-xs text-[#9b9a94]">{reward.description}</div>}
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
        </>}
      </section>

      {historyOnly && <aside className="grid gap-4 md:grid-cols-2">
        {!view.claims.length && <p>No reward claims this visit.</p>}
        {!view.history.length && <p>No recent points activity.</p>}
        {view.claims.length > 0 && (
          <div className="border border-[#232327] bg-[#111113] p-5">
            <h2 className="k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">This visit</h2>
            <ul className="mt-3 space-y-3 text-sm">
              {view.claims.map((c) => (
                <li key={c.id}>
                  <div className="flex items-center justify-between gap-2">
                    <ClaimStatus status={c.status} />
                    <span className="font-mono text-[#9b9a94]">{c.pointsCost} pts</span>
                  </div>
                  <div className="mt-0.5 text-[#b5b3ac]">{c.rewardName}</div>
                  {c.status === "pending" && (
                    <button type="button" onClick={() => cancel(c.id)} className="mt-1 text-xs text-[#9b9a94] underline hover:text-[#f2f0ea]">
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {view.history.length > 0 && (
          <div className="border border-[#232327] bg-[#111113] p-5">
            <h2 className="k-display k-h2 text-[1.4rem] uppercase leading-none text-[#f2f0ea]">Recent points</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {view.history.map((row, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-[#b5b3ac]">
                    {row.label}
                    <span className="ml-2 text-xs text-[#9b9a94]">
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
      </aside>}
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
      <span className="flex items-center gap-1.5 font-semibold text-[#9b9a94]">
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
