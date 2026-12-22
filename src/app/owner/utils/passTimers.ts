import { CONSOLE_DB_KEYS, type ConsoleId } from "@/lib/constants";
import { isBookingActiveNow } from "@/lib/bookingFilters";
import { getDayPassEndAt } from "@/lib/dayPass";
import type { BookingRow, CafeRow } from "../types";
import { normaliseConsoleType } from "./index";
import { getAssignedStationsFromItemTitle } from "./dashboardHelpers";

/** A membership or day pass, as far as its running clock is concerned. */
export type TimedPass = {
  id: string;
  cafe_id?: string | null;
  timer_active?: boolean | null;
  timer_start_time?: string | null;
  assigned_console_station?: string | null;
  expiry_date?: string | null;
  hours_remaining?: number | null;
  is_unlimited?: boolean | null;
  membership_plans?: { console_type?: string | null; plan_type?: string | null } | null;
};

export const isDayPass = (pass: TimedPass) => pass.membership_plans?.plan_type === "day_pass";

/** Every pass being played on now, with the moment (ms) its clock started. */
export function runningTimers(passes: TimedPass[]): Map<string, number> {
  const timers = new Map<string, number>();
  for (const pass of passes) {
    const startedAt = pass.timer_active ? Date.parse(pass.timer_start_time || "") : NaN;
    if (!Number.isNaN(startedAt)) timers.set(pass.id, startedAt);
  }
  return timers;
}

/**
 * Whether a running day pass has ended: at closing time on the day it started,
 * or, for one sold after closing time, when that pass itself runs out.
 */
export function dayPassIsOver(pass: TimedPass, now = Date.now()): boolean {
  if (!isDayPass(pass) || !pass.timer_active) return false;
  const startedAt = Date.parse(pass.timer_start_time || "");
  if (Number.isNaN(startedAt)) return false;

  const closing = getDayPassEndAt(new Date(startedAt)).getTime();
  return now >= (startedAt < closing ? closing : Date.parse(pass.expiry_date || "") || closing);
}

/** What is left on a pass after `hours` of play. Nothing comes off an unlimited plan. */
export function hoursLeftAfter(pass: TimedPass, hours: number): number {
  const before = Number(pass.hours_remaining) || 0;
  return pass.is_unlimited ? before : Math.max(0, before - hours);
}

/** The first free machine of the kind this pass is for, or null when all are taken or switched off. */
export function findFreeStation({ pass, cafe, passes, bookings, switchedOff }: {
  pass: TimedPass;
  cafe: CafeRow;
  passes: TimedPass[];
  bookings: BookingRow[];
  switchedOff: Set<string>;
}): string | null {
  const type = normaliseConsoleType(pass.membership_plans?.console_type || "");
  const taken = new Set<string>();

  for (const other of passes) {
    if (other.cafe_id === pass.cafe_id && other.timer_active && other.assigned_console_station) {
      taken.add(other.assigned_console_station.toLowerCase());
    }
  }
  for (const booking of bookings) {
    if (booking.cafe_id !== pass.cafe_id || !isBookingActiveNow(booking)) continue;
    for (const item of booking.booking_items || []) {
      getAssignedStationsFromItemTitle(item.title).forEach((station) => taken.add(station));
    }
  }

  for (let number = 1; number <= stationCount(cafe, type); number++) {
    const station = `${type}-${String(number).padStart(2, "0")}`;
    if (!taken.has(station) && !switchedOff.has(station)) return station;
  }
  return null;
}

/** How many machines of a kind the café has. */
export function stationCount(cafe: CafeRow, consoleType: string): number {
  const column = CONSOLE_DB_KEYS[normaliseConsoleType(consoleType) as ConsoleId] as keyof CafeRow | undefined;
  return column ? Number(cafe[column]) || 0 : 0;
}
