import { describe, expect, it } from "vitest";
import type { BookingRow, CafeRow } from "../types";
import { timeIsUp } from "../hooks/useFinishedSessions";
import { cafeFormFrom } from "../hooks/useCafeSettings";
import { editAmount, editedItems, editedStatus, editFormFor, editProblem, endedNow, savedStartTime } from "./bookingEdit";
import { dayPassIsOver, findFreeStation, hoursLeftAfter, runningTimers } from "./passTimers";

const at = (time: string) => Date.parse(`2026-12-22T${time}:00+05:30`);
const booking = {
  id: "b1", cafe_id: "c1", user_id: null, booking_date: "2026-12-22", start_time: "2:30 pm", duration: 60, total_amount: 300,
  status: "in-progress", source: "walk-in", created_at: null, customer_name: "Asha",
  booking_items: [
    { id: "i1", console: "PC", quantity: 1, price: 100, title: "60|pc-01" },
    { id: "i2", console: "PS5", quantity: 2, price: 200, title: "60|ps5-01" },
  ],
} as BookingRow;
/** ₹100 an hour for each player. */
const priceOf = (_: string, quantity: number, duration: number) => (quantity * duration * 100) / 60;
const save = (itemId: string | null, form = editFormFor(booking, itemId, null)) =>
  editedItems({ booking, itemId, form, amount: parseFloat(editAmount(form, priceOf)), fixedDuration: null, priceOf });

describe("editing a booking", () => {
  it("opens with the saved amount and saves it back unchanged", () => {
    const form = editFormFor(booking, null, null);
    expect(form).toMatchObject({ customerName: "Asha", startTime: "14:30", typedAmount: "300" });
    expect(savedStartTime(form.startTime)).toBe("2:30 pm");
    expect(save(null).map((item) => [item.id, item.title, item.price])).toEqual([["i1", "60|pc-01", 100], ["i2", "60|ps5-01", 200]]);
  });

  it("prices from the list once a machine changes", () => {
    const form = editFormFor(booking, null, null);
    form.items[0].duration = 120;
    form.typedAmount = null;
    expect(editAmount(form, priceOf)).toBe("400");
    expect(save(null, form).map((item) => [item.title, item.price])).toEqual([["120|pc-01", 200], ["60|ps5-01", 200]]);
  });

  it("shares a typed amount out, and saves the same price the form showed when the list has none", () => {
    expect(save(null, { ...editFormFor(booking, null, null), typedAmount: "250" }).map((item) => item.price)).toEqual([83, 167]);
    const form = { ...editFormFor(booking, null, null), typedAmount: null };
    const items = editedItems({ booking, itemId: null, form, amount: 300, fixedDuration: null, priceOf: () => 0 });
    expect(items.map((item) => item.price)).toEqual([100, 200]);
  });

  it("leaves the other machines alone when one is edited", () => {
    const form = { ...editFormFor(booking, "i2", null), typedAmount: "150" };
    expect(form.items).toHaveLength(1);
    expect(save("i2", form).map((item) => [item.id, item.price])).toEqual([["i1", 100], ["i2", 150]]);
  });

  it("says what is missing", () => {
    const form = editFormFor(booking, null, null);
    expect(editProblem(booking, form, "300")).toBeNull();
    expect(editProblem(booking, { ...form, customerName: " " }, "300")).toBe("Customer name is required.");
    expect(editProblem(booking, { ...form, startTime: "" }, "300")).toBe("Start time is required.");
    expect(editProblem(booking, form, "-1")).toBe("Amount cannot be negative.");
  });

  it("works out the status from the new times", () => {
    const form = editFormFor(booking, null, null);
    expect(editedStatus(booking, form, 60, at("15:00"))).toBe("in-progress");
    expect(editedStatus(booking, form, 60, at("16:00"))).toBe("completed");
    expect(editedStatus(booking, { ...form, startTime: "18:00" }, 60, at("15:00"))).toBe("confirmed");
    const done = { ...booking, status: "completed" };
    expect(editedStatus(done, { ...form, status: "completed" }, 60, at("15:00"))).toBe("completed");
    expect(editedStatus(done, { ...form, status: "completed" }, 120, at("15:45"))).toBe("in-progress");
  });

  it("ends a session at the next half hour, never making it longer", () => {
    const form = editFormFor(booking, null, null);
    expect(endedNow(form, at("14:40"))).toMatchObject({ duration: 30, form: { status: "completed", typedAmount: null } });
    expect(endedNow(form, at("18:00"))).toMatchObject({ duration: 60, form: { typedAmount: "300" } });
    expect(endedNow(form, at("14:00"))).toBeNull();
  });
});

