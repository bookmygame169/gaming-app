import { describe, expect, it } from "vitest";
import { endingSoon, sessionEnd } from "./endingSoonAlerts";

const row = (start_time: string, duration: number, ends_at: string | null = null) => ({
  booking_date: "2026-12-01",
  start_time,
  duration,
  ends_at,
});

describe("sessionEnd", () => {
  it("is start plus length, in India time", () => {
    expect(sessionEnd(row("4:00 PM", 60))?.toISOString()).toBe("2026-12-01T11:30:00.000Z");
  });

  it("follows a length changed in Billing even when ends_at is stale", () => {
    expect(sessionEnd(row("4:00 PM", 90, "2026-12-01T11:30:00.000Z"))?.toISOString()).toBe(
      "2026-12-01T12:00:00.000Z"
    );
  });

  it("falls back to ends_at without a start time", () => {
    expect(
      sessionEnd({ booking_date: null, start_time: null, duration: 60, ends_at: "2026-12-01T11:30:00.000Z" })?.toISOString()
    ).toBe("2026-12-01T11:30:00.000Z");
  });
});

describe("endingSoon", () => {
  const rows = [row("4:00 PM", 60), row("4:00 PM", 90), row("3:00 PM", 60)];

  it("picks only sessions with two minutes or less left", () => {
    // 4:58:30 PM IST: the first has 90 seconds left, the second 31.5 minutes,
    // the third ended an hour ago.
    const now = new Date("2026-12-01T11:28:30.000Z");
    expect(endingSoon(rows, now).map(({ row: r }) => r.duration)).toEqual([60]);
  });

  it("ignores sessions with more than two minutes left", () => {
    expect(endingSoon(rows, new Date("2026-12-01T11:27:00.000Z"))).toEqual([]);
  });
});
