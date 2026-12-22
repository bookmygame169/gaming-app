import { describe, expect, it, vi } from "vitest";
import { priceFormFrom } from "./useCafeStations";
import { couponFromForm, isMinutesCoupon } from "./useCouponRows";
import { groupByPhone } from "./useOfflineCustomersTab";
import { hourLabel, summariseBookings } from "./useReportsTab";
import { sortRows } from "./useTable";

// The hooks import the browser database client, which needs keys the tests do not have.
vi.mock("@/lib/supabaseClient", () => ({ supabase: {} }));

const coupon = { code: " save20 ", discount_type: "percentage", discount_value: "20", bonus_minutes: "0", max_uses: "", valid_until: "" };

describe("couponFromForm", () => {
  it("only ever sends the two types the database accepts", () => {
    expect(couponFromForm(coupon)).toMatchObject({ code: "SAVE20", discount_type: "percentage", discount_value: 20, max_uses: null, valid_until: null });
    expect(couponFromForm({ ...coupon, discount_type: "flat" })).toMatchObject({ discount_type: "flat", discount_value: 20 });

    const free = couponFromForm({ ...coupon, discount_type: "bonus_minutes", discount_value: "30" });
    expect(free).toMatchObject({ discount_type: "flat", discount_value: 0, bonus_minutes: 30 });
    expect(isMinutesCoupon(free)).toBe(true);
  });

  it("keeps a coupon working until the end of its last day in India", () => {
    const { valid_until } = couponFromForm({ ...coupon, valid_until: "2026-12-31" });
    expect(new Date(valid_until!).toISOString()).toBe("2026-12-31T18:29:59.000Z");
  });
});

describe("reports", () => {
  it("reads both ways a start time is written", () => {
    expect(["7:30 pm", "19:30", "12:15 am", "00:15", "12:00 pm"].map(hourLabel)).toEqual(["7 PM", "7 PM", "12 AM", "12 AM", "12 PM"]);
  });

  it("counts a cancelled booking but not its money", () => {
    const row = { booking_date: "2026-12-01", start_time: "7:00 pm", total_amount: 100, status: "completed", source: "online" };
    const report = summariseBookings([row, { ...row, status: "cancelled" }, { ...row, source: "walk-in" }]);
    expect(report.days).toEqual([{ date: "2026-12-01", bookings: 3, revenue: 200, cancelled: 1 }]);
    expect(report.sources).toMatchObject({ online: 2, onlineRev: 100, walkin: 1, walkinRev: 100 });
    expect(report.peakHours).toEqual([{ hour: "7 PM", count: 3 }]);
  });
});

it("fills the price boxes from the first station of each type", () => {
  const form = priceFormFrom([
    { station_type: "PC", half_hour_rate: 30, hourly_rate: 50 },
    { station_type: "PC", half_hour_rate: 99, hourly_rate: 99 },
    { station_type: "PS4", single_player_rate: null },
  ]);
  expect(form.PC).toEqual({ half_hour_rate: "30", hourly_rate: "50" });
  expect(form.PS4.single_player_rate).toBe("");
});

it("groups walk-ins by phone and keeps the latest visit", () => {
  const row = { customer_name: "Asha", customer_phone: "98", cafe_id: "a", total_amount: "100", booking_date: "2026-12-01", cafes: { name: "One" } };
  expect(groupByPhone([row, { ...row, cafe_id: "b", total_amount: 50, booking_date: "2026-12-05", cafes: { name: "Two" } }])).toEqual([
    { phone: "98", name: "Asha", total_bookings: 2, total_spent: 150, cafe_id: "b", cafe_name: "Two", last_visit: "2026-12-05" },
  ]);
});

it("sorts both ways with empty values last", () => {
  const rows = [{ n: 2 }, { n: null }, { n: 10 }];
  expect(sortRows(rows, { field: "n", order: "asc" }).map((r) => r.n)).toEqual([2, 10, null]);
  expect(sortRows(rows, { field: "n", order: "desc" }).map((r) => r.n)).toEqual([10, 2, null]);
});
