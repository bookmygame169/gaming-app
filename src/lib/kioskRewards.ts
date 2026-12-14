/**
 * The kiosk's Rewards screen: what a customer's points buy, and how close
 * they are to the next thing. Shared by the server and the page.
 */

import { describeReward, type LoyaltyReward, type RewardKind } from "./loyalty";

export type KioskReward = {
  id: string;
  name: string;
  description: string | null;
  /** "1 hour of free play", "₹50 off your bill". */
  summary: string;
  pointsCost: number;
  canClaim: boolean;
  /** Points still needed; 0 when it can be claimed. */
  pointsShort: number;
};

export type KioskRewardClaim = {
  id: string;
  rewardName: string;
  pointsCost: number;
  status: string;
  createdAt: string;
};

export type KioskRewardsView =
  | { enabled: false }
  | { enabled: true; identified: false; earnRule: string }
  | {
      enabled: true;
      identified: true;
      /** Points in the ledger now. */
      balance: number;
      /** Balance less claims waiting for staff: what can still be claimed. */
      available: number;
      earnRule: string;
      rewards: KioskReward[];
      /** The cheapest reward not yet in reach, for the progress bar. */
      next: { name: string; pointsCost: number; pointsShort: number } | null;
      history: { points: number; label: string; date: string }[];
      claims: KioskRewardClaim[];
    };

/** "Spend ₹300 in a day to earn 5 points." */
export function earnRuleText(minDailySpend: number, pointsPerDay: number): string {
  if (pointsPerDay <= 0) return "Ask at the counter how to earn points.";
  return minDailySpend > 0
    ? `Spend ₹${minDailySpend.toLocaleString("en-IN")} in a day here to earn ${pointsPerDay} points.`
    : `Earn ${pointsPerDay} points every day you play here.`;
}

export function rewardSummary(kind: RewardKind | string, value: number): string {
  return describeReward({ kind: (kind as RewardKind) ?? "free_item", value });
}

export function buildRewardList(rewards: LoyaltyReward[], available: number): {
  rewards: KioskReward[];
  next: { name: string; pointsCost: number; pointsShort: number } | null;
} {
  const list = rewards
    .filter((reward) => reward.isActive && reward.pointsCost > 0)
    .map((reward) => ({
      id: reward.id,
      name: reward.name,
      description: reward.description,
      summary: describeReward(reward),
      pointsCost: reward.pointsCost,
      canClaim: available >= reward.pointsCost,
      pointsShort: Math.max(0, reward.pointsCost - available),
    }));

  const out = list.filter((r) => !r.canClaim).sort((a, b) => a.pointsCost - b.pointsCost)[0];
  return { rewards: list, next: out ? { name: out.name, pointsCost: out.pointsCost, pointsShort: out.pointsShort } : null };
}

/** A ledger row as the customer would say it. */
export function historyLabel(reason: string, note: string | null): string {
  switch (reason) {
    case "booking":
      return "Earned for playing";
    case "redeemed":
      return note ? `Spent on ${note}` : "Spent";
    case "bonus":
      return note || "Bonus from the café";
    case "expired":
      return "Expired";
    default:
      return note || "Adjusted by the café";
  }
}

/** What staff should do once they accept a claim. */
export function staffInstruction(kind: string, value: number, name: string): string {
  if (kind === "free_minutes") return `Add ${value} min to the session`;
  if (kind === "discount") return `Take ₹${value} off their bill`;
  return `Hand over: ${name}`;
}
