import { describe, expect, it } from "vitest";
import { oldestLiveTimer, sessionEnd } from "./sessionEnd";

const now = Date.parse("2026-12-22T06:00:00Z");

describe("when a session ended", () => {
  it("is now for an agent that does not say", () => {
    for (const value of [undefined, null, "600", NaN, -50]) {
      expect(sessionEnd(value, now)).toEqual({ endedAt: new Date(now), late: false });
    }
  });
  it("is in the past when the PC was offline", () => {
    expect(sessionEnd(7200, now)).toEqual({ endedAt: new Date("2026-12-22T04:00:00Z"), late: true });
  });
  it("does not call ordinary network delay late, and caps silly values", () => {
    expect(sessionEnd(2, now).late).toBe(false);
    expect(sessionEnd(1e12, now).endedAt.toISOString()).toBe("2026-10-23T06:00:00.000Z");
  });
  it("counts a member timer as live for one day", () => {
    expect(oldestLiveTimer(now)).toBe("2026-12-21T06:00:00.000Z");
  });
});
