/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import type { ConsoleId } from "@/lib/constants";
import type { BookingRow, CafeRow } from "../types";
import { ownerApi } from "../ownerApi";
import { getBookingItemDuration, getDayPassDurationUntil10Pm, findMembershipSubscriptionForBooking, normaliseOwnerPaymentMode, toWholeRupees } from "../utils/dashboardHelpers";
import {
  editAmount as amountShown, editedItems, editedStatus, editFormFor, editProblem, endedNow, savedStartTime,
  type BookingEditForm, type EditItem,
} from "../utils/bookingEdit";
import { calcBillingPrice, type ConsolePricingMap, type StationPricingMap } from "../utils/pricing";
import { useStableHandler } from "./useStableHandler";
import type { useBookingActions } from "./useBookingActions";
import type { OwnerToast } from "./useToast";

type Editing = { booking: BookingRow; itemId: string | null; form: BookingEditForm };

type Props = Pick<ReturnType<typeof useBookingActions>, "loadLatestBooking" | "patchBooking" | "bookingSaved"> & {
  cafes: CafeRow[];
  currentCafe: CafeRow | null;
  selectedCafeId: string;
  consolePricing: ConsolePricingMap;
  stationPricing: StationPricingMap;
  setConsolePricing: (pricing: ConsolePricingMap) => void;
  setStationPricing: (pricing: StationPricingMap) => void;
  subscriptions: any[];
  setSubscriptions: React.Dispatch<React.SetStateAction<any[]>>;
  openOrders: (bookingId: string, customerName: string) => void;
  toast: OwnerToast;
};

