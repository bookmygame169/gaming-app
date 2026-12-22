import type { ConsoleId } from "@/lib/constants";
import { getBookingGamingTotal } from "@/lib/ownerRevenue";
import { parseBookingStartIst } from "@/lib/sessionPolicy";
import { minutesToTimeString, parseTimeToMinutes } from "@/lib/timeUtils";
import type { BookingRow, CafeRow } from "../types";
import { convertTo24Hour, normaliseConsoleType } from "./index";
import {
  buildBookingItemTitle, distributeWholeRupees, getBookingItemDuration, getPreferredConsoleForCafe,
  normaliseOwnerPaymentMode, toWholeRupees,
} from "./dashboardHelpers";

/** One machine on the edit form. */
export type EditItem = { id?: string; console: string; quantity: number; duration: number; price?: number };

/** Everything the edit window lets the owner change. */
export type BookingEditForm = {
  customerName: string;
  customerPhone: string;
  date: string;
  /** 24-hour "HH:MM", as the time box wants it. */
  startTime: string;
  status: string;
  paymentMethod: string;
  items: EditItem[];
  /** The amount as saved or typed. Null once the machines change: the price list decides again. */
  typedAmount: string | null;
};

export type PriceOf = (consoleType: ConsoleId, quantity: number, duration: number) => number;
type BookingItem = NonNullable<BookingRow["booking_items"]>[number];

/** The form for a booking, or for one machine of it. */
export function editFormFor(booking: BookingRow, itemId: string | null, cafe: CafeRow | null): BookingEditForm {
  const items = (booking.booking_items || []).filter((item) => !itemId || item.id === itemId);
  const now = new Date();

  return {
    customerName: booking.user_name || booking.customer_name || "",
    customerPhone: booking.user_phone || booking.customer_phone || "",
    date: booking.booking_date || "",
    startTime: convertTo24Hour(booking.start_time || "")
      || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    status: booking.status || "confirmed",
    paymentMethod: normaliseOwnerPaymentMode(booking.payment_mode),
    typedAmount: String(itemId ? Number(items[0]?.price) || 0 : getBookingGamingTotal(booking)),
    items: items.length > 0
      ? items.map((item) => ({
          id: item.id,
          console: normaliseConsoleType(item.console || "") || "ps5",
          quantity: item.quantity || 1,
          duration: getBookingItemDuration(item, booking.duration || 60),
          price: item.price ?? undefined,
        }))
      : [{ console: getPreferredConsoleForCafe(cafe), quantity: 1, duration: booking.duration || 60 }],
  };
}

/** The price list's price for a machine, or what it already cost if the list has none. */
export function priceOfItem(item: EditItem, priceOf: PriceOf): number {
  const type = normaliseConsoleType(item.console) as ConsoleId;
  return priceOf(type, item.quantity || 1, item.duration || 60) || Number(item.price) || 0;
}

/** What the amount box shows. */
export function editAmount(form: BookingEditForm, priceOf: PriceOf): string {
  return form.typedAmount ?? String(form.items.reduce((sum, item) => sum + priceOfItem(item, priceOf), 0));
}

export const isPhoneNumber = (value: string) => /^\+?\d[\d\s\-()]{7,14}$/.test(value.trim());

/** What is wrong with the form, or null if it can be saved. */
export function editProblem(booking: BookingRow, form: BookingEditForm, amount: string): string | null {
  const phone = form.customerPhone.trim();
  if (!booking.user_id && !form.customerName.trim()) return "Customer name is required.";
  if (phone && !isPhoneNumber(phone)) return "Invalid phone number format.";
  if (!form.date) return "Booking date is required.";
  if (parseTimeToMinutes(form.startTime) === null) return "Start time is required.";
  if (!amount.trim()) return "Amount cannot be empty.";
  if (Number.isNaN(parseFloat(amount))) return "Invalid amount entered. Please enter a valid number.";
  if (parseFloat(amount) < 0) return "Amount cannot be negative.";
  return null;
}

/** An item to save. One added on the form has no id yet. */
export type SavedItem = Omit<BookingItem, "id" | "price"> & { id?: string; price: number };

/**
 * The booking's machines as they should be saved.
 *
 * A typed amount is shared out over the machines on the form. Machines of the
 * same booking that were not on the form keep the price they had.
 */
export function editedItems({ booking, itemId, form, amount, fixedDuration, priceOf }: {
  booking: BookingRow;
  itemId: string | null;
  form: BookingEditForm;
  amount: number;
  /** A day pass runs to closing time, whatever the form says. */
  fixedDuration: number | null;
  priceOf: PriceOf;
}): SavedItem[] {
  const original = booking.booking_items || [];
  let edited: SavedItem[] = form.items.map((item) => {
    const before = original.find((entry) => entry.id === item.id);
    const duration = fixedDuration || item.duration || 60;
    return {
      ...before,
      id: item.id,
      console: item.console,
      quantity: item.quantity,
      title: buildBookingItemTitle(before?.title, duration),
      price: toWholeRupees(priceOfItem({ ...item, duration }, priceOf)),
    };
  });
  if (form.typedAmount !== null || booking.source === "membership") {
    edited = distributeWholeRupees(edited, toWholeRupees(amount));
  }
  if (!itemId) return edited;
  return original.map((item) => edited.find((entry) => entry.id === item.id) ?? { ...item, price: Number(item.price) || 0 });
}

/** "14:30" as "2:30 pm", the way start times are saved. */
export const savedStartTime = (time24: string) => minutesToTimeString(parseTimeToMinutes(time24) ?? 0);

/**
 * The status to save. A running session, or a finished one whose time was
 * changed, follows its new times: still to come, playing, or over.
 */
export function editedStatus(booking: BookingRow, form: BookingEditForm, duration: number, now = Date.now()): string {
  const start = parseBookingStartIst(form.date, form.startTime)?.getTime();
  if (booking.source === "membership" || start === undefined) return form.status;

  const before = parseBookingStartIst(booking.booking_date || "", booking.start_time || "")?.getTime();
  const timesChanged = before !== start || duration !== booking.duration;
  const reopened = form.status === "completed" && booking.status === "completed" && timesChanged;
  if (form.status !== "in-progress" && !reopened) return form.status;

  if (start > now) return "confirmed";
  return start + duration * 60_000 > now ? "in-progress" : "completed";
}

/** The form with the session ended now: time played, rounded up to the next half hour. Null if it has not started. */
export function endedNow(form: BookingEditForm, now = Date.now()): { form: BookingEditForm; duration: number } | null {
  const start = parseBookingStartIst(form.date, form.startTime)?.getTime();
  if (start === undefined || start > now) return null;

  const played = Math.max(30, Math.ceil((now - start) / 1_800_000) * 30);
  const items = form.items.map((item) => ({ ...item, duration: Math.min(item.duration, played) }));
  const shorter = items.some((item, index) => item.duration !== form.items[index].duration);
  return {
    form: { ...form, items, status: "completed", typedAmount: shorter ? null : form.typedAmount },
    duration: Math.max(...items.map((item) => item.duration)),
  };
}