describe("passes", () => {
  const pass = { id: "p1", cafe_id: "c1", timer_active: true, timer_start_time: new Date(at("15:00")).toISOString(), hours_remaining: 0, membership_plans: { console_type: "PC", plan_type: "hourly" } };
  const dayPass = { ...pass, membership_plans: { console_type: "PC", plan_type: "day_pass" } };

  it("shows every running clock, unlimited plans included", () => {
    expect([...runningTimers([{ ...pass, is_unlimited: true }, { id: "p2", timer_active: false }])]).toEqual([["p1", at("15:00")]]);
  });

  it("takes nothing off an unlimited plan", () => {
    expect(hoursLeftAfter({ ...pass, hours_remaining: 5 }, 2)).toBe(3);
    expect(hoursLeftAfter({ ...pass, hours_remaining: 5, is_unlimited: true }, 2)).toBe(5);
  });

  it("ends a day pass at 10 PM on the day it started, even one started just after midnight", () => {
    expect(dayPassIsOver(dayPass, at("21:59"))).toBe(false);
    expect(dayPassIsOver(dayPass, at("22:00"))).toBe(true);
    expect(dayPassIsOver({ ...dayPass, timer_start_time: new Date(at("01:00")).toISOString() }, at("09:00"))).toBe(false);
    expect(dayPassIsOver(pass, at("23:00"))).toBe(false);
    const late = { ...dayPass, timer_start_time: new Date(at("22:30")).toISOString(), expiry_date: new Date(at("23:30")).toISOString() };
    expect(dayPassIsOver(late, at("23:00"))).toBe(false);
  });

  it("picks the first free machine of this café", () => {
    const find = (passes: object[], off: string[] = []) => findFreeStation({
      pass, cafe: { id: "c1", name: "", pc_count: 3 } as CafeRow, passes: passes as never, bookings: [], switchedOff: new Set(off),
    });
    expect(find([])).toBe("pc-01");
    expect(find([{ ...pass, assigned_console_station: "PC-01" }], ["pc-02"])).toBe("pc-03");
    expect(find([{ ...pass, cafe_id: "other", assigned_console_station: "pc-01" }])).toBe("pc-01");
    expect(find([], ["pc-01", "pc-02", "pc-03"])).toBeNull();
  });
});

it("notices a finished session on India time, across midnight, but not one from days ago", () => {
  expect(timeIsUp(booking, at("15:29"))).toBe(false);
  expect(timeIsUp(booking, at("15:30"))).toBe(true);
  expect(timeIsUp({ ...booking, start_time: "11:30 pm" }, at("23:50"))).toBe(false);
  expect(timeIsUp({ ...booking, start_time: "11:30 pm" }, at("23:50") + 3_600_000)).toBe(true);
  expect(timeIsUp(booking, at("15:30") + 3 * 86_400_000)).toBe(false);
  expect(timeIsUp({ ...booking, status: "confirmed" }, at("16:00"))).toBe(false);
});

it("reads opening hours into the settings form", () => {
  expect(cafeFormFrom({ id: "c", name: "", opening_hours: "Mon-Sun: 10:00 AM - 1:00 AM", price_starts_from: 60 } as CafeRow))
    .toMatchObject({ opening_time: "10:00 AM", closing_time: "1:00 AM", price_starts_from: "60", address: "" });
});