/** The "edit booking" window: opening it, its form, and saving. */
export function useBookingEditor({
  loadLatestBooking, patchBooking, bookingSaved, cafes, currentCafe, selectedCafeId, consolePricing, stationPricing,
  setConsolePricing, setStationPricing, subscriptions, setSubscriptions, openOrders, toast,
}: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);

  const pricingCafeId = editing?.booking.cafe_id || selectedCafeId;
  const getBillingPrice = useCallback(
    (type: ConsoleId, quantity: number, duration: number) =>
      calcBillingPrice(type, quantity, duration, pricingCafeId, consolePricing, stationPricing),
    [pricingCafeId, consolePricing, stationPricing]
  );
  const editAmount = editing ? amountShown(editing.form, getBillingPrice) : "";

  // Some tabs do not load the price list, so fetch it when the window opens.
  const editingId = editing?.booking.id;
  const hasPrices = Object.keys(consolePricing[pricingCafeId] || {}).length > 0;
  const loadPrices = useStableHandler(async () => {
    try {
      const data = await ownerApi<{ consolePricing?: ConsolePricingMap; stationPricing?: StationPricingMap }>(
        "/api/owner/data", { body: { scope: "full", tab: "billing" } }
      );
      if (data.consolePricing) setConsolePricing(data.consolePricing);
      if (data.stationPricing) setStationPricing(data.stationPricing);
    } catch (err) {
      console.error("Failed to fetch pricing for edit modal:", err);
      toast.error("Could not load pricing data. Amount may not auto-calculate correctly.");
    }
  });
  useEffect(() => {
    if (editingId && !hasPrices) void loadPrices();
    // Once per booking opened: a café with no price list would otherwise ask again and again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, loadPrices]);

  const changeEdit = useStableHandler((patch: Partial<BookingEditForm>) =>
    setEditing((open) => open && { ...open, form: { ...open.form, ...patch } }));
  /** Changing the machines puts the amount back on the price list. */
  const changeEditItems = useStableHandler((items: EditItem[]) => changeEdit({ items, typedAmount: null }));
  const closeEdit = useStableHandler(() => setEditing(null));

  const handleEditBooking = useStableHandler(async (row: BookingRow) => {
    const latest = await loadLatestBooking(row);
    if (!latest) return;
    const { booking, itemId } = latest;

    // A snack sale has no session to edit, only its items.
    if (!booking.booking_items?.length && booking.booking_orders?.length) {
      openOrders(booking.id, booking.customer_name || booking.user_name || "Walk-in");
      return;
    }
    const cafe = cafes.find((entry) => entry.id === booking.cafe_id) || currentCafe;
    setEditing({ booking, itemId, form: editFormFor(booking, itemId, cafe) });
  });

  const handleEndSessionNow = useStableHandler(() => {
    if (!editing) return;
    if (editing.itemId && (editing.booking.booking_items?.length ?? 0) > 1) return;
    const ended = endedNow(editing.form);
    if (!ended) return void toast.error("Enter a valid session start time before ending the session.");
    setEditing({ ...editing, form: ended.form });
    return ended.duration;
  });

  const handleOrdersUpdated = useStableHandler(({ bookingId, orders }: { bookingId: string; orders: any[] }) => {
    patchBooking(bookingId, { booking_orders: orders });
    setEditing((open) => (open?.booking.id === bookingId ? { ...open, booking: { ...open.booking, booking_orders: orders } } : open));
    bookingSaved(bookingId);
  });

  const handleSaveBooking = useStableHandler(async () => {
    if (!editing) return;
    const { booking, itemId, form } = editing;
    const problem = editProblem(booking, form, editAmount);
    if (problem) return void toast.error(problem);

    const pass = findMembershipSubscriptionForBooking(booking, subscriptions);
    const startTime = savedStartTime(form.startTime);
    const fixedDuration = pass?.membership_plans?.plan_type === "day_pass" ? getDayPassDurationUntil10Pm(startTime) : null;
    const items = editedItems({ booking, itemId, form, amount: parseFloat(editAmount), fixedDuration, priceOf: getBillingPrice });
    const duration = fixedDuration || Math.max(0, ...items.map((item) => getBookingItemDuration(item, booking.duration || 60)));
    const customer_name = form.customerName.trim() || null;
    const customer_phone = form.customerPhone.trim() || null;
    const changes = {
      total_amount: toWholeRupees(items.reduce((sum, item) => sum + item.price, 0)),
      status: editedStatus(booking, form, duration),
      payment_mode: normaliseOwnerPaymentMode(form.paymentMethod),
      customer_name,
      customer_phone,
      booking_date: form.date,
      start_time: startTime,
      duration,
    };

    setSaving(true);
    try {
      await ownerApi("/api/owner/billing", {
        method: "PUT",
        body: {
          bookingId: booking.id,
          items: items.map(({ id, console, quantity, title, price }) => ({ id, console, quantity, title, price: toWholeRupees(price) })),
          booking: changes,
        },
        fallbackMessage: "Failed to update booking",
      });

      if (pass) {
        const passChanges = {
          amount_paid: changes.total_amount,
          payment_mode: changes.payment_mode,
          updated_at: new Date().toISOString(),
          ...(customer_name && { customer_name }),
          ...(customer_phone && { customer_phone }),
        };
        await ownerApi("/api/owner/subscriptions", {
          method: "PATCH",
          body: { id: pass.id, updates: passChanges },
          fallbackMessage: "Booking saved but membership amount could not be updated",
        });
        setSubscriptions((passes) => passes.map((entry) => (entry.id === pass.id ? { ...entry, ...passChanges } : entry)));
      }

      patchBooking(booking.id, {
        ...changes,
        ...(customer_name && { user_name: customer_name }),
        ...(customer_phone && { user_phone: customer_phone }),
        booking_items: items.map((item, index) => ({ ...item, id: item.id || `new-item-${index}` })),
      });
      closeEdit();
      bookingSaved(booking.id);
      toast.success("Booking updated successfully!");
    } catch (err) {
      console.error("Error updating booking:", err);
      toast.error(`Failed to update booking: ${err instanceof Error ? err.message : err}`);
    } finally {
      setSaving(false);
    }
  });

  return {
    editing, editAmount, saving, getBillingPrice, changeEdit, changeEditItems, closeEdit,
    handleEditBooking, handleEndSessionNow, handleOrdersUpdated, handleSaveBooking,
  };
}
