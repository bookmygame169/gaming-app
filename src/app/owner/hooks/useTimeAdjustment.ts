import { useState } from "react";
import { getAssignedStations } from "@/lib/ownerStationAssignments";
import type { BookingRow } from "../types";
import { ownerApi } from "../ownerApi";
import { buildBookingItemTitle, getBookingItemDuration, type TimeAdjustmentTarget } from "../utils/dashboardHelpers";
import type { ConsolePricingMap, StationPricingMap } from "../utils/pricing";
import { priceAfterTimeChange, type TimeAdjustPricing } from "../utils/timeAdjustPricing";
import { useStableHandler } from "./useStableHandler";
import type { useBookingActions } from "./useBookingActions";
import type { OwnerToast } from "./useToast";

/** The café's price list and game prices, for pricing added or removed time. */
async function loadPricing(cafeId: string): Promise<TimeAdjustPricing> {
  const [pricing, games] = await Promise.all([
    ownerApi<{ consolePricing?: ConsolePricingMap; stationPricing?: StationPricingMap }>("/api/owner/data", {
      body: { tab: "billing", cafeId },
      fallbackMessage: "Could not load current pricing",
    }),
    fetch(`/api/cafes/${encodeURIComponent(cafeId)}/games`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => (Array.isArray(body?.games) ? body.games : []))
      .catch(() => []),
  ]);
  return { cafeId, consolePricing: pricing.consolePricing || {}, stationPricing: pricing.stationPricing || {}, games };
}

/** Adding time to a running session, or taking some off. */
export function useTimeAdjustment({ loadLatestBooking, patchBooking, bookingSaved, selectedCafeId, toast }:
  Pick<ReturnType<typeof useBookingActions>, "loadLatestBooking" | "patchBooking" | "bookingSaved"> & {
    selectedCafeId: string;
    toast: OwnerToast;
  }) {
  const [timeAdjustment, setTimeAdjustment] = useState<TimeAdjustmentTarget | null>(null);
  const [savingTimeAdjustment, setSavingTimeAdjustment] = useState(false);

  const handleOpenTimeAdjustment = useStableHandler(async (row: BookingRow) => {
    const latest = await loadLatestBooking(row);
    if (!latest) return;
    const { booking, itemId } = latest;

    if (booking.source === "membership") return void toast.error("Membership time is managed from memberships.");
    const items = (booking.booking_items || []).filter((item) => !itemId || item.id === itemId);
    if (items.length === 0) return void toast.error("This session has no game item to adjust.");

    const currentDuration = Math.max(...items.map((item) => getBookingItemDuration(item, booking.duration || 60)));
    setTimeAdjustment({
      booking,
      bookingItemId: itemId,
      currentDuration,
      nextDuration: currentDuration,
      customerName: booking.customer_name || booking.user_name || "Guest",
      stationName: (items[0].title?.split("|")[1]?.trim() || items[0].console || "Session").toUpperCase(),
      pricing: null,
    });

    // For the window's "new price" line. Save loads them itself if this has not arrived.
    loadPricing(booking.cafe_id || selectedCafeId)
      .then((pricing) => setTimeAdjustment((open) => (open?.booking.id === booking.id ? { ...open, pricing } : open)))
      .catch(() => undefined);
  });

  const handleSaveTimeAdjustment = useStableHandler(async () => {
    if (!timeAdjustment) return;
    const { booking, bookingItemId, currentDuration } = timeAdjustment;
    const nextDuration = Math.max(30, Math.round(timeAdjustment.nextDuration));
    if (nextDuration === currentDuration) return setTimeAdjustment(null);

    setSavingTimeAdjustment(true);
    try {
      const pricing = timeAdjustment.pricing ?? (await loadPricing(booking.cafe_id || selectedCafeId));
      const lengthOf = (item: { title?: string | null }) => getBookingItemDuration(item, booking.duration || 60);

      const items = (booking.booking_items || []).map((item) => {
        if (bookingItemId && item.id !== bookingItemId) return { ...item, title: buildBookingItemTitle(item.title, lengthOf(item)) };
        const stations = getAssignedStations(item);
        return {
          ...item,
          title: buildBookingItemTitle(item.title, nextDuration),
          // Only the added or removed minutes are priced, on top of what the item already costs.
          price: priceAfterTimeChange(item, nextDuration - lengthOf(item), pricing, stations.length === 1 ? stations[0] : undefined),
        };
      });
      const total_amount = items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
      const duration = Math.max(...items.map(lengthOf));

      await ownerApi("/api/owner/billing", {
        method: "PUT",
        body: {
          bookingId: booking.id,
          items: items.map(({ id, console, quantity, title, price }) => ({ id, console, quantity, title, price: Number(price) || 0 })),
          booking: { total_amount, duration, status: booking.status || "in-progress" },
        },
        fallbackMessage: "Failed to update session time",
      });

      patchBooking(booking.id, { total_amount, duration, booking_items: items });
      setTimeAdjustment(null);
      bookingSaved(booking.id);
      toast.success("Session time updated.");
    } catch (err) {
      console.error("Error updating session time:", err);
      toast.error(`Failed to update session time: ${err instanceof Error ? err.message : err}`);
    } finally {
      setSavingTimeAdjustment(false);
    }
  });

  return { timeAdjustment, setTimeAdjustment, savingTimeAdjustment, handleOpenTimeAdjustment, handleSaveTimeAdjustment };
}
