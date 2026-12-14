import { describe, expect, it } from "vitest";
import { buildRewardList, earnRuleText, historyLabel, staffInstruction } from "./kioskRewards";
import type { LoyaltyReward } from "./loyalty";

const reward = (id: string, pointsCost: number, kind: LoyaltyReward["kind"] = "free_item", value = 0, isActive = true): LoyaltyReward => ({
  id, name: id, description: null, pointsCost, kind, value, isActive, sortOrder: 0,
});

describe("buildRewardList", () => {
  it("marks what can be claimed and finds the next goal", () => {
    const { rewards, next } = buildRewardList(
      [reward("Coke", 20), reward("1 hour", 60, "free_minutes", 60), reward("Old", 5, "free_item", 0, false), reward("Big", 200)],
      45
    );
    expect(rewards.map((r) => [r.name, r.canClaim, r.pointsShort])).toEqual([
      ["Coke", true, 0],
      ["1 hour", false, 15],
      ["Big", false, 155],
    ]);
    expect(rewards[1].summary).toBe("1 hour of free play");
    expect(next).toEqual({ name: "1 hour", pointsCost: 60, pointsShort: 15 });
  });

  it("has no next goal when everything is in reach", () => {
    expect(buildRewardList([reward("Coke", 20)], 20).next).toBeNull();
  });
});

describe("wording", () => {
  it("says how points are earned", () => {
    expect(earnRuleText(300, 5)).toBe("Spend ₹300 in a day here to earn 5 points.");
    expect(earnRuleText(0, 5)).toBe("Earn 5 points every day you play here.");
    expect(earnRuleText(300, 0)).toBe("Ask at the counter how to earn points.");
  });

  it("labels history and tells staff what to hand over", () => {
    expect(historyLabel("redeemed", "Free Coke")).toBe("Spent on Free Coke");
    expect(historyLabel("booking", null)).toBe("Earned for playing");
    expect(staffInstruction("free_minutes", 60, "1 hour")).toBe("Add 60 min to the session");
    expect(staffInstruction("discount", 50, "₹50 off")).toBe("Take ₹50 off their bill");
    expect(staffInstruction("free_item", 0, "Coke")).toBe("Hand over: Coke");
  });
});
