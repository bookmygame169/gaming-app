import { describe, expect, it } from "vitest";
import { bookingHasStarted } from "@/lib/bookingFilters";

// 11 Dec 2026, 6:00 PM in India.
const now = new Date("2026-12-11T12:30:00.000Z");

describe("bookingHasStarted (who may still cancel)", () => {
  it("lets a later slot today be cancelled", () => {
    expect(bookingHasStarted({ status: "confirmed", booking_date: "2026-12-11", start_time: "7:00 PM" }, now)).toBe(false);
  });

  it("refuses once the start time has passed, in either time format", () => {
    expect(bookingHasStarted({ status: "confirmed", booking_date: "2026-12-11", start_time: "5:00 PM" }, now)).toBe(true);
    expect(bookingHasStarted({ status: "confirmed", booking_date: "2026-12-11", start_time: "18:00" }, now)).toBe(true);
  });

  it("refuses a played session even if it is booked for later today", () => {
    expect(bookingHasStarted({ status: "completed", booking_date: "2026-12-11", start_time: "9:00 PM" }, now)).toBe(true);
    expect(bookingHasStarted({ status: "in-progress", booking_date: "2026-12-11", start_time: "9:00 PM" }, now)).toBe(true);
  });

  it("lets a future day be cancelled and refuses a past one", () => {
    expect(bookingHasStarted({ status: "confirmed", booking_date: "2026-12-12", start_time: "10:00 AM" }, now)).toBe(false);
    expect(bookingHasStarted({ status: "confirmed", booking_date: "2026-12-10", start_time: "10:00 PM" }, now)).toBe(true);
  });
});
